import mongoose from 'mongoose';

const serviceLineSchema = new mongoose.Schema(
  {
    service: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    amountPaise: { type: Number, min: 0, default: 0 },
  },
  { _id: true }
);

const stageHistorySchema = new mongoose.Schema(
  {
    stage: { type: String, required: true, trim: true },
    enteredAt: { type: Date, required: true, default: Date.now },
    exitedAt: { type: Date },
    durationMinutes: { type: Number, default: 0 },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: { type: String, trim: true },
  },
  { _id: false }
);

const crmDealSchema = new mongoose.Schema(
  {
    dealNo: {
      type: String,
      unique: true,
      required: true,
      trim: true,
      uppercase: true,
    },
    title: {
      type: String,
      required: [true, 'Deal title is required'],
      trim: true,
      maxlength: 200,
    },
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: [true, 'Account is required'],
      index: true,
    },
    contact: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CrmContact',
    },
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
    serviceLines: [serviceLineSchema],
    valuePaise: {
      type: Number,
      min: 0,
      default: 0,
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
    },
    probability: {
      type: Number,
      min: 0,
      max: 100,
      default: 10,
    },
    expectedCloseDate: {
      type: Date,
      index: true,
    },
    pipeline: {
      type: String,
      default: 'Projects',
      trim: true,
      index: true,
    },
    stage: {
      type: String,
      default: 'New',
      trim: true,
      index: true,
    },
    stageEnteredAt: {
      type: Date,
      default: Date.now,
    },
    stageHistory: [stageHistorySchema],
    nextStep: { type: String, trim: true },
    lostReason: { type: String, trim: true },
    wonReason: { type: String, trim: true },
    competitors: [{ type: String, trim: true }],
    linkedQuotation: { type: mongoose.Schema.Types.ObjectId },
    linkedProject: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
    sourceLead: { type: mongoose.Schema.Types.ObjectId, ref: 'CrmLead' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

crmDealSchema.index({ title: 'text', dealNo: 'text' });
crmDealSchema.index({ owner: 1, pipeline: 1, stage: 1, isDeleted: 1 });

export const CrmDeal = mongoose.model('CrmDeal', crmDealSchema);
export default CrmDeal;
