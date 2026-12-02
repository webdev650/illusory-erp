import mongoose from 'mongoose';

const accessLogSchema = new mongoose.Schema(
  {
    viewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    viewerEmployee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    viewerEmail: {
      type: String,
      default: '',
    },
    viewerRole: {
      type: String,
      default: '',
    },
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    subjectEmail: {
      type: String,
      default: '',
    },
    resource: {
      type: String,
      required: true,
      trim: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    reason: {
      type: String,
      default: '',
    },
    isSensitiveReveal: {
      type: Boolean,
      default: false,
      index: true,
    },
    viewAsSession: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ViewAsSession',
      default: null,
    },
    ip: {
      type: String,
      default: '',
    },
    userAgent: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

// Required indexes on subject, viewer, createdAt
accessLogSchema.index({ subject: 1, createdAt: -1 });
accessLogSchema.index({ viewer: 1, createdAt: -1 });
accessLogSchema.index({ createdAt: -1 });
accessLogSchema.index({ subject: 1, isSensitiveReveal: 1, createdAt: -1 });

export const AccessLog = mongoose.model('AccessLog', accessLogSchema);
export default AccessLog;
