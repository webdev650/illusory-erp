import mongoose from 'mongoose';

const designationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    description: { type: String, default: '' },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

designationSchema.index({ code: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });

export const Designation = mongoose.model('Designation', designationSchema);
export default Designation;
