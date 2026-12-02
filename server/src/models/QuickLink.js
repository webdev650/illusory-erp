import mongoose from 'mongoose';

const quickLinkSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    category: { type: String, default: 'Tools', trim: true },
    allowedRoles: [{ type: String, trim: true }],
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const QuickLink = mongoose.model('QuickLink', quickLinkSchema);
export default QuickLink;
