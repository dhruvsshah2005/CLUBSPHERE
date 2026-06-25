// backend/controllers/eventController.js
const { enqueueNotification, enqueueCertificate } = require('../config/queueService');
const Event = require('../models/Event');
const Club = require('../models/Club');
const { AppError, catchAsync } = require('../middleware/errorHandler');

// 1. Club Leader: Propose a New Event
exports.proposeEvent = catchAsync(async (req, res, next) => {
  const { title, description, venue, date, budgetRequested, maxCapacity, ticketPrice, tags } = req.body;

  const club = await Club.findOne({ leader: req.user._id });
  if (!club) {
    return next(new AppError('You do not manage an active club profile to host events.', 404));
  }
  const clubId = club._id;

  const newEvent = await Event.create({
    title,
    description,
    club: clubId,
    venue,
    date,
    budgetRequested: budgetRequested || 0,
    maxCapacity,
    ticketPrice: ticketPrice || 0,
    tags: tags || [],
    status: 'PENDING_APPROVAL'
  });

  // Emit real-time Socket.IO event
  const io = req.app.get('io');
  if (io) {
    io.emit('event_proposed', { event: newEvent });
  }

  res.status(201).json({
    status: 'success',
    data: { event: newEvent }
  });
});

// 2. Club Leader: Fetch History Manifest Logs
exports.getMyProposals = catchAsync(async (req, res, next) => {
  const club = await Club.findOne({ leader: req.user._id });
  if (!club) {
    return next(new AppError('You do not manage an active club profile.', 404));
  }
  const queryFilter = { club: club._id };

  const events = await Event.find(queryFilter)
    .populate('club', 'name logo')
    .select('+attendees')
    .sort('-createdAt');

  res.status(200).json({
    status: 'success',
    results: events.length,
    data: { events }
  });
});

// 3. Faculty-Only: Execute Workflow Decisions (Optimized Direct Lookup Engine)
exports.reviewEventWorkflow = catchAsync(async (req, res, next) => {
  const { eventId } = req.params;
  const { action, reviewNote } = req.body;

  const event = await Event.findById(eventId);
  if (!event) {
    return next(new AppError('Target event proposal record not located.', 404));
  }

  if (event.status !== 'PENDING_APPROVAL') {
    return next(new AppError('This event has already progressed past the review stage.', 400));
  }

  if (reviewNote) {
    event.reviewNote = reviewNote;
  }

  if (action === 'APPROVE') {
    // 🛠️ FIX: Explicit direct lookup guarantees we read the actual Club metrics layout safely
    const club = await Club.findById(event.club);
    if (club) {
      const allocated = club.budget?.allocated || 50000;
      const spent = club.budget?.spent || 0;
      const remainingBudget = allocated - spent;
      const amountToDeduct = event.budgetRequested || 0;

      if (amountToDeduct > remainingBudget) {
        return next(new AppError(`Budget Deficit! Club has only ₹${remainingBudget} remaining.`, 400));
      }

      // Direct document delta increment bypasses side-effect schema hooks cleanly
      await Club.findByIdAndUpdate(club._id, {
        $inc: { "budget.spent": amountToDeduct }
      });
    }
    event.status = 'LIVE';
  } else if (action === 'REJECT') {
    event.status = 'REJECTED';
  } else {
    return next(new AppError('Invalid workflow action parameter mapping.', 400));
  }

  await event.save();

  if (event.club && event.club.leader) {
    enqueueNotification(
      event.club.leader.email || 'leader@test.edu',
      `Your Event Application: [${event.title}] is now LIVE!`,
      `Congratulations! Faculty has validated your event budget allocation.`
    );
  }

  // Emit real-time Socket.IO event
  const io = req.app.get('io');
  if (io) {
    io.emit('event_reviewed', { event });
  }

  res.status(200).json({
    status: 'success',
    message: `Event workflow resolved to state: ${event.status}`,
    data: { event }
  });
});

// 4. Public/Student: Fetch Live Active Events
exports.getLiveEvents = catchAsync(async (req, res, next) => {
  const events = await Event.find({})
    .populate('club', 'name logo')
    .select('+attendees')
    .sort('date');
  
  res.status(200).json({
    status: 'success',
    data: { events }
  });
});

// 5. Student-Only: Register/Reserve an Access Pass
exports.registerForEvent = catchAsync(async (req, res, next) => {
  const { eventId } = req.params;

  const event = await Event.findById(eventId).populate('club', 'name');
  if (!event) {
    return next(new AppError('Target event profile not located.', 404));
  }

  if (event.maxCapacity && event.attendees.length >= event.maxCapacity) {
    return next(new AppError('Event is fully booked.', 400));
  }

  const studentIdentifier = req.user.name;

  if (event.attendees.includes(studentIdentifier)) {
    return next(new AppError('You have already reserved an access pass.', 400));
  }

  event.attendees.push(studentIdentifier);
  event.markModified('attendees');
  await event.save();

  // Enqueue notification email to student's registered email
  const clubName = event.club?.name || 'Campus Club';
  await enqueueNotification(
    req.user.email,
    `Registration Confirmed: ${event.title}`,
    `Hi ${req.user.name},\n\nCongratulations! Your registration for the event "${event.title}" organized by ${clubName} is successful.\n\nEvent Details:\n- Venue: ${event.venue}\n- Date: ${new Date(event.date).toLocaleDateString('en-IN')}\n\nPresent this confirmation at the venue entrance. We look forward to seeing you there!\n\nBest regards,\nClubOS Core Team`
  );

  // Emit real-time Socket.IO event for ticket purchase
  const io = req.app.get('io');
  if (io) {
    io.emit('ticket_purchased', { 
      eventId: event._id.toString(), 
      remaining: event.maxCapacity - event.attendees.length 
    });
  }

  res.status(200).json({
    status: 'success',
    message: 'Access pass successfully provisioned.',
    data: { event }
  });
});

// 6. Club Leader: Fetch Active Club Profile & Budget Metrics
exports.getMyClubMetrics = catchAsync(async (req, res, next) => {
  const userClub = await Club.findOne({ leader: req.user._id });
  if (!userClub) {
    return next(new AppError('No active campus club allocation found.', 404));
  }

  res.status(200).json({
    status: 'success',
    data: {
      name: userClub.name,
      category: userClub.category,
      allocated: userClub.budget?.allocated || 50000,
      spent: userClub.budget?.spent || 0
    }
  });
});

// 7. Student-Only: Generate and Claim Certificate on Event Day
exports.claimCertificate = catchAsync(async (req, res, next) => {
  const { eventId } = req.params;
  const studentIdentifier = req.user.name;

  // 1. Locate the event profile
  const event = await Event.findById(eventId).populate('club', 'name');
  if (!event) {
    return next(new AppError('Target event profile not located.', 404));
  }

  // 2. Verify if the user actually registered/attended
  if (!event.attendees.includes(studentIdentifier)) {
    return next(new AppError('Access denied: You are not listed as an attendee for this event.', 403));
  }

  // 3. Date Validation Engine: Verify if today is the scheduled event day
  const today = new Date().setHours(0, 0, 0, 0);
  const eventDay = new Date(event.date).setHours(0, 0, 0, 0);

  if (today !== eventDay) {
    return next(new AppError('Certificate Unavailable: Verification can only be claimed on the day of the event.', 400));
  }

  // 4. Return structural payload metrics for frontend layout rendering
  res.status(200).json({
    status: 'success',
    message: 'Certificate metadata successfully verified.',
    data: {
      recipient: studentIdentifier,
      eventTitle: event.title,
      organizingClub: event.club?.name || 'Campus Club',
      issueDate: new Date().toLocaleDateString('en-IN'),
      certificateUid: `CERT-${event._id.toString().substring(18)}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`
    }
  });
});

// 8. Student-Only: Mark Attendance by Scanning QR Code
exports.markAttendance = catchAsync(async (req, res, next) => {
  const { eventId } = req.params;
  const studentIdentifier = req.user.name;
  const studentEmail = req.user.email;

  const event = await Event.findById(eventId).populate('club', 'name');
  if (!event) {
    return next(new AppError('Target event profile not located.', 404));
  }

  // Verify that the user registered for this event
  if (!event.attendees.includes(studentIdentifier)) {
    return next(new AppError('Access denied: You must register for this event before marking attendance.', 403));
  }

  // Initialize and append to attendedStudents list
  if (!event.attendedStudents) {
    event.attendedStudents = [];
  }

  if (event.attendedStudents.includes(studentIdentifier)) {
    return res.status(200).json({
      status: 'success',
      message: 'Attendance already marked for this node.'
    });
  }

  event.attendedStudents.push(studentIdentifier);
  event.markModified('attendedStudents');
  await event.save();

  // Enqueue BullMQ Background Job to compile PDF and email it
  const clubName = event.club?.name || 'Campus Club';
  await enqueueCertificate(studentEmail, studentIdentifier, event.title, clubName, event._id.toString());

  // Emit real-time Socket.IO event for check-in
  const io = req.app.get('io');
  if (io) {
    io.emit('attendance_marked', { eventId: event._id.toString(), studentIdentifier });
  }

  res.status(200).json({
    status: 'success',
    message: 'Attendance verified. Your completion certificate has been enqueued for PDF compilation and email delivery.'
  });
});

module.exports = {
  proposeEvent: exports.proposeEvent,
  getMyProposals: exports.getMyProposals,
  reviewEventWorkflow: exports.reviewEventWorkflow,
  getLiveEvents: exports.getLiveEvents,
  registerForEvent: exports.registerForEvent,
  getMyClubMetrics: exports.getMyClubMetrics,
  claimCertificate: exports.claimCertificate,
  markAttendance: exports.markAttendance
};