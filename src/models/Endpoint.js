const mongoose = require('mongoose');
const { parseTargetUrl } = require('../security/targetUrl');

const endpointSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 120,
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2048,
      validate: {
        validator(value) {
          try {
            parseTargetUrl(value);
            return true;
          } catch {
            return false;
          }
        },
        message: 'URL must be an absolute HTTP or HTTPS address on a public network',
      },
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
    lastStatus: {
      type: String,
      enum: ['up', 'down', null],
      default: null,
    },
    lastResponseTimeMs: {
      type: Number,
      min: 0,
      default: null,
    },
    uptimePercentage: {
      type: Number,
      min: 0,
      max: 100,
      default: 100,
    },
  },
  { timestamps: true }
);

endpointSchema.index({ enabled: 1, createdAt: 1 });

module.exports = mongoose.model('Endpoint', endpointSchema);
