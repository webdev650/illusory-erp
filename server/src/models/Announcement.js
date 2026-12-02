import mongoose from 'mongoose';

const announcementAttachmentSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    fileName: { type: String, default: 'attachment' },
    mimeType: { type: String, default: '' },
    bytes: { type: Number, default: 0 },
  },
  { _id: false }
);

const readReceiptSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    readAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const acknowledgementSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    acknowledgedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true },
    audience: {
      type: String,
      enum: ['all', 'department', 'role', 'selected'],
      default: 'all',
      index: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
    },
    role: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Role',
      default: null,
    },
    selectedEmployees: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Employee',
      },
    ],
    pinned: { type: Boolean, default: false },
    publishAt: { type: Date, default: Date.now, index: true },
    expiresAt: { type: Date, default: null, index: true },
    attachment: {
      url: { type: String, default: '' },
      publicId: { type: String, default: '' },
    },
    attachments: [announcementAttachmentSchema],
    requiresAcknowledgement: { type: Boolean, default: false },
    readReceipts: [readReceiptSchema],
    acknowledgements: [acknowledgementSchema],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

announcementSchema.index({ pinned: -1, publishAt: -1, createdAt: -1 });
announcementSchema.index({ 'readReceipts.user': 1 });

export const Announcement = mongoose.model('Announcement', announcementSchema);
export default Announcement;
