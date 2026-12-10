import mongoose from 'mongoose';

const attachmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true },
    publicId: { type: String },
    size: { type: Number },
    mimeType: { type: String },
  },
  { _id: true }
);

const crmActivitySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['call', 'meeting', 'email', 'WhatsApp', 'note', 'task', 'site visit'],
      required: true,
      index: true,
    },
    subject: {
      type: String,
      required: [true, 'Activity subject is required'],
      trim: true,
      maxlength: 200,
    },
    notes: { type: String, trim: true },
    outcome: { type: String, trim: true },
    activityAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    durationMinutes: { type: Number, min: 0, default: 0 },
    dueDate: { type: Date, index: true },
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'CrmLead', index: true },
    contact: { type: mongoose.Schema.Types.ObjectId, ref: 'CrmContact', index: true },
    account: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', index: true },
    deal: { type: mongoose.Schema.Types.ObjectId, ref: 'CrmDeal', index: true },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      index: true,
    },
    sharedWith: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Employee' }],
    isProtected: { type: Boolean, default: false, index: true },
    done: { type: Boolean, default: false, index: true },
    doneAt: { type: Date },
    attachments: [attachmentSchema],
    linkedMeeting: { type: mongoose.Schema.Types.ObjectId, ref: 'Meeting' },
    reminderSent: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

crmActivitySchema.index({ owner: 1, done: 1, dueDate: 1 });

export const CrmActivity = mongoose.model('CrmActivity', crmActivitySchema);
export default CrmActivity;
