// backend/models/User.js
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please provide your full name.'],
    trim: true
  },
  email: {
    type: String,
    required: [true, 'Please provide your university email.'],
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: [true, 'Please provide a password.'],
    minlength: 8,
    select: false // Prevents the password hash from being leaked in standard queries
  },
  role: {
    type: String,
    enum: ['student', 'club_leader', 'faculty'],
    default: 'student'
  },
  interests: [{
    type: String // Used by the AI Recommendation engine to map matching events
  }],
  skills: [{
    type: String // Used for club recruitment analysis
  }],
  joinedClubs: [{
    clubId: { type: mongoose.Schema.Types.ObjectId, ref: 'Club' },
    joinedAt: { type: Date, default: Date.now }
  }],
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});


// Document Pre-Save Middleware: Automatically hash passwords before writing to the database
// Modernized: Removed the 'next' callback parameter to let the async function handle the promise native resolution lifecycle.
userSchema.pre('save', async function() {
  if (!this.isModified('password')) return;

  // Hash the incoming plaintext password using salt calculation computational cost rounds
  this.password = await bcrypt.hash(this.password, 12);
});

// Instance Method: Verifies a candidate password against the database hash
userSchema.methods.correctPassword = async function(candidatePassword, userPassword) {
  return await bcrypt.compare(candidatePassword, userPassword);
};

module.exports = mongoose.model('User', userSchema);