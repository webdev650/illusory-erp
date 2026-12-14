import mongoose from 'mongoose';

const accessGrantSchema = new mongoose.Schema(
  {
    grantor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    grantee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    scope: {
      type: String,
      enum: ['single_page', 'whole_module', 'admin_away', 'full_access', 'custom'],
      default: 'custom',
    },
    startAt: { type: Date, required: true, index: true },
    endAt: { type: Date, required: true, index: true },
    reason: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['scheduled', 'active', 'expired', 'revoked'],
      default: 'scheduled',
      index: true,
    },
    endsOnGrantorReturn: { type: Boolean, default: true },
    includes: {
      permissions: { type: [String], default: [] },
      modules: { type: [String], default: [] },
      pages: { type: [String], default: [] },
    },
    includeSensitive: { type: Boolean, default: false },
    includeSuperAdminRecords: { type: Boolean, default: false },
    includeGrantorPersonal: { type: Boolean, default: false },
    linkApprovalDelegation: { type: Boolean, default: false },
    probationOverrideReason: { type: String, default: '' },
    revokedAt: { type: Date, default: null },
    revokedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    revokeReason: { type: String, default: '' },
    endedBy: {
      type: String,
      enum: ['expiry', 'grantor_return', 'manual', 'policy', null],
      default: null,
    },
    lastUsedAt: { type: Date, default: null },
    usageCount: { type: Number, default: 0 },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

accessGrantSchema.index({ grantee: 1, status: 1, startAt: 1, endAt: 1 });
accessGrantSchema.index({ grantor: 1, status: 1, endsOnGrantorReturn: 1 });

export const AccessGrant = mongoose.model('AccessGrant', accessGrantSchema);
