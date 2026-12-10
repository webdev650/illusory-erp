import mongoose from 'mongoose';

const payrollRunSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    month: { type: Number, required: true, min: 1, max: 12 },
    year: { type: Number, required: true, min: 2020, max: 2100 },
    totalDays: { type: Number, required: true, min: 28, max: 31 },
    payableDays: { type: Number, required: true, min: 0, max: 31 },
    unpaidLeaveDays: { type: Number, default: 0, min: 0 },
    grossPaise: { type: Number, required: true, min: 0 },
    deductionsPaise: { type: Number, required: true, min: 0 },
    netPaise: { type: Number, required: true, min: 0 },
    breakdown: {
      basicPaise: { type: Number, default: 0 },
      hraPaise: { type: Number, default: 0 },
      allowancesPaise: { type: Number, default: 0 },
      bonusPaise: { type: Number, default: 0 },
      pfPaise: { type: Number, default: 0 },
      esiPaise: { type: Number, default: 0 },
      ptPaise: { type: Number, default: 0 },
      tdsPaise: { type: Number, default: 0 },
      unpaidDeductionPaise: { type: Number, default: 0 },
    },
    status: {
      type: String,
      enum: ['draft', 'approved', 'paid'],
      default: 'draft',
      index: true,
    },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

payrollRunSchema.index({ employee: 1, month: 1, year: 1 }, { unique: true });

export const PayrollRun = mongoose.model('PayrollRun', payrollRunSchema);
export default PayrollRun;
