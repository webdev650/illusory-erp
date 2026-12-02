import mongoose from 'mongoose';

const visibilitySettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'default',
      unique: true,
      index: true,
    },
    managerSeesIndirect: {
      type: Boolean,
      default: true,
    },
    showAvailabilityStatus: {
      type: Boolean,
      default: true,
    },
    publicCardFields: {
      name: { type: Boolean, default: true },
      photo: { type: Boolean, default: true },
      designation: { type: Boolean, default: true },
      department: { type: Boolean, default: true },
      officialEmail: { type: Boolean, default: true },
      phone: { type: Boolean, default: true },
      reportingManager: { type: Boolean, default: true },
      availabilityStatus: { type: Boolean, default: true },
    },
    minAggregateGroupSize: {
      type: Number,
      default: 3,
      min: 2,
    },
    legalNoticeText: {
      type: String,
      default:
        'Employee monitoring and data access must follow company policy and applicable privacy law; confirm with a legal professional.',
    },
    employeeNoticeText: {
      type: String,
      default:
        'Your attendance, tasks and work activity are visible to your manager, HR and company administrators for work purposes.',
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

export const VisibilitySettings = mongoose.model('VisibilitySettings', visibilitySettingsSchema);
export default VisibilitySettings;
