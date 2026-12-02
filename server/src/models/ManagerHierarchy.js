import mongoose from 'mongoose';

const managerHierarchySchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      unique: true,
      index: true,
    },
    reportingManager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
      index: true,
    },
    roleKey: {
      type: String,
      default: 'employee',
      index: true,
    },
    isProtectedSubject: {
      type: Boolean,
      default: false,
      index: true,
    },
    directReports: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Employee',
      },
    ],
    indirectReports: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Employee',
      },
    ],
    allReports: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Employee',
      },
    ],
    ancestors: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Employee',
      },
    ],
    computedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

managerHierarchySchema.index({ directReports: 1 });
managerHierarchySchema.index({ allReports: 1 });

export const ManagerHierarchy = mongoose.model('ManagerHierarchy', managerHierarchySchema);
export default ManagerHierarchy;
