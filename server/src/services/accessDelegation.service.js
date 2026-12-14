import { AccessGrant } from '../models/AccessGrant.js';
import { GrantActionLog } from '../models/GrantActionLog.js';

export const HARD_DENY_PERMISSIONS = new Set([
  'role.manage',
  'role.update',
  'delegation.manage',
  'system.automation',
  'security.manage',
  'audit.delete',
  'audit.edit',
  'super_admin.manage',
  'safety_info.view',
]);

export const PRESET_PERMISSIONS = {
  single_page: [],
  whole_module: [],
  admin_away: ['employee.read', 'attendance.read', 'attendance.manage', 'leave.read', 'leave.approve', 'approval.manage'],
  full_access: [
    'employee.read', 'employee.create', 'employee.update',
    'attendance.read', 'attendance.manage',
    'leave.read', 'leave.approve',
    'approval.manage', 'project.read', 'project.manage',
    'support.manage', 'utilities.manage', 'report.export',
  ],
};

// User-keyed permission cache (invalidated immediately when a grant starts/ends/is revoked)
const permCache = new Map();

export const invalidateUserPermCache = (userId) => {
  if (userId) permCache.delete(String(userId));
};

export const getEffectivePermissions = async (userId, basePermissions = [], now = new Date()) => {
  // Compute expiry on read without depending on cron
  await AccessGrant.updateMany(
    { grantee: userId, status: { $in: ['scheduled', 'active'] }, endAt: { $lte: now } },
    { $set: { status: 'expired', endedBy: 'expiry' } }
  );

  // Activate scheduled grants whose startAt <= now < endAt
  await AccessGrant.updateMany(
    { grantee: userId, status: 'scheduled', startAt: { $lte: now }, endAt: { $gt: now } },
    { $set: { status: 'active' } }
  );

  const activeGrants = await AccessGrant.find({
    grantee: userId,
    status: 'active',
    startAt: { $lte: now },
    endAt: { $gt: now },
  })
    .populate({ path: 'grantor', select: 'name email isActive role', populate: { path: 'role', select: 'slug name' } })
    .lean();

  const validGrants = [];
  for (const g of activeGrants) {
    const grantorRole = String(g.grantor?.role?.slug || g.grantor?.role?.name || '').toLowerCase();
    if (!g.grantor?.isActive || !grantorRole.includes('super_admin')) {
      await AccessGrant.updateOne({ _id: g._id }, { $set: { status: 'revoked', endedBy: 'policy', revokeReason: 'Grantor inactive or role changed' } });
      continue;
    }
    validGrants.push(g);
  }

  const merged = new Set(basePermissions);
  const sources = {};
  for (const p of basePermissions) sources[p] = 'role';

  for (const g of validGrants) {
    for (const p of g.includes?.permissions || []) {
      if (HARD_DENY_PERMISSIONS.has(p)) {
        if (p === 'safety_info.view' && g.includeSensitive) {
          merged.add(p);
          sources[p] = `grant:${g._id}`;
        }
        continue;
      }
      merged.add(p);
      if (!sources[p]) sources[p] = `grant:${g._id}`;
    }
  }

  return {
    permissions: Array.from(merged),
    activeGrants: validGrants,
    sources,
  };
};

export const endGrantsOnGrantorReturn = async (grantorId, endedBy = 'grantor_return') => {
  const grants = await AccessGrant.find({
    grantor: grantorId,
    status: { $in: ['scheduled', 'active'] },
    endsOnGrantorReturn: true,
  }).populate('grantee', 'name email');

  if (!grants.length) return [];

  await AccessGrant.updateMany(
    { _id: { $in: grants.map((g) => g._id) } },
    { $set: { status: 'expired', endedBy, revokedAt: new Date() } }
  );

  for (const g of grants) {
    invalidateUserPermCache(g.grantee?._id || g.grantee);
  }
  return grants;
};

export const logGrantAction = async ({ grantId, actorId, grantorId, action, resource, summary = '', beforeRef = '', afterRef = '' }) => {
  await AccessGrant.updateOne({ _id: grantId }, { $set: { lastUsedAt: new Date() }, $inc: { usageCount: 1 } }).catch(() => {});
  return GrantActionLog.create({
    grant: grantId,
    actor: actorId,
    grantor: grantorId,
    action,
    resource,
    summary,
    beforeRef,
    afterRef,
  }).catch(() => {});
};
