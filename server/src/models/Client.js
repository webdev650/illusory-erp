import mongoose from 'mongoose';

const clientSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Client name is required'],
      trim: true,
      maxlength: 150
    },
    companyName: {
      type: String,
      trim: true,
      maxlength: 200
    },
    contactPerson: {
      type: String,
      trim: true,
      maxlength: 120
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email address']
    },
    phone: {
      type: String,
      trim: true
    },
    address: {
      type: String,
      trim: true
    },
    gstNumber: {
      type: String,
      trim: true,
      uppercase: true
    },
    gstin: {
      type: String,
      trim: true,
      uppercase: true,
      index: true
    },
    panEncrypted: {
      type: String,
      select: false
    },
    panMasked: {
      type: String,
      trim: true
    },
    industry: {
      type: String,
      trim: true
    },
    size: {
      type: String,
      trim: true
    },
    website: {
      type: String,
      trim: true
    },
    billingAddress: {
      line1: { type: String, trim: true },
      line2: { type: String, trim: true },
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      pincode: { type: String, trim: true },
      country: { type: String, trim: true, default: 'India' }
    },
    shippingAddress: {
      line1: { type: String, trim: true },
      line2: { type: String, trim: true },
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      pincode: { type: String, trim: true },
      country: { type: String, trim: true, default: 'India' }
    },
    state: {
      type: String,
      trim: true
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      index: true
    },
    sharedWith: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Employee'
      }
    ],
    isProtected: {
      type: Boolean,
      default: false,
      index: true
    },
    status: {
      type: String,
      enum: ['prospect', 'active', 'past', 'inactive'],
      default: 'active',
      index: true
    },
    healthNotes: {
      type: String,
      trim: true
    },
    tags: [{ type: String, trim: true }],
    isSample: {
      type: Boolean,
      default: false
    },
    notes: {
      type: String,
      trim: true
    },
    logo: {
      url: String,
      publicId: String
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true
    }
  },
  {
    timestamps: true
  }
);

clientSchema.index({ name: 'text', companyName: 'text', email: 'text' });

export default mongoose.model('Client', clientSchema);

