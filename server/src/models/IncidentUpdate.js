const mongoose = require('mongoose');

const incidentUpdateSchema = new mongoose.Schema(
  {
    incident: { type: mongoose.Schema.Types.ObjectId, ref: 'Incident', required: true, index: true },
    note: { type: String, required: true, trim: true },
    author: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('IncidentUpdate', incidentUpdateSchema);
