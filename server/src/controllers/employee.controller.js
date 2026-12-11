import mongoose from 'mongoose';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { Employee } from '../models/Employee.js';
import { User } from '../models/User.js';
import { Role } from '../models/Role.js';
import { Session } from '../models/Session.js';
import { LeavePolicyYear } from '../models/LeavePolicyYear.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { sanitizeEmployee } from '../utils/masking.js';
import { logAudit } from '../middleware/audit.js';
import { initiateExitClearance } from '../services/asset.service.js';
import { recalculatePolicyYearBalances } from '../services/settlement.service.js';
import { executeLifecycleAction } from '../services/employeeLifecycle.service.js';
import { getOrgChartTree, auditEmployeeDataQuality } from '../services/employeeAudit.service.js';
import { calculateProfileCompleteness } from '../utils/completeness.js';
import {
  canView,
  projectRecord,
  applySubjectFilter,
  getVisibilitySettings,
  getCoarseAvailabilityMap,
  invalidateHierarchyCache,
  logAccess,
  sendVisibilityDenied,
  toIdStr,
} from '../services/visibility.service.js';

// GET /api/v1/employees - List employees with filters & pagination
export const listEmployees = async (req, res, next) => {
  try {
    const { search, department, status, sortBy = 'createdAt', sortOrder = 'desc', page = 1, limit = 10 } = req.query;

    const query = { isDeleted: false };

    // Search by firstName, lastName, officialEmail, or employeeId (regex-escaped)
    if (search) {
      const safeSearch = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { 'personal.firstName': { $regex: safeSearch, $options: 'i' } },
        { 'personal.lastName': { $regex: safeSearch, $options: 'i' } },
        { 'personal.officialEmail': { $regex: safeSearch, $options: 'i' } },
        { employeeId: { $regex: safeSearch, $options: 'i' } },
        { 'employment.designation': { $regex: safeSearch, $options: 'i' } },
      ];
    }

    if (department) {
      query['employment.department'] = department;
    }

    if (status) {
      query.status = status;
    }

    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 10;
    const skip = (pageNum - 1) * limitNum;

    const allowedSortMap = {
      employeeId: 'employeeId',
      createdAt: 'createdAt',
      name: 'personal.firstName',
      joiningDate: 'employment.joiningDate',
    };
    const sortField = allowedSortMap[sortBy] || 'createdAt';
    const sortDir = String(sortOrder).toLowerCase() === 'asc' ? 1 : -1;

    const [total, rawEmployees, settings] = await Promise.all([
      Employee.countDocuments(query),
      Employee.find(query)
        .populate('employment.department', 'name code')
        .populate('employment.reportingManager', 'personal.firstName personal.lastName employeeId')
        .sort({ [sortField]: sortDir, _id: 1 })
        .skip(skip)
        .limit(limitNum),
      getVisibilitySettings(),
    ]);

    const availMap = settings.showAvailabilityStatus
      ? await getCoarseAvailabilityMap(rawEmployees.map((e) => e._id))
      : new Map();

    // Project every employee strictly according to viewer's central visibility rights
    const employees = await Promise.all(
      rawEmployees.map(async (emp) => {
        const projected = await projectRecord(req, emp._id, 'profile', emp, {
          settings,
          availabilityStatus: availMap.get(toIdStr(emp._id)) || null,
        });
        if (projected.visibilityScope !== 'public_card' && projected.visibilityScope !== 'org_chart_protected') {
          projected.completeness = calculateProfileCompleteness(emp);
        }
        return projected;
      })
    );

    return sendSuccess(
      res,
      {
        employees,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(total / limitNum),
        },
      },
      'Employees retrieved successfully'
    );
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/employees/me - Employee views their own profile
export const getMyProfile = async (req, res, next) => {
  try {
    if (!req.user.employee) {
      return sendError(res, 'No linked employee profile found for your account', 404);
    }

    const employee = await Employee.findById(req.user.employee)
      .populate('employment.department', 'name code')
      .populate('employment.reportingManager', 'personal.firstName personal.lastName employeeId');

    if (!employee || employee.isDeleted) {
      return sendError(res, 'Employee profile not found', 404);
    }

    // Pass isSelf = true so they can view masked data & own details
    const sanitized = sanitizeEmployee(employee, req.permissions, true);
    return sendSuccess(res, sanitized, 'Your profile retrieved successfully');
  } catch (error) {
    next(error);
  }
};

// PUT /api/v1/employees/me - Employee edits limited fields of their own profile
export const updateMyProfile = async (req, res, next) => {
  try {
    if (!req.user.employee) {
      return sendError(res, 'No linked employee profile found for your account', 404);
    }

    const allowedUpdates = {};
    const phone = req.body.phone !== undefined ? req.body.phone : req.body.personal?.phone;
    const personalEmail = req.body.personalEmail !== undefined ? req.body.personalEmail : req.body.personal?.personalEmail;
    const { currentAddress, permanentAddress, emergencyContacts } = req.body;

    if (phone !== undefined) {
      const cleanedPhone = String(phone).trim();
      if (!/^\d{10}$/.test(cleanedPhone)) {
        return sendError(res, 'Phone number must be exactly 10 digits.', 400);
      }
      allowedUpdates['personal.phone'] = cleanedPhone;
    }
    if (personalEmail !== undefined) allowedUpdates['personal.personalEmail'] = personalEmail;
    if (currentAddress !== undefined) {
      const pin = currentAddress?.pinCode ?? currentAddress?.pincode ?? currentAddress?.pin;
      if (pin !== undefined && pin !== '' && !/^\d{6}$/.test(String(pin).trim())) {
        return sendError(res, 'PIN code must be exactly 6 digits.', 400);
      }
      allowedUpdates['personal.currentAddress'] = currentAddress;
    }
    if (permanentAddress !== undefined) allowedUpdates['personal.permanentAddress'] = permanentAddress;
    if (emergencyContacts !== undefined) allowedUpdates.emergencyContacts = emergencyContacts;

    const employee = await Employee.findByIdAndUpdate(
      req.user.employee,
      { $set: allowedUpdates },
      { new: true, runValidators: true }
    )
      .populate('employment.department', 'name code')
      .populate('employment.reportingManager', 'personal.firstName personal.lastName employeeId');

    await invalidateHierarchyCache();

    await logAudit({
      req,
      action: 'UPDATE_OWN_PROFILE',
      entity: 'Employee',
      entityId: employee._id,
      changes: allowedUpdates,
    });

    const sanitized = sanitizeEmployee(employee, req.permissions, true);
    return sendSuccess(res, sanitized, 'Your profile was updated successfully');
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/employees/:id - Get single employee details
export const getEmployeeById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: 'Resource not found' });
    }

    const employee = await Employee.findOne({ _id: id, isDeleted: false })
      .populate('employment.department', 'name code')
      .populate('employment.reportingManager', 'personal.firstName personal.lastName employeeId');

    if (!employee) {
      return res.status(404).json({ success: false, message: 'Resource not found' });
    }

    const check = await canView(req, id, 'profile');
    if (!check.allowed) {
      return sendVisibilityDenied(res, check);
    }

    const isSelf = req.user.employee && toIdStr(req.user.employee) === toIdStr(employee._id);
    if (req.userRole === 'super_admin' && !isSelf) {
      await logAccess({
        viewer: req,
        subject: employee._id,
        subjectEmail: employee.personal?.officialEmail || '',
        resource: 'employee_profile',
        action: 'view',
        req,
      });
    }

    const projected = await projectRecord(req, id, 'profile', employee);
    return sendSuccess(res, projected, 'Employee retrieved successfully');
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/employees - Create employee & auto-generate user account
export const createEmployee = async (req, res, next) => {
  try {
    const data = req.body;

    // Check if email already exists
    const existing = await Employee.findOne({
      'personal.officialEmail': data.personal?.officialEmail?.toLowerCase(),
      isDeleted: false,
    });
    if (existing) {
      return sendError(res, 'An employee with this official email already exists', 409);
    }

    const employee = await Employee.create(data);

    // Auto-create a linked User account
    const employeeRole = await Role.findOne({ key: 'employee' });
    const tempPassword = 'ChangeMe@123';
    const passwordHash = await User.hashPassword(tempPassword);

    const user = await User.create({
      email: employee.personal.officialEmail.toLowerCase(),
      passwordHash,
      role: employeeRole?._id,
      employee: employee._id,
      mustChangePassword: true,
      isActive: true,
    });

    await invalidateHierarchyCache();

    await logAudit({
      req,
      action: 'CREATE_EMPLOYEE',
      entity: 'Employee',
      entityId: employee._id,
      changes: {
        employeeId: employee.employeeId,
        email: employee.personal.officialEmail,
        userId: user._id,
      },
    });

    return sendSuccess(
      res,
      {
        employee,
        userCredentials: {
          email: user.email,
          temporaryPassword: tempPassword,
        },
      },
      'Employee created successfully with temporary login credentials',
      201
    );
  } catch (error) {
    next(error);
  }
};

// PUT /api/v1/employees/:id - Update employee
export const updateEmployee = async (req, res, next) => {
  try {
    const { id } = req.params;
    const current = await Employee.findOne({ _id: id, isDeleted: false });
    if (!current) {
      return sendError(res, 'Employee not found', 404);
    }

    // Optimistic concurrency guard
    if (req.body.__v !== undefined && Number(req.body.__v) !== Number(current.__v ?? 0)) {
      return sendError(res, 'Conflict: this employee record was modified by another user. Please refresh and retry.', 409);
    }

    const updateData = { ...req.body };
    delete updateData.__v;
    updateData.$inc = { __v: 1 };

    // Record history if designation or department changes
    const historyEntries = [];
    if (
      updateData.employment?.designation &&
      updateData.employment.designation !== current.employment?.designation
    ) {
      historyEntries.push({
        date: new Date(),
        type: 'ROLE_CHANGE',
        from: current.employment?.designation || '',
        to: updateData.employment.designation,
        remarks: 'Designation updated',
      });
    }

    if (
      updateData.employment?.department &&
      String(updateData.employment.department) !== String(current.employment?.department)
    ) {
      historyEntries.push({
        date: new Date(),
        type: 'TRANSFER',
        from: String(current.employment?.department || ''),
        to: String(updateData.employment.department),
        remarks: 'Department transferred',
      });
    }

    if (historyEntries.length > 0) {
      updateData.$push = { history: { $each: historyEntries } };
    }

    const updated = await Employee.findByIdAndUpdate(id, updateData, {
      new: true,
      runValidators: true,
    })
      .populate('employment.department', 'name code')
      .populate('employment.reportingManager', 'personal.firstName personal.lastName employeeId');

    await invalidateHierarchyCache();

    await logAudit({
      req,
      action: 'UPDATE_EMPLOYEE',
      entity: 'Employee',
      entityId: id,
      changes: req.body,
    });

    return sendSuccess(res, updated, 'Employee updated successfully');
  } catch (error) {
    next(error);
  }
};

// DELETE /api/v1/employees/:id - Soft delete
export const deleteEmployee = async (req, res, next) => {
  try {
    const { id } = req.params;
    const employee = await Employee.findOne({ _id: id, isDeleted: false });
    if (!employee) {
      return sendError(res, 'Employee not found', 404);
    }

    employee.isDeleted = true;
    employee.status = 'inactive';
    await employee.save();

    // Deactivate linked User account
    await User.updateOne({ employee: id }, { isActive: false });
    await invalidateHierarchyCache();

    await logAudit({
      req,
      action: 'SOFT_DELETE_EMPLOYEE',
      entity: 'Employee',
      entityId: id,
    });

    return sendSuccess(res, null, 'Employee has been soft-deleted and access deactivated');
  } catch (error) {
    next(error);
  }
};

// PATCH /api/v1/employees/:id/status - Set employment status (probation / confirmed / notice)
export const updateEmployeeStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, confirmationDate, reason, remarks, isVerified = false } = req.body;

    const validStatuses = ['active', 'confirmed', 'probation', 'notice', 'resigned', 'terminated', 'inactive'];
    if (!status || !validStatuses.includes(status)) {
      return sendError(res, `Invalid status. Must be one of: ${validStatuses.join(', ')}`, 400);
    }

    const employee = await Employee.findOne({ _id: id, isDeleted: false });
    if (!employee) {
      return sendError(res, 'Employee not found', 404);
    }

    // Visibility & Super Admin protection guard
    const viewerRole = req.userRole || req.user?.role?.key || 'employee';
    const targetUserDoc = await User.findOne({ employee: id }).populate('role', 'key').lean();
    const targetRole = targetUserDoc?.role?.key;
    if (viewerRole !== 'super_admin' && (employee.isProtected || targetRole === 'super_admin')) {
      return sendError(res, 'Employee not found', 404);
    }
    const visCheck = await canView(req, id, 'profile');
    if (!visCheck.allowed) {
      return sendVisibilityDenied(res, visCheck);
    }

    // Block self-deactivation
    const targetStatus = status === 'confirmed' ? 'active' : status;
    if (
      String(employee._id) === String(req.user?.employee?._id || req.user?.employee) &&
      ['resigned', 'terminated', 'inactive'].includes(targetStatus)
    ) {
      return sendError(res, 'You cannot deactivate your own account.', 403);
    }

    // Warn if deactivating a reporting manager with active direct reports unless force/replacement provided
    if (['resigned', 'terminated', 'inactive'].includes(targetStatus) && !req.body.force && !req.body.replacementManagerId) {
      const directReportsCount = await Employee.countDocuments({
        'employment.reportingManager': id,
        isDeleted: false,
        status: { $in: ['active', 'probation', 'notice'] },
      });
      if (directReportsCount > 0) {
        return sendError(
          res,
          `This employee manages ${directReportsCount} active direct report(s). Please reassign them or confirm with force=true.`,
          409,
          { directReportsCount }
        );
      }
    }

    const oldStatus = employee.status;
    employee.status = targetStatus;

    if (!employee.employment) employee.employment = {};

    // Update verification flags
    employee.employment.isStatusVerified = Boolean(isVerified);

    if (targetStatus === 'active') {
      const confDate = confirmationDate ? new Date(confirmationDate) : new Date();
      employee.employment.confirmationDate = confDate;
      employee.employment.probationEndDate = confDate;
      employee.employment.employeeType = 'Full-Time';
      employee.employment.isConfirmationDateVerified = Boolean(isVerified);
    } else if (targetStatus === 'probation') {
      employee.employment.employeeType = 'Probation';
      employee.employment.confirmationDate = null;
      employee.employment.isConfirmationDateVerified = false;
    }

    const changeReason = reason || remarks || `Status transitioned from ${oldStatus} to ${targetStatus}`;

    employee.history.push({
      date: new Date(),
      type: 'STATUS_CHANGE',
      from: oldStatus,
      to: targetStatus,
      remarks: changeReason,
      isVerified: Boolean(isVerified),
    });

    await employee.save();

    // Trigger exit clearance checklist if transitioning to notice, resigned, or terminated
    if (['notice', 'resigned', 'terminated'].includes(targetStatus)) {
      try {
        await initiateExitClearance(id);
      } catch (clearanceErr) {
        console.warn('Exit clearance initiation error:', clearanceErr.message);
      }
    }

    // If resigned or terminated or inactive, deactivate user and revoke active sessions
    if (['resigned', 'terminated', 'inactive'].includes(targetStatus)) {
      await User.updateOne({ employee: id }, { isActive: false, status: 'inactive' });
      const targetUser = await User.findOne({ employee: id }).select('_id').lean();
      if (targetUser) {
        await Session.updateMany({ user: targetUser._id, isRevoked: { $ne: true } }, { isRevoked: true, revokedAt: new Date() });
      }
    } else {
      await User.updateOne({ employee: id }, { isActive: true, status: 'active' });
    }
    await invalidateHierarchyCache();

    await logAudit({
      req,
      action: 'SET_EMPLOYMENT_STATUS',
      entity: 'Employee',
      entityId: id,
      changes: {
        from: oldStatus,
        to: targetStatus,
        confirmationDate: employee.employment.confirmationDate,
        reason: changeReason,
      },
    });

    // Automatically recalculate 2026 leave balances after status change
    try {
      const activePy =
        (await LeavePolicyYear.findOne({ isCurrent: true })) ||
        (await LeavePolicyYear.findOne().sort({ startDate: -1 }));
      if (activePy) {
        await recalculatePolicyYearBalances(activePy._id, { _id: employee._id });
      }
    } catch (recalcErr) {
      console.warn('Post-status recalculation warning:', recalcErr.message);
    }

    return sendSuccess(res, employee, `Employee status changed to ${targetStatus}`);
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/employees/:id/photo - Upload profile picture
const isValidImageBuffer = (buf) => {
  if (!buf || buf.length < 12) return false;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  // WebP: RIFF....WEBP
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return true;
  return false;
};

export const uploadEmployeePhoto = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!req.file) {
      return sendError(res, 'No photo provided', 400);
    }

    // Reject 0-byte, >5MB, double extensions, or non-image content
    if (req.file.size === 0 || req.file.size > 5 * 1024 * 1024) {
      return sendError(res, 'Photo must be between 1 byte and 5 MB', 400);
    }
    const origName = String(req.file.originalname || '');
    if ((origName.match(/\./g) || []).length > 1 || !/\.(jpe?g|png|webp)$/i.test(origName)) {
      return sendError(res, 'Invalid file name or extension. Allowed: jpg, png, webp', 400);
    }
    if (req.file.buffer && !isValidImageBuffer(req.file.buffer)) {
      return sendError(res, 'Corrupt or invalid image content', 400);
    }

    const targetEmp = await Employee.findById(id);
    if (!targetEmp) {
      return sendError(res, 'Employee not found', 404);
    }

    const isSelf = req.user.employee && String(req.user.employee._id || req.user.employee) === String(id);
    const isSuperAdmin = req.userRole === 'super_admin';
    const isHr = req.userRole === 'hr';
    const targetUser = await User.findOne({ employee: id }).populate('role').lean();
    const targetRole = String(targetUser?.role?.slug || targetUser?.role?.name || '').toLowerCase();

    if (!isSelf && !isSuperAdmin) {
      if (!isHr || targetRole.includes('super_admin')) {
        return sendError(res, 'You do not have permission to change this photo', 403);
      }
    }

    const photoData = {
      url: req.file.path,
      publicId: req.file.filename,
    };

    targetEmp.personal.photo = photoData;
    await targetEmp.save();

    await logAudit({
      req,
      action: 'UPLOAD_PHOTO',
      entity: 'Employee',
      entityId: id,
      changes: photoData,
    });

    return sendSuccess(res, photoData, 'Photo uploaded successfully');
  } catch (error) {
    next(error);
  }
};

export const removeEmployeePhoto = async (req, res, next) => {
  try {
    const { id } = req.params;
    const targetEmp = await Employee.findById(id);
    if (!targetEmp) return sendError(res, 'Employee not found', 404);

    const isSelf = req.user.employee && String(req.user.employee._id || req.user.employee) === String(id);
    const isSuperAdmin = req.userRole === 'super_admin';
    const isHr = req.userRole === 'hr';
    const targetUser = await User.findOne({ employee: id }).populate('role').lean();
    const targetRole = String(targetUser?.role?.slug || targetUser?.role?.name || '').toLowerCase();

    if (!isSelf && !isSuperAdmin) {
      if (!isHr || targetRole.includes('super_admin')) {
        return sendError(res, 'You do not have permission to remove this photo', 403);
      }
    }

    targetEmp.personal.photo = { url: '', publicId: '' };
    await targetEmp.save();

    await logAudit({
      req,
      action: 'REMOVE_PHOTO',
      entity: 'Employee',
      entityId: id,
      changes: { removed: true },
    });

    return sendSuccess(res, { url: '', publicId: '' }, 'Photo removed successfully');
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/employees/:id/documents - Upload employee document
export const uploadEmployeeDocument = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!req.file) {
      return sendError(res, 'No document file provided', 400);
    }

    const { type, name } = req.body;

    const docEntry = {
      type: type || 'OTHER',
      name: name || req.file.originalname,
      url: req.file.path,
      publicId: req.file.filename,
      uploadedAt: new Date(),
    };

    const employee = await Employee.findByIdAndUpdate(
      id,
      { $push: { documents: docEntry } },
      { new: true }
    );

    if (!employee) {
      return sendError(res, 'Employee not found', 404);
    }

    await logAudit({
      req,
      action: 'UPLOAD_DOCUMENT',
      entity: 'Employee',
      entityId: id,
      changes: docEntry,
    });

    return sendSuccess(res, docEntry, 'Document uploaded successfully', 201);
  } catch (error) {
    next(error);
  }
};

// PATCH /api/v1/employees/:id/manager - Update reporting manager
export const updateReportingManager = async (req, res, next) => {
  try {
    const { id } = req.params;
    const managerId = req.body.managerId ?? req.body.reportingManager;

    const employee = await Employee.findOne({ _id: id, isDeleted: false });
    if (!employee) {
      return sendError(res, 'Employee not found', 404);
    }

    if (managerId) {
      if (String(managerId) === String(id)) {
        return sendError(res, 'An employee cannot be their own reporting manager', 400);
      }
      const manager = await Employee.findOne({ _id: managerId, isDeleted: false });
      if (!manager) {
        return sendError(res, 'Reporting manager not found', 404);
      }
      employee.employment.reportingManager = manager._id;
    } else {
      employee.employment.reportingManager = null;
    }

    await employee.save();
    await invalidateHierarchyCache();

    await logAudit({
      req,
      action: 'UPDATE_REPORTING_MANAGER',
      entity: 'Employee',
      entityId: id,
      changes: { reportingManager: managerId || null },
    });

    const populated = await Employee.findById(id)
      .populate('employment.department', 'name code')
      .populate('employment.reportingManager', 'personal.firstName personal.lastName employeeId');

    const sanitized = sanitizeEmployee(populated, req.permissions, false);
    return sendSuccess(res, sanitized, 'Reporting manager updated successfully');
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/employees/summary - Quick statistics for status chips
export const getEmployeeSummary = async (req, res, next) => {
  try {
    const baseFilter = await applySubjectFilter({ isDeleted: false }, '_id', req, 'dashboards');
    const [total, active, probation, notice, exited] = await Promise.all([
      Employee.countDocuments({ ...baseFilter }),
      Employee.countDocuments({ ...baseFilter, status: 'active' }),
      Employee.countDocuments({ ...baseFilter, status: 'probation' }),
      Employee.countDocuments({ ...baseFilter, status: 'notice' }),
      Employee.countDocuments({ ...baseFilter, status: { $in: ['resigned', 'terminated', 'inactive'] } }),
    ]);

    return sendSuccess(res, { total, active, probation, notice, exited }, 'Employee summary retrieved');
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/employees/:id/lifecycle/:action - Execute lifecycle action
export const triggerLifecycleAction = async (req, res, next) => {
  try {
    const { id, action } = req.params;
    const { payload = {}, reason = '', effectiveDate = null } = req.body;

    const result = await executeLifecycleAction({
      employeeId: id,
      action,
      payload,
      performedByUserId: req.user._id,
      reason,
      effectiveDate,
    });

    await logAudit({
      req,
      action: `LIFECYCLE_${action.toUpperCase()}`,
      entity: 'Employee',
      entityId: id,
      changes: { action, reason, isScheduled: result.isScheduled },
    });

    return sendSuccess(res, result, `Lifecycle action ${action} executed successfully`);
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/employees/:id/reveal - Reveal masked sensitive statutory/bank field
export const revealSensitiveField = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { field, reason } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: 'Resource not found' });
    }

    if (!reason || !reason.trim()) {
      return sendError(res, 'A justification reason is mandatory to reveal sensitive data', 400);
    }

    const check = await canView(req, id, 'sensitive_fields');
    if (!check.allowed) {
      return sendVisibilityDenied(res, check);
    }

    const employee = await Employee.findOne({ _id: id, isDeleted: false });
    if (!employee) return res.status(404).json({ success: false, message: 'Resource not found' });

    let revealedValue = '';
    if (field === 'aadhaar') revealedValue = employee.statutory?.aadhaar;
    else if (field === 'pan') revealedValue = employee.statutory?.pan;
    else if (field === 'uan') revealedValue = employee.statutory?.uan;
    else if (field === 'accountNumber') revealedValue = employee.bank?.accountNumber;
    else return sendError(res, 'Invalid sensitive field requested', 400);

    await logAudit({
      req,
      action: 'REVEAL_SENSITIVE_DATA',
      entity: 'Employee',
      entityId: id,
      changes: { field, reason },
    });

    await logAccess({
      viewer: req,
      subject: employee._id,
      subjectEmail: employee.personal?.officialEmail || '',
      resource: `sensitive_fields.${field}`,
      action: 'reveal',
      reason: reason.trim(),
      isSensitiveReveal: true,
      req,
    });

    return sendSuccess(res, { field, value: revealedValue }, 'Sensitive field revealed');
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/employees/orgchart - Get hierarchy tree
export const getOrgChart = async (req, res, next) => {
  try {
    const data = await getOrgChartTree(req);
    return sendSuccess(res, data, 'Organization chart hierarchy retrieved');
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/employees/data-quality - Audit missing data & duplicates
export const getDataQualityAudit = async (req, res, next) => {
  try {
    const audit = await auditEmployeeDataQuality();
    return sendSuccess(res, audit, 'Data quality audit completed');
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/employees/me/profile-change - Self-service profile change request
export const submitProfileChangeRequest = async (req, res, next) => {
  try {
    const rawUpdates = req.body.updates || (req.body.field ? { [req.body.field]: req.body.newValue } : {});
    const reason = req.body.reason || '';
    const empId = req.user.employee?._id || req.user.employee;
    if (!empId) return sendError(res, 'No linked employee profile found', 400);

    const requestedFields = Object.keys(rawUpdates);
    if (requestedFields.length === 0) {
      return sendError(res, 'At least one field update is required', 400);
    }

    const ApprovalModel = mongoose.model('ApprovalRequest');
    const existingPending = await ApprovalModel.find({
      type: 'profile_change',
      requestedBy: empId,
      status: 'pending',
    })
      .select('metadata')
      .lean();
    const pendingFields = new Set(existingPending.flatMap((p) => Object.keys(p.metadata?.updates || {})));
    const dupField = requestedFields.find((f) => pendingFields.has(f));
    if (dupField) {
      return sendError(res, `A profile change request for "${dupField}" is already pending HR approval.`, 409);
    }

    const approval = await ApprovalModel.create({
      type: 'profile_change',
      referenceModel: 'Employee',
      referenceId: empId,
      requestedBy: empId,
      title: `Profile Update Request: ${requestedFields.join(', ')}`,
      metadata: { updates: rawUpdates, reason },
      steps: [
        { order: 1, approverRole: 'hr', title: 'HR Administration Review', status: 'pending' },
      ],
      currentStep: 1,
      status: 'pending',
    });

    return sendSuccess(res, approval, 'Profile change request submitted for HR approval');
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/employees/bulk-action - Bulk change department, manager, or status
export const bulkEmployeeAction = async (req, res, next) => {
  try {
    const { action, ids = [], payload = {}, reason = '' } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return sendError(res, 'At least one employee must be selected', 400);
    }

    let updatedCount = 0;
    for (const empId of ids) {
      const emp = await Employee.findById(empId);
      if (!emp) continue;

      if (action === 'department' && payload.departmentId) {
        emp.employment.department = payload.departmentId;
        emp.history.push({ date: new Date(), type: 'BULK_DEPT_CHANGE', remarks: reason });
      } else if (action === 'manager' && payload.managerId) {
        emp.employment.reportingManager = payload.managerId;
        emp.history.push({ date: new Date(), type: 'BULK_MGR_CHANGE', remarks: reason });
      } else if (action === 'status' && payload.status) {
        emp.status = payload.status;
        emp.history.push({ date: new Date(), type: 'BULK_STATUS_CHANGE', to: payload.status, remarks: reason });
      }
      await emp.save();
      updatedCount++;
    }

    await logAudit({
      req,
      action: `BULK_EMPLOYEE_${(action || '').toUpperCase()}`,
      entity: 'Employee',
      changes: { action, count: updatedCount, reason },
    });

    return sendSuccess(res, { updatedCount }, `Bulk ${action} updated for ${updatedCount} employees`);
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/employees/export - Export employees to XLSX, CSV, or PDF
export const exportEmployees = async (req, res, next) => {
  try {
    const { format = 'xlsx', department, status, search, includeSensitive, reason } = req.query;
    const baseFilter = { isDeleted: false };
    if (department) baseFilter['employment.department'] = department;
    if (status) baseFilter.status = status;
    if (search) {
      const safeSearch = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      baseFilter.$or = [
        { 'personal.firstName': { $regex: safeSearch, $options: 'i' } },
        { 'personal.lastName': { $regex: safeSearch, $options: 'i' } },
        { 'personal.officialEmail': { $regex: safeSearch, $options: 'i' } },
        { employeeId: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    // Scope strictly via central visibility service (HR never exports Super Admin / isProtected)
    const scopedFilter = await applySubjectFilter(baseFilter, '_id', req, 'profile');
    const employees = await Employee.find(scopedFilter)
      .populate('employment.department', 'name')
      .sort({ employeeId: 1, _id: 1 })
      .lean();

    const canReveal =
      includeSensitive === 'true' &&
      Boolean(reason && String(reason).trim().length >= 3) &&
      (req.userRole === 'super_admin' || req.permissions?.includes('*') || req.permissions?.includes('employee.revealSensitive'));

    const sanitizeFormula = (val) => {
      const str = val == null ? '' : String(val);
      return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    };

    const watermark = `Exported by ${req.user?.email || 'user'} on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`;

    const headers = [
      'Employee ID',
      'Full Name',
      'Official Email',
      'Phone',
      'Department',
      'Designation',
      'Status',
      ...(canReveal ? ['PAN (Masked/Revealed)', 'Aadhaar (Masked/Revealed)'] : []),
    ];

    const rows = employees.map((e) => {
      const masked = sanitizeEmployee(e);
      return [
        sanitizeFormula(e.employeeId || ''),
        sanitizeFormula(`${e.personal?.firstName || ''} ${e.personal?.lastName || ''}`.trim()),
        sanitizeFormula(e.personal?.officialEmail || ''),
        sanitizeFormula(e.personal?.phone ? String(e.personal.phone) : ''),
        sanitizeFormula(e.employment?.department?.name || ''),
        sanitizeFormula(e.employment?.designation || ''),
        sanitizeFormula(e.status || ''),
        ...(canReveal
          ? [sanitizeFormula(masked?.statutory?.pan || ''), sanitizeFormula(masked?.statutory?.aadhaar || '')]
          : []),
      ];
    });

    await logAudit({
      req,
      action: 'EXPORT',
      entity: 'Employee',
      entityId: null,
      changes: {
        filters: { format, department: department || null, status: status || null, includeSensitive: canReveal },
        rowCount: rows.length,
        watermark,
      },
    });

    const fmt = String(format).toLowerCase();
    if (fmt === 'pdf') {
      const doc = new PDFDocument({ margin: 36, size: 'A4' });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => {
        const pdfBuf = Buffer.concat(chunks);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="illusory-employees-export.pdf"');
        res.status(200).send(pdfBuf);
      });
      doc.fontSize(14).text('Illusory Design Studios - Employee Directory Export', { align: 'left' });
      doc.fontSize(8).fillColor('#666666').text(watermark);
      doc.moveDown(0.5);
      rows.forEach((r, idx) => {
        doc.fontSize(9).fillColor('#111111').text(`${idx + 1}. ${r[0]} | ${r[1]} | ${r[2]} | ${r[4]} | ${r[6]}`);
      });
      doc.end();
      return;
    }

    if (fmt === 'csv') {
      const csvEscape = (v) => `"${String(v).replace(/"/g, '""')}"`;
      const csvText = [
        `# ${watermark}`,
        headers.map(csvEscape).join(','),
        ...rows.map((r) => r.map(csvEscape).join(',')),
      ].join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="illusory-employees-export.csv"');
      return res.status(200).send(csvText);
    }

    // Default: XLSX via ExcelJS
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Employees');
    sheet.addRow([watermark]);
    sheet.addRow(headers);
    rows.forEach((r) => {
      const row = sheet.addRow(r);
      row.eachCell((cell) => {
        cell.numFmt = '@'; // Force text format so phone/IDs never become scientific notation
      });
    });
    const buffer = await workbook.xlsx.writeBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="illusory-employees-export.xlsx"');
    return res.status(200).send(Buffer.from(buffer));
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/employees/:id/anonymize - Super Admin PII anonymization (keeps aggregate counts)
export const anonymizeEmployee = async (req, res, next) => {
  try {
    const { id } = req.params;
    const emp = await Employee.findById(id);
    if (!emp) return sendError(res, 'Employee not found', 404);

    emp.personal = {
      firstName: 'Anonymized',
      lastName: 'User',
      phone: '0000000000',
      officialEmail: `anonymized.${emp._id}@deleted.local`,
      personalEmail: '',
      dob: null,
    };
    emp.statutory = {};
    emp.bankDetails = {};
    emp.emergencyContacts = [];
    emp.status = 'inactive';
    emp.isDeleted = true;
    await emp.save();

    await User.updateOne({ employee: id }, { isActive: false, status: 'inactive' });
    await Session.updateMany({ user: emp.user }, { isRevoked: true, revokedAt: new Date() });

    await logAudit({
      req,
      action: 'ANONYMIZE_EMPLOYEE',
      entity: 'Employee',
      entityId: id,
      changes: { reason: req.body?.reason || 'Data retention / privacy request' },
    });

    return sendSuccess(res, { id: emp._id, anonymized: true }, 'Employee PII anonymized successfully');
  } catch (err) {
    next(err);
  }
};

