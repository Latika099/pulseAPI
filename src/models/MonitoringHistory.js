const mongoose = require('mongoose');

const monitoringHistorySchema = new mongoose.Schema(
  {
    endpoint: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Endpoint',
      required: true,
      index: true,
    },
    checkedAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    status: {
      type: String,
      required: true,
      enum: ['up', 'down'],
    },
    statusCode: {
      type: Number,
      min: 100,
      max: 599,
      default: null,
    },
    responseTimeMs: {
      type: Number,
      required: true,
      min: 0,
    },
    error: {
      type: String,
      maxlength: 1000,
      default: null,
    },
  },
  { timestamps: true }
);

monitoringHistorySchema.index({ endpoint: 1, checkedAt: -1 });

module.exports = mongoose.model('MonitoringHistory', monitoringHistorySchema);
