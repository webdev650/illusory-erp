import mongoose from 'mongoose';

const grantActionLogSchema = new mongoose.Schema(
  {
    grant: { type: mongoose.Schema.Types.ObjectId, ref: 'AccessGrant', required: true, index: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    grantor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, required: true, trim: true },
    resource: { type: String, required: true, trim: true },
    summary: { type: String, default: '' },
    beforeRef: { type: String, default: '' },
    afterRef: { type: String, default: '' },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

grantActionLogSchema.index({ grantor: 1, createdAt: -1 });
grantActionLogSchema.index({ grant: 1, createdAt: -1 });

export const GrantActionLog = mongoose.model('GrantActionLog', grantActionLogSchema);
