// backend/models/Application.js
const mongoose = require('mongoose');

const applicationSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'An application must belong to a student.']
  },
  club: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Club',
    required: [true, 'An application must target a specific club.']
  },
  status: {
    type: String,
    enum: ['APPLIED', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'ACCEPTED', 'REJECTED'],
    default: 'APPLIED'
  },
  answers: [{
    label: String,
    value: String
  }],
  interviewDetails: {
    date: Date,
    location: String,
    notes: String
  }
}, {
  timestamps: true
});

// COMPOUND INDEX: Speeds up a Club Leader's dashboard query when filtering their specific club applicants by screening state
applicationSchema.index({ club: 1, status: 1 });

module.exports = mongoose.model('Application', applicationSchema);