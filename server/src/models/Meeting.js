import mongoose from 'mongoose';

const attendeeSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined', 'proposed'],
      default: 'pending',
    },
    proposedStart: { type: Date, default: null },
    proposedEnd: { type: Date, default: null },
    note: { type: String, default: '', maxlength: 300 },
    respondedAt: { type: Date, default: null },
  },
  { _id: true }
);

const guestSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
  },
  { _id: false }
);

const actionItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    dueDate: { type: Date, default: null },
    completed: { type: Boolean, default: false },
    linkedTask: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', default: null },
  },
  { _id: true }
);

const meetingAttachmentSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    fileName: { type: String, default: 'attachment' },
    mimeType: { type: String, default: '' },
    bytes: { type: Number, default: 0 },
  },
  { _id: false }
);

const meetingSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    organiser: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    organiserUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    attendees: [attendeeSchema],
    guests: [guestSchema],
    externalInviteEnabled: { type: Boolean, default: false },
    startAt: { type: Date, required: true, index: true },
    endAt: { type: Date, required: true, index: true },
    recurrence: {
      frequency: { type: String, enum: ['none', 'daily', 'weekly', 'monthly'], default: 'none' },
      interval: { type: Number, default: 1, min: 1 },
      count: { type: Number, default: 1, min: 1, max: 30 },
      until: { type: Date, default: null },
      seriesId: { type: String, default: null, index: true },
    },
    locationType: { type: String, enum: ['room', 'online', 'hybrid'], default: 'online' },
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'MeetingRoom', default: null, index: true },
    roomBookingStatus: {
      type: String,
      enum: ['none', 'confirmed', 'pending_approval', 'rejected'],
      default: 'none',
    },
    roomApprovalRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'ApprovalRequest', default: null },
    meetingLink: { type: String, default: '', trim: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null, index: true },
    agenda: { type: String, default: '' },
    attachments: [meetingAttachmentSchema],
    minutes: { type: String, default: '' },
    actionItems: [actionItemSchema],
    status: {
      type: String,
      enum: ['scheduled', 'cancelled', 'completed'],
      default: 'scheduled',
      index: true,
    },
    reminderMinutesBefore: { type: Number, default: 15, min: 0 },
    reminderDispatchedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

meetingSchema.index({ startAt: 1, endAt: 1, status: 1 });
meetingSchema.index({ room: 1, startAt: 1, endAt: 1, status: 1 });
meetingSchema.index({ 'attendees.employee': 1, startAt: 1 });

export const Meeting = mongoose.model('Meeting', meetingSchema);
export default Meeting;
