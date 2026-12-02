import mongoose from 'mongoose';

const attachmentSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    fileName: { type: String, default: 'attachment' },
    mimeType: { type: String, default: '' },
    bytes: { type: Number, default: 0 },
    resourceType: { type: String, default: 'image' },
  },
  { _id: false }
);

const ticketMessageSchema = new mongoose.Schema(
  {
    authorUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorEmployee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    authorName: { type: String, default: '' },
    authorRole: { type: String, default: '' },
    body: { type: String, required: true },
    attachments: [attachmentSchema],
    isInternal: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const ticketHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    actorUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, default: '' },
    fromValue: { type: String, default: '' },
    toValue: { type: String, default: '' },
    note: { type: String, default: '' },
    at: { type: Date, default: Date.now },
  },
  { _id: true }
);

const supportTicketSchema = new mongoose.Schema(
  {
    ticketNo: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },
    requesterUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      required: true,
    },
    priority: {
      type: String,
      enum: ['low', 'normal', 'high', 'urgent'],
      default: 'normal',
      index: true,
    },
    attachments: [attachmentSchema],
    status: {
      type: String,
      enum: ['open', 'in_progress', 'waiting_for_employee', 'resolved', 'closed', 'reopened'],
      default: 'open',
      index: true,
    },
    team: {
      type: String,
      enum: ['hr', 'it_admin', 'super_admin'],
      default: 'hr',
      index: true,
    },
    assignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
      index: true,
    },
    dueAt: {
      type: Date,
      required: true,
      index: true,
    },
    firstResponseAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    slaBreached: {
      type: Boolean,
      default: false,
      index: true,
    },
    escalationSentAt: {
      type: Date,
      default: null,
    },
    isConfidential: {
      type: Boolean,
      default: false,
      index: true,
    },
    isSuperAdminTicket: {
      type: Boolean,
      default: false,
      index: true,
    },
    aboutEmployee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    mergedInto: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SupportTicket',
      default: null,
    },
    satisfaction: {
      rating: { type: Number, min: 1, max: 5, default: null },
      comment: { type: String, default: '', maxlength: 600 },
      ratedAt: { type: Date, default: null },
    },
    messages: [ticketMessageSchema],
    history: [ticketHistorySchema],
  },
  { timestamps: true }
);

supportTicketSchema.index({ requester: 1, status: 1, createdAt: -1 });
supportTicketSchema.index({ team: 1, status: 1, dueAt: 1 });
supportTicketSchema.index({ isConfidential: 1, isSuperAdminTicket: 1, status: 1 });

export const SupportTicket = mongoose.model('SupportTicket', supportTicketSchema);
export default SupportTicket;
