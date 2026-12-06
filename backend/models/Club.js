// backend/models/Club.js
const mongoose = require('mongoose');

const clubSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'A club must have a unique name.'],
    unique: true,
    trim: true
  },
  description: {
    type: String,
    required: [true, 'A club must have a descriptive overview.']
  },
  category: {
    type: String,
    required: [true, 'Specify a club domain (e.g., Technical, Cultural, Sports).']
  },
  logo: {
    type: String,
    default: 'default-club.png' // Cloudinary URL placeholder
  },
  leader: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'A club must be mapped to an active Club Leader.']
  },
  leaderEmail: {
    type: String,
    lowercase: true,
    trim: true
  },
  budget: {
    allocated: { type: Number, default: 0 },
    spent: { type: Number, default: 0 }
  },
  recruitmentActive: {
    type: Boolean,
    default: false // Toggled by Club Leader to open applications
  },
  recruitmentFormFields: [{
    label: String,
    fieldType: { type: String, enum: ['text', 'textarea', 'url'] },
    required: Boolean
  }]
}, {
  timestamps: true
});

// INDEX: Speeds up filtering clubs by specific categories on the student dashboard
clubSchema.index({ category: 1 });

module.exports = mongoose.model('Club', clubSchema);