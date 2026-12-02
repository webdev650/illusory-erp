import mongoose from 'mongoose';

const companyFaqSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, trim: true },
    answer: { type: String, required: true },
    category: { type: String, default: 'General', trim: true, index: true },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true, index: true },
    isSample: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const CompanyFaq = mongoose.model('CompanyFaq', companyFaqSchema);
export default CompanyFaq;
