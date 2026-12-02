import mongoose from 'mongoose';

const libraryFolderSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    parent: { type: mongoose.Schema.Types.ObjectId, ref: 'LibraryFolder', default: null, index: true },
    category: {
      type: String,
      enum: ['policy', 'form', 'template', 'handbook', 'other'],
      default: 'other',
      index: true,
    },
    allowedRoles: [{ type: String, trim: true }], // Empty array = all roles allowed
    allowedDepartments: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Department' }], // Empty array = all departments allowed
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const LibraryFolder = mongoose.model('LibraryFolder', libraryFolderSchema);
export default LibraryFolder;
