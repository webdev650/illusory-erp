import mongoose from 'mongoose';

const knowledgeArticleSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true, index: true },
    category: { type: String, required: true, trim: true, index: true },
    summary: { type: String, default: '', maxlength: 400 },
    body: { type: String, required: true },
    tags: [{ type: String, trim: true }],
    helpfulCount: { type: Number, default: 0 },
    notHelpfulCount: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true, index: true },
    isSample: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

knowledgeArticleSchema.index({ title: 'text', summary: 'text', tags: 'text', category: 'text' });

export const KnowledgeArticle = mongoose.model('KnowledgeArticle', knowledgeArticleSchema);
export default KnowledgeArticle;
