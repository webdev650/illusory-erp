import mongoose from 'mongoose';

const authEventSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    result: { type: String, enum: ['success', 'failure'], required: true, index: true },
    reason: { type: String, default: '' },
    ip: { type: String, default: '' },
    device: { type: String, default: 'Desktop Browser' },
    browser: { type: String, default: '' },
    os: { type: String, default: '' },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

// Retain login/logout events for 12 months
authEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 });

export const AuthEvent = mongoose.model('AuthEvent', authEventSchema);
export default AuthEvent;
