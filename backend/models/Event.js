// backend/models/Event.js
const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'An event must have a title.'],
    trim: true
  },
  description: {
    type: String, 
    required: [true, 'An event must contain structural context/details.']
  },
  club: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Club',
    required: [true, 'An event must be mapped back to an organizing club.']
  },
  status: {
    type: String,
    enum: ['DRAFT', 'PENDING_APPROVAL', 'LIVE', 'COMPLETED', 'REJECTED'],
    default: 'DRAFT'
  },
  venue: {
    type: String,
    required: [true, 'Please declare an intended campus venue.']
  },
  date: {
    type: Date,
    required: [true, 'An event must possess a scheduled calendar date position.']
  },
  budgetRequested: {
    type: Number,
    default: 0
  },
  ticketPrice: {
    type: Number,
    default: 0 
  },
  maxCapacity: {
    type: Number,
    required: [true, 'Please declare the strict spatial participant barrier limit.']
  },
  ticketsSold: {
    type: Number,
    default: 0
  },
  // 🛠️ FIX: Explicitly map the select-ready attendee vector string array block
  attendees: {
    type: [String],
    default: [],
    select: true // Ensures it is bundled in query responses natively
  },
  attendedStudents: {
    type: [String],
    default: []
  },
  tags: [{
    type: String 
  }]
}, {
  timestamps: true
});

eventSchema.index({ status: 1, date: 1 });

module.exports = mongoose.model('Event', eventSchema);