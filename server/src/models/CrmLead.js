import mongoose from 'mongoose';

const leadHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    field: { type: String, trim: true },
    oldValue: { type: mongoose.Schema.Types.Mixed },
    newValue: { type: mongoose.Schema.Types.Mixed },
    note: { type: String, trim: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const crmLeadSchema = new mongoose.Schema(
  {
    leadNo: {
      type: String,
      unique: true,
      required: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: [true, 'Lead name is required'],
      trim: true,
      maxlength: 150,
    },
    company: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      index: true,
    },
    designation: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    source: {
      type: String,
      trim: true,
      default: 'website form',
      index: true,
    },
    campaign: { type: String, trim: true },
    utm: {
      source: { type: String, trim: true },
      medium: { type: String, trim: true },
      campaign: { type: String, trim: true },
      term: { type: String, trim: true },
      content: { type: String, trim: true },
    },
    serviceInterest: [
      {
        type: String,
        enum: ['branding', 'UI/UX', 'website', 'app', 'marketing', 'video', 'other'],
      },
    ],
    budgetMinPaise: { type: Number, min: 0, default: 0 },
    budgetMaxPaise: { type: Number, min: 0, default: 0 },
    timeline: { type: String, trim: true },
    location: { type: String, trim: true },
    notes: { type: String, trim: true },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      index: true,
    },
    sharedWith: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Employee',
      },
    ],
    isProtected: {
      type: Boolean,
      default: false,
      index: true,
    },
    status: {
      type: String,
      enum: ['new', 'contacted', 'qualified', 'nurturing', 'unqualified', 'converted', 'lost'],
      default: 'new',
      index: true,
    },
    score: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    tags: [{ type: String, trim: true }],
    lostReason: { type: String, trim: true },
    consent: {
      given: { type: Boolean, default: false },
      source: { type: String, trim: true },
      recordedAt: { type: Date },
      note: { type: String, trim: true },
    },
    duplicateOf: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CrmLead',
      default: null,
    },
    createdFrom: {
      type: String,
      enum: ['manual', 'website', 'import', 'referral'],
      default: 'manual',
    },
    referredByEmployee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
    },
    convertedTo: {
      account: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
      contact: { type: mongoose.Schema.Types.ObjectId, ref: 'CrmContact' },
      deal: { type: mongoose.Schema.Types.ObjectId, ref: 'CrmDeal' },
      convertedAt: { type: Date },
      convertedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    },
    history: [leadHistorySchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

crmLeadSchema.index({ name: 'text', company: 'text', email: 'text', leadNo: 'text' });
crmLeadSchema.index({ owner: 1, status: 1, isDeleted: 1 });

export const CrmLead = mongoose.model('CrmLead', crmLeadSchema);
export default CrmLead;
