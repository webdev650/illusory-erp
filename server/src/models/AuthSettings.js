import mongoose from 'mongoose';

const authSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'default' },
    keepMeSignedInDefault: { type: Boolean, default: true },
    persistentSessionDays: { type: Number, min: 1, max: 90, default: 30 },
    forgotPasswordMode: { type: String, enum: ['otp', 'link', 'both'], default: 'both' },
    passwordExpiryDays: { type: Number, enum: [0, 90], default: 0 },
    passwordExpiryWarningDays: { type: Number, min: 1, max: 30, default: 7 },
    idleTimeoutMinutesByRole: {
      super_admin: { type: Number, min: 0, default: 30 },
      admin: { type: Number, min: 0, default: 30 },
      hr: { type: Number, min: 0, default: 30 },
      project_manager: { type: Number, min: 0, default: 0 },
      sales: { type: Number, min: 0, default: 0 },
      it_admin: { type: Number, min: 0, default: 0 },
      employee: { type: Number, min: 0, default: 0 },
    },
    idleWarningMinutes: { type: Number, min: 1, max: 10, default: 2 },
  },
  { timestamps: true }
);

export const AuthSettings = mongoose.model('AuthSettings', authSettingsSchema);
export default AuthSettings;
