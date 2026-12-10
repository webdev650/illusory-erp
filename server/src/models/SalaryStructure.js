import mongoose from 'mongoose';

const salaryStructureSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    basicPaise: { type: Number, required: true, min: 0 },
    hraPaise: { type: Number, default: 0, min: 0 },
    allowancesPaise: { type: Number, default: 0, min: 0 },
    pfPercent: { type: Number, default: 12, min: 0, max: 100 },
    esiPercent: { type: Number, default: 0.75, min: 0, max: 100 },
    ptPaise: { type: Number, default: 20000, min: 0 }, // 200 INR default
    tdsPaise: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

export const SalaryStructure = mongoose.model('SalaryStructure', salaryStructureSchema);
export default SalaryStructure;
