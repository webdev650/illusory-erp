import mongoose from 'mongoose';

const categoryRuleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    defaultTeam: { type: String, enum: ['hr', 'it_admin', 'super_admin'], default: 'hr' },
    autoAssigneeEmployee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    isConfidentialDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const cannedReplySchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: { type: String, default: 'General' },
    body: { type: String, required: true },
  },
  { _id: true }
);

export const DEFAULT_SUPPORT_CATEGORIES = [
  { name: 'HR query', defaultTeam: 'hr', isConfidentialDefault: false, isActive: true },
  { name: 'Attendance issue', defaultTeam: 'hr', isConfidentialDefault: false, isActive: true },
  { name: 'Leave issue', defaultTeam: 'hr', isConfidentialDefault: false, isActive: true },
  { name: 'IT or access', defaultTeam: 'it_admin', isConfidentialDefault: false, isActive: true },
  { name: 'Software or tools', defaultTeam: 'it_admin', isConfidentialDefault: false, isActive: true },
  { name: 'Assets', defaultTeam: 'it_admin', isConfidentialDefault: false, isActive: true },
  { name: 'Payroll or payslip', defaultTeam: 'hr', isConfidentialDefault: true, isActive: true },
  { name: 'Policy question', defaultTeam: 'hr', isConfidentialDefault: false, isActive: true },
  { name: 'Other', defaultTeam: 'hr', isConfidentialDefault: false, isActive: true },
];

const supportSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true, index: true },
    categories: {
      type: [categoryRuleSchema],
      default: DEFAULT_SUPPORT_CATEGORIES,
    },
    slaHours: {
      low: { type: Number, default: 48, min: 1 },
      normal: { type: Number, default: 24, min: 1 },
      high: { type: Number, default: 8, min: 1 },
      urgent: { type: Number, default: 4, min: 1 },
    },
    useWorkingHours: { type: Boolean, default: true },
    workStartHour: { type: Number, default: 10 }, // 10:00 IST
    workEndHour: { type: Number, default: 18.75 }, // 18:45 IST
    holidayAware: { type: Boolean, default: true },
    reopenWindowDays: { type: Number, default: 7, min: 1 },
    cannedReplies: {
      type: [cannedReplySchema],
      default: [
        {
          title: 'Ticket Received & Reviewing',
          category: 'General',
          body: 'Thank you for raising this request. Our team is reviewing the details and will update you shortly.',
        },
        {
          title: 'Request Additional Information',
          category: 'General',
          body: 'Could you please share a screenshot or exact date/time details so we can resolve this faster?',
        },
      ],
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const SupportSettings = mongoose.model('SupportSettings', supportSettingsSchema);
export default SupportSettings;
