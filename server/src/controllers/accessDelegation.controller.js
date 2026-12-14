import { AccessGrant } from '../models/AccessGrant.js';
import { GrantActionLog } from '../models/GrantActionLog.js';
import { User } from '../models/User.js';
import { Employee } from '../models/Employee.js';
import { Delegation } from '../models/Delegation.js';
import { logAudit } from '../middleware/audit.js';
import {
  HARD_DENY_PERMISSIONS,
  PRESET_PERMISSIONS,
  getEffectivePermissions,
  endGrantsOnGrantorReturn,
  invalidateUserPermCache,
} from '../services/accessDelegation.service.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';

const MAX_ACTIVE_GRANTS_PER_GRANTEE = 3;
const MAX_DURATION_DAYS = 30;

const requireRealSuperAdmin = (req, res) => {
  if (req.isViewAs || req.realUserRole !== 'super_admin') {
    sendError(res, 'Only a real Super Admin can manage access delegations.', 403);
    return false;
  }
  return true;
};

// GET /api/v1/delegations (Super Admin only)
export const listGrants = async (req, res, next) => {
  try {
    if (!requireRealSuperAdmin(req, res)) return;
    const { status, search } = req.query;
    const query = {};
    if (status) query.status = status;

    const grants = await AccessGrant.find(query)
      .populate('grantor', 'name email')
      .populate('grantee', 'name email')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    const filtered = search
      ? grants.filter((g) =>
          `${g.grantee?.name || ''} ${g.grantee?.email || ''} ${g.reason || ''}`
            .toLowerCase()
            .includes(String(search).toLowerCase())
        )
      : grants;

    return sendSuccess(res, filtered, 'Access grants retrieved');
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/delegations (Super Admin only)
export const createGrant = async (req, res, next) => {
  try {
    if (!requireRealSuperAdmin(req, res)) return;
    const {
      granteeId,
      scope = 'custom',
      startAt,
      endAt,
      reason,
      endsOnGrantorReturn = true,
      includes = {},
      includeSensitive = false,
      includeSuperAdminRecords = false,
      includeGrantorPersonal = false,
      linkApprovalDelegation = false,
      probationOverrideReason = '',
    } = req.body || {};

    if (!granteeId || !startAt || !endAt || !reason || String(reason).trim().length < 3) {
      return sendError(res, 'granteeId, startAt, endAt, and reason are required.', 400);
    }
    if (String(granteeId) === String(req.realUser._id)) {
      return sendError(res, 'Cannot delegate access to yourself.', 400);
    }

    const start = new Date(startAt);
    const end = new Date(endAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return sendError(res, 'Invalid startAt/endAt range.', 400);
    }

    const durationDays = (end - start) / (1000 * 60 * 60 * 24);
    if (durationDays > MAX_DURATION_DAYS) {
      return sendError(res, `Maximum delegation duration is ${MAX_DURATION_DAYS} days.`, 400);
    }

    const grantee = await User.findById(granteeId).populate('employee').lean();
    if (!grantee || !grantee.isActive) {
      return sendError(res, 'Grantee must be an active user.', 400);
    }

    const empStatus = grantee.employee?.status || grantee.employee?.employment?.status;
    if (empStatus === 'probation' && !probationOverrideReason) {
      return sendError(res, 'Grantee is on probation. Provide a probationOverrideReason to proceed.', 400);
    }

    const activeCount = await AccessGrant.countDocuments({
      grantee: granteeId,
      status: { $in: ['scheduled', 'active'] },
      endAt: { $gt: new Date() },
    });
    if (activeCount >= MAX_ACTIVE_GRANTS_PER_GRANTEE) {
      return sendError(res, `Grantee already has the maximum of ${MAX_ACTIVE_GRANTS_PER_GRANTEE} active grants.`, 400);
    }

    const rawPerms = Array.isArray(includes.permissions) && includes.permissions.length > 0
      ? includes.permissions
      : PRESET_PERMISSIONS[scope] || [];

    const grantorPerms = new Set(req.realUser.role?.permissions || []);
    const grantorHasWildcard = grantorPerms.has('*');

    const safePerms = rawPerms.filter((p) => {
      if (HARD_DENY_PERMISSIONS.has(p)) {
        return p === 'safety_info.view' && Boolean(includeSensitive);
      }
      return grantorHasWildcard || grantorPerms.has(p);
    });

    const now = new Date();
    const initialStatus = start <= now && end > now ? 'active' : 'scheduled';

    const grant = await AccessGrant.create({
      grantor: req.realUser._id,
      grantee: granteeId,
      scope,
      startAt: start,
      endAt: end,
      reason: String(reason).trim(),
      status: initialStatus,
      endsOnGrantorReturn: Boolean(endsOnGrantorReturn),
      includes: {
        permissions: safePerms,
        modules: Array.isArray(includes.modules) ? includes.modules : [],
        pages: Array.isArray(includes.pages) ? includes.pages : [],
      },
      includeSensitive: Boolean(includeSensitive),
      includeSuperAdminRecords: Boolean(includeSuperAdminRecords),
      includeGrantorPersonal: Boolean(includeGrantorPersonal),
      linkApprovalDelegation: Boolean(linkApprovalDelegation),
      probationOverrideReason: String(probationOverrideReason || ''),
    });

    if (linkApprovalDelegation) {
      await Delegation.create({
        delegator: req.realUser._id,
        delegate: granteeId,
        startDate: start,
        endDate: end,
        reason: `Linked to AccessGrant ${grant._id}: ${reason}`,
        isActive: true,
      }).catch(() => {});
    }

    invalidateUserPermCache(granteeId);
    await logAudit({
      req,
      action: 'ACCESS_GRANT_CREATED',
      entity: 'AccessGrant',
      entityId: grant._id,
      changes: { granteeId, scope, startAt: start, endAt: end, reason },
    });

    return sendSuccess(res, grant, 'Access delegation created', 201);
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/delegations/:id/revoke (Super Admin only)
export const revokeGrant = async (req, res, next) => {
  try {
    if (!requireRealSuperAdmin(req, res)) return;
    const { id } = req.params;
    const { revokeReason = 'Manual revocation' } = req.body || {};

    const grant = await AccessGrant.findById(id);
    if (!grant) return sendError(res, 'Grant not found', 404);

    grant.status = 'revoked';
    grant.revokedAt = new Date();
    grant.revokedBy = req.realUser._id;
    grant.revokeReason = String(revokeReason);
    grant.endedBy = 'manual';
    await grant.save();

    invalidateUserPermCache(grant.grantee);
    await logAudit({
      req,
      action: 'ACCESS_GRANT_REVOKED',
      entity: 'AccessGrant',
      entityId: grant._id,
      changes: { revokeReason },
    });

    return sendSuccess(res, grant, 'Access delegation revoked');
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/delegations/my (Grantee: active grants for banner)
export const getMyActiveGrants = async (req, res, next) => {
  try {
    const basePerms = req.user.role?.permissions || [];
    const { permissions, activeGrants, sources } = await getEffectivePermissions(req.user._id, basePerms);
    return sendSuccess(res, { activeGrants, permissions, sources }, 'Active delegations retrieved');
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/delegations/im-back (Grantor presses "I'm back" or "End all")
export const grantorImBack = async (req, res, next) => {
  try {
    if (!requireRealSuperAdmin(req, res)) return;
    const ended = await endGrantsOnGrantorReturn(req.realUser._id, 'grantor_return');
    return sendSuccess(
      res,
      { endedCount: ended.length, ended },
      ended.length ? `Delegated access for ${ended.map((g) => g.grantee?.name || 'user').join(', ')} ended because you are back.` : 'No active delegations to end.'
    );
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/delegations/while-away-report (Super Admin only)
export const getWhileAwayReport = async (req, res, next) => {
  try {
    if (!requireRealSuperAdmin(req, res)) return;
    const logs = await GrantActionLog.find({ grantor: req.realUser._id })
      .populate('actor', 'name email')
      .populate('grant', 'scope startAt endAt status')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    return sendSuccess(res, logs, 'While-you-were-away report retrieved');
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/delegations/effective-access/:userId (Super Admin only)
export const getEffectiveAccessForUser = async (req, res, next) => {
  try {
    if (!requireRealSuperAdmin(req, res)) return;
    const target = await User.findById(req.params.userId).populate('role').lean();
    if (!target) return sendError(res, 'User not found', 404);
    const { permissions, activeGrants, sources } = await getEffectivePermissions(target._id, target.role?.permissions || []);
    return sendSuccess(res, { user: { _id: target._id, name: target.name, email: target.email, role: target.role?.name }, permissions, activeGrants, sources }, 'Effective access retrieved');
  } catch (err) {
    next(err);
  }
};
