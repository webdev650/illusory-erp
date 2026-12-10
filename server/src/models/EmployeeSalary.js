import mongoose from 'mongoose';

const employeeSalarySchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, unique: true, index: true },
    structure: { type: mongoose.Schema.Types.ObjectId, ref: 'SalaryStructure', default: null },
    basicPaise: { type: Number, required: true, min: 0 },
    hraPaise: { type: Number, default: 0, min: 0 },
    allowancesPaise: { type: Number, default: 0, min: 0 },
    bonusPaise: { type: Number, default: 0, min: 0 },
    pfPaise: { type: Number, default: 0, min: 0 },
    esiPaise: { type: Number, default: 0, min: 0 },
    ptPaise: { type: Number, default: 0, min: 0 },
    tdsPaise: { type: Number, default: 0, min: 0 },
    effectiveFrom: { type: Date, default: Date.now },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

export const EmployeeSalary = mongoose.model('EmployeeSalary', employeeSalarySchema);
export default EmployeeSalary;
