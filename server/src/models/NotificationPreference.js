import mongoose from 'mongoose';

const notificationPreferenceSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    soundEnabled: { type: Boolean, default: true },
    volume: { type: Number, default: 0.7, min: 0, max: 1 },
    soundNormal: { type: Boolean, default: true },
    soundHigh: { type: Boolean, default: true },
    mutedUntil: { type: Date, default: null },
    dnd: {
      enabled: { type: Boolean, default: false },
      startHour: { type: Number, default: 22 },
      endHour: { type: Number, default: 8 },
    },
    categories: {
      tasks: { type: Boolean, default: true },
      issues: { type: Boolean, default: true },
      releases: { type: Boolean, default: true },
      approvals: { type: Boolean, default: true }, // mandatory: cannot be turned off
      leave_attendance: { type: Boolean, default: true },
      support: { type: Boolean, default: true },
      meetings: { type: Boolean, default: true },
      delegation: { type: Boolean, default: true }, // mandatory: cannot be turned off
      security: { type: Boolean, default: true }, // mandatory: cannot be turned off
      utilities: { type: Boolean, default: true },
      crm: { type: Boolean, default: true },
      hr_neutral: { type: Boolean, default: true },
    },
    pushEnabled: { type: Boolean, default: false },
    pushDevices: [
      {
        endpoint: { type: String, required: true },
        label: { type: String, default: 'Browser Device' },
        addedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

export const NotificationPreference = mongoose.model('NotificationPreference', notificationPreferenceSchema);
