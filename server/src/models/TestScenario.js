import mongoose from 'mongoose';

const testScenarioSchema = new mongoose.Schema(
  {
    code: { type: String, unique: true, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    validationCriteria: { type: String, required: true, trim: true, maxlength: 1000 },
    expectedBehaviour: { type: String, required: true, trim: true, maxlength: 1000 },
    category: { type: String, trim: true, default: 'General' },
    isDefault: { type: Boolean, default: false, index: true },
    isActive: { type: Boolean, default: true, index: true },
    isSample: { type: Boolean, default: false },
    order: { type: Number, default: 100 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const TestScenario = mongoose.model('TestScenario', testScenarioSchema);
export default TestScenario;
