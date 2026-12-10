import mongoose from 'mongoose';

const crmContactSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Contact name is required'],
      trim: true,
      maxlength: 150,
    },
    role: {
      type: String,
      trim: true,
      maxlength: 120,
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
    whatsapp: {
      type: String,
      trim: true,
    },
    isDecisionMaker: {
      type: Boolean,
      default: false,
    },
    preferredChannel: {
      type: String,
      enum: ['email', 'phone', 'whatsapp', 'meeting'],
      default: 'email',
    },
    birthday: {
      type: Date,
    },
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: [true, 'Account is required'],
      index: true,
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
    notes: { type: String, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

crmContactSchema.index({ name: 'text', email: 'text', phone: 'text' });

export const CrmContact = mongoose.model('CrmContact', crmContactSchema);
export default CrmContact;
