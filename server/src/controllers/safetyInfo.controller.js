import {
  SafetyInfo,
  SAFETY_FIELDS,
  encryptSafetyValue,
  decryptSafetyValue,
} from '../models/SafetyInfo.js';
import { Employee } from '../models/Employee.js';
import { User } from '../models/User.js';
import { AccessLog } from '../models/AccessLog.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';

const decryptAll = (doc) => {
  const out = {};
  for (const f of SAFETY_FIELDS) {
    out[f] = decryptSafetyValue(doc?.encryptedFields?.[f]);
  }
  return out;
};

// GET /api/v1/safety-info/my
export const getMySafetyInfo = async (req, res, next) => {
  try {
    const empId = req.user.employee?._id || req.user.employee;
    if (!empId) return sendError(res, 'Not found', 404);
    const doc = await SafetyInfo.findOne({ employee: empId }).lean();
    if (!doc) {
      return sendSuccess(
        res,
        { exists: false, fields: {}, consent: { accepted: false, version: 'v1.0' }, emergencyCard: { enabled: false, sharedFields: [] } },
        'No safety information added yet'
      );
    }
    return sendSuccess(
      res,
      {
        exists: true,
        fields: decryptAll(doc),
        consent: doc.consent,
        emergencyCard: doc.emergencyCard,
        updatedAt: doc.updatedAt,
      },
      'Safety information retrieved'
    );
  } catch (err) {
    next(err);
  }
};

// PUT /api/v1/safety-info/my
export const upsertMySafetyInfo = async (req, res, next) => {
  try {
    const empId = req.user.employee?._id || req.user.employee;
    if (!empId) return sendError(res, 'Not found', 404);

    const { fields = {}, consentAccepted, emergencyCard } = req.body || {};
    if (!consentAccepted) {
      return sendError(res, 'Please accept the privacy notice before saving safety information.', 400);
    }

    const encryptedFields = {};
    for (const f of SAFETY_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(fields, f)) {
        encryptedFields[f] = encryptSafetyValue(fields[f]);
      }
    }

    const existing = await SafetyInfo.findOne({ employee: empId });
    const mergedEncrypted = { ...(existing?.encryptedFields?.toObject?.() || existing?.encryptedFields || {}), ...encryptedFields };

    const safeShared = Array.isArray(emergencyCard?.sharedFields)
      ? emergencyCard.sharedFields.filter((f) => SAFETY_FIELDS.includes(f))
      : existing?.emergencyCard?.sharedFields || [];

    const doc = await SafetyInfo.findOneAndUpdate(
      { employee: empId },
      {
        $set: {
          employee: empId,
          encryptedFields: mergedEncrypted,
          consent: {
            accepted: true,
            version: 'v1.0',
            acceptedAt: existing?.consent?.acceptedAt || new Date(),
            withdrawnAt: null,
          },
          emergencyCard: {
            enabled: Boolean(emergencyCard?.enabled),
            sharedFields: safeShared,
          },
        },
      },
      { upsert: true, new: true }
    );

    return sendSuccess(res, { exists: true, consent: doc.consent, emergencyCard: doc.emergencyCard }, 'Safety information saved');
  } catch (err) {
    next(err);
  }
};

// DELETE /api/v1/safety-info/my
export const deleteMySafetyInfo = async (req, res, next) => {
  try {
    const empId = req.user.employee?._id || req.user.employee;
    if (!empId) return sendError(res, 'Not found', 404);
    await SafetyInfo.deleteOne({ employee: empId });
    return sendSuccess(res, { deleted: true }, 'Safety information permanently deleted');
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/safety-info/my/access-logs
export const getMySafetyAccessLogs = async (req, res, next) => {
  try {
    const empId = req.user.employee?._id || req.user.employee;
    if (!empId) return sendError(res, 'Not found', 404);
    const logs = await AccessLog.find({ subject: empId, resource: 'safety_info' })
      .populate('viewer', 'name email')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, logs, 'Safety information access logs retrieved');
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/safety-info/:employeeId/reveal (Super Admin only; everyone else gets 404)
export const revealSafetyInfo = async (req, res, next) => {
  try {
    if (req.userRole !== 'super_admin') {
      return sendError(res, 'Not found', 404);
    }
    const { employeeId } = req.params;
    const { reason, password } = req.body || {};
    if (!reason || String(reason).trim().length < 3) {
      return sendError(res, 'A valid reason is required to reveal safety information', 400);
    }
    if (!password) {
      return sendError(res, 'Password re-authentication is required', 400);
    }

    const actor = await User.findById(req.user._id).select('+passwordHash').lean();
    const userDoc = await User.findById(req.user._id).select('+passwordHash');
    if (!actor || !(await userDoc.comparePassword(password))) {
      return sendError(res, 'Invalid password', 401);
    }

    const targetEmp = await Employee.findById(employeeId).lean();
    if (!targetEmp) return sendError(res, 'Not found', 404);

    // Super Admin's own record is visible only to that Super Admin
    const targetUser = await User.findOne({ employee: employeeId }).populate('role').lean();
    const targetRole = String(targetUser?.role?.slug || targetUser?.role?.name || '').toLowerCase();
    if (targetRole.includes('super_admin') && String(targetUser?._id) !== String(req.user._id)) {
      return sendError(res, 'Not found', 404);
    }

    const doc = await SafetyInfo.findOne({ employee: employeeId }).lean();
    if (!doc) return sendError(res, 'Not found', 404);

    await AccessLog.create({
      viewer: req.user._id,
      subject: employeeId,
      resource: 'safety_info',
      action: 'REVEAL',
      reason: String(reason).trim(),
      ip: req.ip || '',
    }).catch(() => {});

    return sendSuccess(res, { fields: decryptAll(doc), consent: doc.consent }, 'Safety information revealed');
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/safety-info/:employeeId/emergency-card (Direct manager only if enabled; else 404)
export const getEmergencyCard = async (req, res, next) => {
  try {
    const { employeeId } = req.params;
    const viewerEmpId = req.user.employee?._id || req.user.employee;
    if (!viewerEmpId) return sendError(res, 'Not found', 404);

    const targetEmp = await Employee.findById(employeeId).select('reportingManager employment.reportingManager').lean();
    const mgrId = targetEmp?.employment?.reportingManager || targetEmp?.reportingManager;
    if (!targetEmp || String(mgrId) !== String(viewerEmpId)) {
      return sendError(res, 'Not found', 404);
    }

    const doc = await SafetyInfo.findOne({ employee: employeeId }).lean();
    if (!doc || !doc.emergencyCard?.enabled || !doc.emergencyCard.sharedFields?.length) {
      return sendError(res, 'Not found', 404);
    }

    const shared = {};
    for (const f of doc.emergencyCard.sharedFields) {
      if (SAFETY_FIELDS.includes(f)) {
        shared[f] = decryptSafetyValue(doc.encryptedFields?.[f]);
      }
    }

    await AccessLog.create({
      viewer: req.user._id,
      subject: employeeId,
      resource: 'safety_info',
      action: 'EMERGENCY_CARD_VIEW',
      reason: 'Manager emergency card view',
      ip: req.ip || '',
    }).catch(() => {});

    return sendSuccess(res, { fields: shared }, 'Emergency card retrieved');
  } catch (err) {
    next(err);
  }
};
