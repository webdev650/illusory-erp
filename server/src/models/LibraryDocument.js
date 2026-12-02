import mongoose from 'mongoose';

const documentVersionSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true },
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    resourceType: { type: String, default: 'raw' },
    mimeType: { type: String, default: '' },
    fileName: { type: String, default: 'document' },
    bytes: { type: Number, default: 0 },
    changelog: { type: String, default: '' },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const libraryDocumentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    folder: { type: mongoose.Schema.Types.ObjectId, ref: 'LibraryFolder', default: null, index: true },
    category: {
      type: String,
      enum: ['policy', 'form', 'template', 'handbook', 'other'],
      default: 'other',
      index: true,
    },
    currentVersion: { type: Number, default: 1 },
    versions: [documentVersionSchema],
    allowedRoles: [{ type: String, trim: true }],
    allowedDepartments: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Department' }],
    isFormOrTemplate: { type: Boolean, default: false, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isArchived: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

libraryDocumentSchema.index({ title: 'text', description: 'text', category: 'text' });

export const LibraryDocument = mongoose.model('LibraryDocument', libraryDocumentSchema);
export default LibraryDocument;
