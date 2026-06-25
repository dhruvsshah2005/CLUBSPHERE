// backend/server.js
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const morgan = require('morgan');

const { connectDB, env } = require('./config/db');
const { AppError, globalErrorHandler } = require('./middleware/errorHandler');

const app = express();

// 1. Production Security Guardrails & Middlewares
app.use(helmet()); // Sets protective HTTP headers automatically to mitigate basic injection attacks
app.use(cors({
  origin: (origin, callback) => {
    // Allow development localhost ports (e.g. localhost:5173, localhost:5174, etc.)
    if (!origin || /^http:\/\/localhost:\d+$/.test(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true // Permits secure httpOnly cookies to traverse cross-origin requests
}));
app.use(express.json({ limit: '10kb' })); // Body parser, limits payload size to mitigate denial-of-service attempts
app.use(cookieParser()); // Intercepts and parses incoming request header cookies

// Request Logging using Morgan
if (env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// 2. Database Connection Initialization
connectDB();

// 3. Health Check Route
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'active', message: 'System operations stable.' });
});









// Mount Modular API Endpoint Routing Paths
const authRouter = require('./routes/authRoutes');
app.use('/api/v1/auth', authRouter);


// Mount Core Business Logic Routings
const clubRouter = require('./routes/clubRoutes');
const eventRouter = require('./routes/eventRoutes');
app.use('/api/v1/clubs', clubRouter);
app.use('/api/v1/events', eventRouter);

const aiRouter = require('./routes/aiRoutes');
app.use('/api/v1/ai', aiRouter);


const recruitmentRouter = require('./routes/recruitmentRoutes');
app.use('/api/v1/recruitment', recruitmentRouter);


const paymentRouter = require('./routes/paymentRoutes'); // Make sure your path names line up accurately
app.use('/api/v1/payments', paymentRouter);






// 4. Fallback Handling for Unhandled Route Operations
// NEW EXPRESS v5 WAY (Catch-all using wildcard matching syntax)
// CLEANEST FALLBACK
app.use((req, res, next) => {
  next(new AppError(`Can't find ${req.originalUrl} on this server!`, 404));
});
// 5. Connect Centralized Global Error Middleware
app.use(globalErrorHandler);

// Start listening for inbound traffic
const server = app.listen(env.PORT, () => {
  console.log(`🚀 System Engine initialized on Port ${env.PORT} under [${env.NODE_ENV}] mode.`);
});

// Configure Socket.IO Server integration
const { Server } = require('socket.io');
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (!origin || /^http:\/\/localhost:\d+$/.test(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true
  }
});

// Bind io instance to the express app context
app.set('io', io);

io.on('connection', (socket) => {
  console.log(`🔌 Real-time client node connected: ${socket.id}`);
  
  socket.on('disconnect', () => {
    console.log(`🔌 Real-time client node disconnected: ${socket.id}`);
  });
});

// Initialize Background Task Worker Engines
require('./workers/emailWorker');