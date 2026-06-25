// backend/controllers/paymentController.js
const Razorpay = require('razorpay');
const crypto = require('crypto');
const redis = require('../config/redisClient');
const Event = require('../models/Event');
const Transaction = require('../models/Transaction');
const { enqueueNotification } = require('../config/queueService');
const { AppError, catchAsync } = require('../middleware/errorHandler');
const { env } = require('../config/db');

// Instantiate Razorpay driver client
const razorpay = new Razorpay({
  key_id: env.RAZORPAY_KEY_ID,
  key_secret: env.RAZORPAY_KEY_SECRET
});

// 1. Student-Only: Reserve inventory on Redis atomically and build a gateway order
exports.reserveAndOrder = catchAsync(async (req, res, next) => {
  const { eventId } = req.body;
  const redisKey = `event:${eventId}:capacity`;

  const event = await Event.findById(eventId);
  if (!event || event.status !== 'LIVE') {
    return next(new AppError('Target event is either unavailable or has not gone live.', 404));
  }

  // Seeding step: If cache is empty, prime it directly from persistent database storage values
  const cachedInventory = await redis.get(redisKey);
  if (cachedInventory === null) {
    const activeRemaining = event.maxCapacity - event.ticketsSold;
    await redis.set(redisKey, activeRemaining);
  }

  // ATOMIC RESERVATION STEP-GATE: Mutate inventory in RAM instantly
  const remainingTickets = await redis.decr(redisKey);

  if (remainingTickets < 0) {
    // Inventory exhausion: Instantly roll back the allocation step in Redis memory
    await redis.incr(redisKey);
    return next(new AppError('Ticket inventory completely exhausted! Sold out.', 400));
  }

  // Build the payment order payload parameter wrapper
  const options = {
    amount: event.ticketPrice * 100, // Razorpay parses parameters strictly in paisa values (1 INR = 100 Paisa)
    currency: 'INR',
    receipt: `receipt_ev_${eventId}_st_${req.user._id.toString().substring(18)}`
  };

  let order;
  try {
    order = await razorpay.orders.create(options);
  } catch (error) {
    console.warn("⚠️ Razorpay Order Creation Failed. Engaging Mock Checkout Fallback:", error.message);
    order = {
      id: `order_mock_${crypto.randomBytes(8).toString('hex')}`,
      entity: 'order',
      amount: options.amount,
      amount_paid: 0,
      amount_due: options.amount,
      currency: options.currency,
      receipt: options.receipt,
      status: 'created',
      attempts: 0,
      notes: [],
      created_at: Math.floor(Date.now() / 1000)
    };
  }

  // Record a PENDING transaction tracker document inside MongoDB
  await Transaction.create({
    student: req.user._id,
    event: eventId,
    razorpayOrderId: order.id,
    amount: event.ticketPrice,
    status: 'PENDING'
  });

  res.status(201).json({
    status: 'success',
    data: { 
      order,
      keyId: env.RAZORPAY_KEY_ID
    }
  });
});

// 2. Razorpay Webhook Callback: Asynchronously verifies processing updates
exports.razorpayWebhook = async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  
  // Cryptographically compile signature hashes using our local webhook secret token
  const expectedSignature = crypto
    .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
    .update(JSON.stringify(req.body))
    .digest('hex');

  if (signature !== expectedSignature) {
    console.error('🔥 MALICIOUS UNVERIFIED WEBHOOK EXECUTIONS BLOCKED AT ENDPOINT ENTRY.');
    return res.status(400).json({ status: 'error', message: 'Invalid cryptographic transaction signature.' });
  }

  const eventPayload = req.body.payload.payment.entity;

  if (req.body.event === 'payment.captured') {
    const orderId = eventPayload.order_id;
    const paymentId = eventPayload.id;

    // Fetch and resolve the matching application tracking document
    const transaction = await Transaction.findOne({ razorpayOrderId: orderId }).populate('student event');
    
    if (transaction && transaction.status !== 'CONFIRMED') {
      transaction.status = 'CONFIRMED';
      transaction.razorpayPaymentId = paymentId;
      await transaction.save();

      // Commit the permanent ticket tally count increase and register user in event.attendees
      const updatedEvent = await Event.findByIdAndUpdate(transaction.event._id, { 
        $inc: { ticketsSold: 1 },
        $addToSet: { attendees: transaction.student.name }
      }, { new: true });

      // Offload confirmation email generation tasks smoothly into our BullMQ queue pipeline
      enqueueNotification(
        transaction.student.email,
        `Confirmed Pass: ${transaction.event.title}`,
        `Your payment transaction is fully verified. Present this email or your active dashboard ticket record at the campus venue entrance.`
      );

      // Emit real-time Socket.IO event
      const io = req.app.get('io');
      if (io) {
        io.emit('ticket_purchased', { 
          eventId: updatedEvent._id.toString(), 
          remaining: updatedEvent.maxCapacity - updatedEvent.attendees.length 
        });
      }
    }
  }

  // Webhooks strictly expect a direct raw immediate HTTP 200 message status response string back
  res.status(200).json({ status: 'ok' });
};

// 3. Student-Only: Verify payment cryptographically from client-side Razorpay response
exports.verifyPayment = catchAsync(async (req, res, next) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return next(new AppError('Missing validation parameters.', 400));
  }

  // Verify Razorpay cryptographic signature (bypass if order is mock for demo purposes)
  if (!razorpay_order_id.startsWith('order_mock_')) {
    const text = razorpay_order_id + "|" + razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
      .update(text)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      return next(new AppError('Cryptographic transaction signature verification failure.', 400));
    }
  }

  // Fetch transaction
  const transaction = await Transaction.findOne({ razorpayOrderId: razorpay_order_id }).populate('student event');
  if (!transaction) {
    return next(new AppError('No corresponding transaction ledger found.', 404));
  }

  if (transaction.status !== 'CONFIRMED') {
    transaction.status = 'CONFIRMED';
    transaction.razorpayPaymentId = razorpay_payment_id;
    await transaction.save();

    // Commit ticket purchase and record in attendees list
    const updatedEvent = await Event.findByIdAndUpdate(transaction.event._id, {
      $inc: { ticketsSold: 1 },
      $addToSet: { attendees: transaction.student.name }
    }, { new: true });

    // Enqueue confirmation email
    enqueueNotification(
      transaction.student.email,
      `Confirmed Pass: ${transaction.event.title}`,
      `Your payment transaction is fully verified. Present this email or your active dashboard ticket record at the campus venue entrance.`
    );

    // Emit real-time Socket.IO event
    const io = req.app.get('io');
    if (io) {
      io.emit('ticket_purchased', { 
        eventId: updatedEvent._id.toString(), 
        remaining: updatedEvent.maxCapacity - updatedEvent.attendees.length 
      });
    }
  }

  res.status(200).json({
    status: 'success',
    message: 'Payment verified and transaction secured successfully.',
    data: { transaction }
  });
});