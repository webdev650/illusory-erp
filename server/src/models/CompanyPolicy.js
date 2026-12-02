import mongoose from 'mongoose';

const policyAckSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    version: { type: String, required: true },
    acknowledgedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const companyPolicySchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, trim: true, index: true },
    category: { type: String, default: 'General', trim: true, index: true },
    version: { type: String, default: '1.0', trim: true },
    effectiveDate: { type: Date, default: Date.now },
    summary: { type: String, default: '', maxlength: 600 },
    content: { type: String, default: '' },
    document: { type: mongoose.Schema.Types.ObjectId, ref: 'LibraryDocument', default: null },
    attachmentUrl: { type: String, default: '' },
    attachmentPublicId: { type: String, default: '' },
    attachmentName: { type: String, default: '' },
    isSample: { type: Boolean, default: false },
    requiresAcknowledgement: { type: Boolean, default: true },
    acknowledgements: [policyAckSchema],
    reminderSentAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isPublished: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

companyPolicySchema.index({ 'acknowledgements.employee': 1 });

export const CompanyPolicy = mongoose.model('CompanyPolicy', companyPolicySchema);
export default CompanyPolicy;
