import crypto from 'crypto';
import Employee from '../models/Employee.js';
import User from '../models/User.js';
import Shift from '../models/Shift.js';
import ShiftAssignment from '../models/ShiftAssignment.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { logAudit } from '../middleware/audit.js';
import { invalidateHierarchyCache, resolveViewer } from '../services/visibility.service.js';

const generateStrongTempPassword = () => {
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `Ids@${rand}7!`;
};

// GET /api/v1/hr/account-setup
export const listAccountSetupStatus = async (req, res, next) => {
  try {
    const viewer = await resolveViewer(req);
    const empQuery = { isDeleted: false };
    if (!viewer.isSuperAdmin) {
      empQuery.isProtected = { $ne: true };
    }

    const [employees, users, shifts, shiftAssigns] = await Promise.all([
      Employee.find(empQuery)
        .populate('employment.reportingManager', 'employeeId personal.firstName personal.lastName')
        .populate('employment.shift', 'name startTime endTime workingMinutes')
        .populate('employment.department', 'name code')
        .sort({ isDemo: 1, 'personal.firstName': 1 })
        .lean(),
      User.find({}).populate('role', 'key name').lean(),
      Shift.find({}).sort({ isDefault: -1, name: 1 }).lean(),
      ShiftAssignment.find({ isActive: { $ne: false } }).populate('shift', 'name startTime endTime workingMinutes').lean(),
    ]);

    const userByEmp = new Map(users.map((u) => [String(u.employee), u]));
    const saByEmp = new Map(shiftAssigns.map((s) => [String(s.employee), s]));
    const defaultShift = shifts.find((s) => s.isDefault) || null;

    const rows = employees
      .filter((e) => {
        const u = userByEmp.get(String(e._id));
        if (!viewer.isSuperAdmin && u?.role?.key === 'super_admin') return false;
        return true;
      })
      .map((e) => {
        const u = userByEmp.get(String(e._id));
        const sa = saByEmp.get(String(e._id));
        const resolvedShift = e.employment?.shift || sa?.shift || defaultShift || null;
        return {
          _id: e._id,
          employeeId: e.employeeId,
          isDemo: Boolean(e.isDemo),
          name: `${e.personal?.firstName || ''} ${e.personal?.lastName || ''}`.trim(),
          email: e.personal?.officialEmail || '',
          department: e.employment?.department?.name || '',
          status: e.status,
          hasLogin: Boolean(u),
          userId: u?._id || null,
          roleKey: u?.role?.key || null,
          roleName: u?.role?.name || null,
          mustChangePassword: u?.mustChangePassword ?? null,
          tempPasswordExpiresAt: u?.tempPasswordExpiresAt || null,
          userActive: u?.isActive ?? null,
          reportingManager: e.employment?.reportingManager || null,
          shift: resolvedShift,
          hasDirectShift: Boolean(e.employment?.shift || sa?.shift),
        };
      });

    return sendSuccess(res, { rows, shifts, managers: rows });
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/hr/account-setup/:employeeId/reset-password
export const hrResetTempPassword = async (req, res, next) => {
  try {
    const viewer = await resolveViewer(req);
    const emp = await Employee.findById(req.params.employeeId).lean();
    if (!emp || emp.isDeleted) return sendError(res, 'Employee not found', 404);
    if (emp.isProtected && !viewer.isSuperAdmin) return sendError(res, 'Employee not found', 404);

    const user = await User.findOne({ employee: emp._id }).populate('role', 'key');
    if (!user) return sendError(res, 'No login user account linked to this employee', 404);
    if (user.role?.key === 'super_admin' && !viewer.isSuperAdmin) {
      return sendError(res, 'Employee not found', 404);
    }

    const tempPassword = generateStrongTempPassword();
    const passwordHash = await User.hashPassword(tempPassword);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7-day expiry

    user.passwordHash = passwordHash;
    user.mustChangePassword = true;
    user.tempPasswordExpiresAt = expiresAt;
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    await logAudit({
      req,
      action: 'HR_RESET_TEMP_PASSWORD',
      entity: 'User',
      entityId: user._id,
      changes: { employeeId: emp.employeeId, expiresAt },
    });

    // Returned ONCE in response; never stored in plaintext
    return sendSuccess(
      res,
      {
        email: user.email,
        temporaryPassword: tempPassword,
        expiresAt,
      },
      'Temporary password generated (shown once, valid for 7 days)'
    );
  } catch (err) {
    next(err);
  }
};

// PATCH /api/v1/hr/account-setup/:employeeId
export const hrAssignShiftAndManager = async (req, res, next) => {
  try {
    const viewer = await resolveViewer(req);
    const emp = await Employee.findById(req.params.employeeId);
    if (!emp || emp.isDeleted) return sendError(res, 'Employee not found', 404);
    if (emp.isProtected && !viewer.isSuperAdmin) return sendError(res, 'Employee not found', 404);

    const { shiftId, reportingManagerId } = req.body;
    const changes = {};

    if (shiftId !== undefined) {
      if (shiftId) {
        const shiftDoc = await Shift.findById(shiftId);
        if (!shiftDoc) return sendError(res, 'Shift not found', 404);
        emp.employment.shift = shiftDoc._id;
        changes.shift = shiftDoc.name;
      } else {
        emp.employment.shift = null;
        changes.shift = null;
      }
    }

    if (reportingManagerId !== undefined) {
      if (reportingManagerId && String(reportingManagerId) === String(emp._id)) {
        return sendError(res, 'An employee cannot report to themselves', 400);
      }
      emp.employment.reportingManager = reportingManagerId || null;
      changes.reportingManager = reportingManagerId || null;
    }

    await emp.save();
    await invalidateHierarchyCache();

    await logAudit({
      req,
      action: 'HR_ACCOUNT_SETUP_UPDATE',
      entity: 'Employee',
      entityId: emp._id,
      changes,
    });

    return sendSuccess(res, emp, 'Employee shift & manager updated');
  } catch (err) {
    next(err);
  }
};

export default {
  listAccountSetupStatus,
  hrResetTempPassword,
  hrAssignShiftAndManager,
};
