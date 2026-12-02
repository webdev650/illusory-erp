import mongoose from 'mongoose';
import { Employee } from '../models/Employee.js';
import { User } from '../models/User.js';
import { Role } from '../models/Role.js';
import { VisibilitySettings } from '../models/VisibilitySettings.js';
import { AccessLog } from '../models/AccessLog.js';
import { AuditLog } from '../models/AuditLog.js';
import { ViewAsSession } from '../models/ViewAsSession.js';
import { AttendanceLog } from '../models/AttendanceLog.js';
import { Attendance } from '../models/Attendance.js';
import ActiveTimer from '../models/ActiveTimer.js';
import TimeEntry from '../models/TimeEntry.js';
import Task from '../models/Task.js';
import Project from '../models/Project.js';
import SupportTicket from '../models/SupportTicket.js';
import KnowledgeArticle from '../models/KnowledgeArticle.js';
import CompanyPolicy from '../models/CompanyPolicy.js';
import CompanyFaq from '../models/CompanyFaq.js';
import LibraryDocument from '../models/LibraryDocument.js';
import Announcement from '../models/Announcement.js';
import Meeting from '../models/Meeting.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { logAudit } from '../middleware/audit.js';
import {
  getVisibilitySettings,
  invalidateSettingsCache,
  invalidateHierarchyCache,
  resolveViewer,
  buildPublicCard,
  getCoarseAvailabilityMap,
  logAccess,
  toIdStr,
} from '../services/visibility.service.js';
import { calculateDayStatus, toISTDateString, getCompanyPolicy } from '../services/dayStatus.service.js';
import { getClientIp } from '../services/session.service.js';

/**
 * GET /api/v1/visibility/me
 * Transparency endpoint for the "Who can see my data" page in My Profile.
 * Shows plain-English rules + sensitive-field reveal events (never routine manager views).
 */
export const getMyVisibilitySummary = async (req, res, next) => {
  try {
    const settings = await getVisibilitySettings();
    const myEmpId = req.user.employee?._id || req.user.employee;

    let managerName = 'Not assigned';
    let isProtected = req.userRole === 'super_admin';
    if (myEmpId) {
      const emp = await Employee.findById(myEmpId)
        .populate('employment.reportingManager', 'personal.firstName personal.lastName employment.designation')
        .select('isProtected employment.reportingManager')
        .lean();
      if (emp) {
        isProtected = Boolean(emp.isProtected) || req.userRole === 'super_admin';
        if (emp.employment?.reportingManager) {
          managerName = `${emp.employment.reportingManager.personal?.firstName || ''} ${
            emp.employment.reportingManager.personal?.lastName || ''
          }`.trim();
        }
      }
    }

    // Only sensitive reveal events are shown to employees (routine manager/admin views are omitted)
    const sensitiveReveals = myEmpId
      ? await AccessLog.find({
          subject: myEmpId,
          isSensitiveReveal: true,
        })
          .sort({ createdAt: -1 })
          .limit(50)
          .select('viewerEmail viewerRole resource action reason createdAt')
          .lean()
      : [];

    const audiences = isProtected
      ? [
          {
            role: 'Super Admin',
            scope: 'Full visibility',
            summary:
              'Company Super Admins can view work records, attendance, activity, tasks, and profile details. Sensitive statutory/bank fields require an audited reveal reason. View-As requires a recorded reason.',
          },
          {
            role: 'HR',
            scope: 'Public card only (Protected account)',
            summary:
              'Cannot view your attendance, breaks, leave, tasks, timesheets, documents, warnings, performance, activity, or audit entries.',
          },
          {
            role: 'Managers & Colleagues',
            scope: 'Public card only',
            summary:
              'See only your name and designation card in the organization directory/chart and shared project tasks directly assigned or mentioned to them.',
          },
        ]
      : [
          {
            role: 'Super Admin',
            scope: 'Full work visibility',
            summary:
              'Can view your attendance punches, breaks, tasks, projects, timesheets, live work activity, profile, requests, and history. Sensitive statutory/bank/salary fields require an audited reveal.',
          },
          {
            role: 'HR',
            scope: 'HR & compliance records',
            summary:
              'Can view your attendance, breaks, leave, requests, HR profile, letters, documents, warnings, and performance. Cannot view payroll approval or security settings; sensitive fields require a reveal reason.',
          },
          {
            role: `Your Reporting Manager (${managerName})`,
            scope: settings.managerSeesIndirect ? 'Reporting line (Direct & Indirect)' : 'Direct reporting line',
            summary:
              'Can view your attendance, breaks, leave, remote work, shared project tasks, timesheets, goals, 1:1s, and requests awaiting approval. Cannot view your salary, bank/Aadhaar/PAN, personal documents, or HR-issued warnings.',
          },
          {
            role: 'Other Colleagues',
            scope: 'Public card & shared projects',
            summary:
              'See only your public directory card (name, photo, designation, department, work email/phone, manager' +
              (settings.showAvailabilityStatus ? ', and coarse availability status' : '') +
              ') and project tasks on shared projects—never your attendance, leave reasons, or personal data.',
          },
        ];

    return sendSuccess(
      res,
      {
        noticeText: settings.employeeNoticeText,
        privacyNoticeAcceptedAt: req.user.privacyNoticeAcceptedAt || null,
        isProtected,
        managerName,
        audiences,
        sensitiveReveals,
        settingsSummary: {
          managerSeesIndirect: settings.managerSeesIndirect,
          showAvailabilityStatus: settings.showAvailabilityStatus,
        },
      },
      'Visibility transparency summary retrieved'
    );
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/v1/visibility/acknowledge-notice
 * Stores employee acceptance timestamp for the first-login data visibility notice in MongoDB.
 */
export const acknowledgeVisibilityNotice = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const acceptedAt = new Date();
    await User.findByIdAndUpdate(userId, { $set: { privacyNoticeAcceptedAt: acceptedAt } });
    return sendSuccess(res, { privacyNoticeAcceptedAt: acceptedAt }, 'Visibility notice acknowledged');
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/v1/visibility/settings
 */
export const fetchVisibilitySettings = async (req, res, next) => {
  try {
    const settings = await getVisibilitySettings(true);
    return sendSuccess(res, settings, 'Visibility settings retrieved');
  } catch (err) {
    next(err);
  }
};

/**
 * PUT /api/v1/visibility/settings
 * Super Admin only
 */
export const updateVisibilitySettings = async (req, res, next) => {
  try {
    const {
      managerSeesIndirect,
      showAvailabilityStatus,
      publicCardFields,
      minAggregateGroupSize,
      legalNoticeText,
      employeeNoticeText,
    } = req.body;

    let doc = await VisibilitySettings.findOne({ key: 'default' });
    if (!doc) doc = new VisibilitySettings({ key: 'default' });

    if (typeof managerSeesIndirect === 'boolean') doc.managerSeesIndirect = managerSeesIndirect;
    if (typeof showAvailabilityStatus === 'boolean') doc.showAvailabilityStatus = showAvailabilityStatus;
    if (publicCardFields && typeof publicCardFields === 'object') {
      doc.publicCardFields = { ...(doc.publicCardFields?.toObject?.() || doc.publicCardFields || {}), ...publicCardFields };
    }
    if (minAggregateGroupSize !== undefined) {
      doc.minAggregateGroupSize = Math.max(2, Number(minAggregateGroupSize) || 3);
    }
    if (typeof legalNoticeText === 'string' && legalNoticeText.trim()) doc.legalNoticeText = legalNoticeText.trim();
    if (typeof employeeNoticeText === 'string' && employeeNoticeText.trim()) doc.employeeNoticeText = employeeNoticeText.trim();
    doc.updatedBy = req.user._id;

    await doc.save();
    invalidateSettingsCache();

    await logAudit({
      req,
      action: 'UPDATE_VISIBILITY_SETTINGS',
      entity: 'VisibilitySettings',
      entityId: doc._id,
      changes: req.body,
    });

    return sendSuccess(res, doc, 'Visibility settings updated successfully');
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/v1/employees/:id/protection
 * Super Admin toggles isProtected flag on an employee subject.
 */
export const setEmployeeProtection = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { isProtected } = req.body;

    const emp = await Employee.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: { isProtected: Boolean(isProtected) } },
      { new: true }
    );
    if (!emp) return sendError(res, 'Employee not found', 404);

    await invalidateHierarchyCache();
    await logAudit({
      req,
      action: emp.isProtected ? 'ENABLE_SUBJECT_PROTECTION' : 'DISABLE_SUBJECT_PROTECTION',
      entity: 'Employee',
      entityId: emp._id,
      changes: { isProtected: emp.isProtected },
    });

    return sendSuccess(res, { id: emp._id, isProtected: emp.isProtected }, 'Protection setting updated');
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/v1/admin/live-activity
 * Super Admin "All Employees today" live monitoring board (read-only).
 */
export const getLiveActivityBoard = async (req, res, next) => {
  try {
    const dateStr = req.query.date || toISTDateString(new Date());
    const policy = await getCompanyPolicy();
    const startUTC = new Date(`${dateStr}T00:00:00.000Z`);
    const endUTC = new Date(`${dateStr}T23:59:59.999Z`);
    const dayStartIST = new Date(`${dateStr}T00:00:00.000+05:30`);
    const dayEndIST = new Date(`${dateStr}T23:59:59.999+05:30`);

    const [employees, todayLogs, activeTimers, todayEntries, activeTasks, users] = await Promise.all([
      Employee.find({ isDeleted: false, status: { $ne: 'inactive' } })
        .populate('employment.department', 'name code')
        .populate('employment.reportingManager', 'personal.firstName personal.lastName')
        .sort({ 'personal.firstName': 1 })
        .lean(),
      AttendanceLog.find({ date: dateStr, isDeleted: false }).sort({ time: 1 }).lean(),
      ActiveTimer.find({}).populate('project', 'name projectCode').populate('task', 'title taskCode').lean(),
      TimeEntry.find({ date: { $gte: dayStartIST, $lte: dayEndIST }, isDeleted: false }).lean(),
      Task.find({ status: 'in_progress', isDeleted: false }).select('assignees title taskCode').lean(),
      User.find({}).populate('role', 'key name').select('employee role email lastLoginAt').lean(),
    ]);

    const userByEmp = new Map();
    for (const u of users) {
      if (u.employee) userByEmp.set(toIdStr(u.employee), u);
    }

    const timerByEmp = new Map();
    for (const t of activeTimers) {
      timerByEmp.set(toIdStr(t.employee), t);
    }

    const logsByEmp = new Map();
    for (const l of todayLogs) {
      const eid = toIdStr(l.employee);
      if (!logsByEmp.has(eid)) logsByEmp.set(eid, []);
      logsByEmp.get(eid).push(l);
    }

    const minutesByEmp = new Map();
    for (const te of todayEntries) {
      const eid = toIdStr(te.employee);
      minutesByEmp.set(eid, (minutesByEmp.get(eid) || 0) + (te.durationMinutes || 0));
    }

    const inProgByEmp = new Map();
    for (const task of activeTasks) {
      for (const a of task.assignees || []) {
        const eid = toIdStr(a);
        inProgByEmp.set(eid, (inProgByEmp.get(eid) || 0) + 1);
      }
    }

    const [lateH, lateM] = (policy.lateAfterTime || '10:00').split(':').map(Number);
    const lateCutoffMins = lateH * 60 + lateM + (policy.graceMinutes || 0);

    const rows = await Promise.all(
      employees.map(async (emp) => {
        const eid = toIdStr(emp._id);
        const empLogs = logsByEmp.get(eid) || [];
        const dayStatus = await calculateDayStatus(emp._id, dateStr, { policy }).catch(() => null);
        const firstIn = empLogs.find((l) => l.type === 'in') || null;
        const outLogs = empLogs.filter((l) => l.type === 'out');
        const lastOut = outLogs.length > 0 ? outLogs[outLogs.length - 1] : null;
        const lastPunch = empLogs.length > 0 ? empLogs[empLogs.length - 1] : null;

        // Build break intervals from AttendanceLog
        const breaks = [];
        let openBreakStart = null;
        for (const l of empLogs) {
          if (l.type === 'break_in' && !openBreakStart) {
            openBreakStart = l.time;
          } else if (l.type === 'break_out' && openBreakStart) {
            breaks.push({ start: openBreakStart, end: l.time });
            openBreakStart = null;
          }
        }
        if (openBreakStart) {
          breaks.push({ start: openBreakStart, end: lastOut ? lastOut.time : null });
        }

        const isOnBreak = Boolean(openBreakStart && !lastOut);
        const currentStatus = lastOut
          ? 'Clocked Out'
          : isOnBreak
          ? 'On Break'
          : firstIn
          ? 'Clocked In'
          : dayStatus?.status === 'LEAVE'
          ? 'On Leave'
          : dayStatus?.status === 'REMOTE_WORK'
          ? 'Remote'
          : 'Not Clocked In';

        const activeTimer = timerByEmp.get(eid) || null;
        const linkedUser = userByEmp.get(eid);

        return {
          employeeId: emp._id,
          userId: linkedUser?._id || null,
          employeeCode: emp.employeeId,
          name: `${emp.personal?.firstName || ''} ${emp.personal?.lastName || ''}`.trim(),
          email: emp.personal?.officialEmail,
          photo: emp.personal?.photo?.url || '',
          designation: emp.employment?.designation || '',
          department: emp.employment?.department?.name || 'General',
          roleKey: linkedUser?.role?.key || 'employee',
          isProtected: Boolean(emp.isProtected) || linkedUser?.role?.key === 'super_admin',
          firstPunch: firstIn?.time || null,
          lastPunch: lastPunch?.time || null,
          lastPunchType: lastPunch?.type || null,
          breaks,
          workedMinutes: dayStatus?.workedMinutes || 0,
          workedFormatted: `${String(Math.floor((dayStatus?.workedMinutes || 0) / 60)).padStart(2, '0')}h ${String(
            (dayStatus?.workedMinutes || 0) % 60
          ).padStart(2, '0')}m`,
          status: currentStatus,
          dayStatusCode: dayStatus?.status || 'NOT_PA',
          isLate: Boolean((firstIn?.lateMinutes || dayStatus?.lateMinutes || 0) > 0),
          lateMinutes: firstIn?.lateMinutes || dayStatus?.lateMinutes || 0,
          lateReason: firstIn?.lateReasonLabel || '',
          isEarlyExit: Boolean(dayStatus?.isEarlyExit || dayStatus?.status === 'EARLY_EXIT'),
          runningTimer: activeTimer
            ? {
                startedAt: activeTimer.startedAt,
                project: activeTimer.project?.name || '',
                task: activeTimer.task?.title || '',
                description: activeTimer.description || '',
              }
            : null,
          trackerMinutesToday: minutesByEmp.get(eid) || 0,
          inProgressTaskCount: inProgByEmp.get(eid) || 0,
        };
      })
    );

    await logAccess({
      viewer: req,
      subject: null,
      resource: 'live_activity_board',
      action: 'view',
      req,
    });

    return sendSuccess(
      res,
      {
        date: dateStr,
        serverTime: new Date(),
        lateCutoffMinutes: lateCutoffMins,
        employees: rows,
      },
      'Live employee activity board retrieved'
    );
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/v1/admin/employees/:id/activity?from=&to=
 * Detailed Super Admin Live Activity tab for a single employee (punches, breaks, tasks, timer, projects, history).
 */
export const getEmployeeLiveActivity = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid employee ID', 400);
    }

    const emp = await Employee.findOne({ _id: id, isDeleted: false })
      .populate('employment.department', 'name code')
      .populate('employment.shift')
      .lean();
    if (!emp) return sendError(res, 'Employee not found', 404);

    const todayStr = toISTDateString(new Date());
    const fromStr = req.query.from || todayStr;
    const toStr = req.query.to || todayStr;

    const fromTimeStart = new Date(`${fromStr}T00:00:00.000+05:30`);
    const toTimeEnd = new Date(`${toStr}T23:59:59.999+05:30`);

    const [todayLogs, rangeLogs, activeTimer, timeEntries, projects, inProgressTasks, dayStatusToday, linkedUser] =
      await Promise.all([
        AttendanceLog.find({ employee: id, date: todayStr, isDeleted: false }).sort({ time: 1 }).lean(),
        AttendanceLog.find({
          employee: id,
          date: { $gte: fromStr, $lte: toStr },
          isDeleted: false,
        })
          .sort({ time: -1 })
          .limit(200)
          .lean(),
        ActiveTimer.findOne({ employee: id }).populate('project', 'name projectCode').populate('task', 'title taskCode').lean(),
        TimeEntry.find({
          employee: id,
          date: { $gte: fromTimeStart, $lte: toTimeEnd },
          isDeleted: false,
        })
          .populate('project', 'name projectCode')
          .populate('task', 'title taskCode')
          .sort({ date: -1 })
          .lean(),
        Project.find({
          isDeleted: false,
          $or: [{ projectManager: id }, { 'members.employee': id }],
        })
          .select('name projectCode status priority dueDate')
          .lean(),
        Task.find({
          assignees: id,
          status: { $in: ['in_progress', 'todo', 'in_review', 'blocked'] },
          isDeleted: false,
        })
          .populate('project', 'name projectCode')
          .sort({ updatedAt: -1 })
          .limit(30)
          .lean(),
        calculateDayStatus(id, todayStr).catch(() => null),
        User.findOne({ employee: id }).populate('role', 'key name').select('_id email role').lean(),
      ]);

    const firstIn = todayLogs.find((l) => l.type === 'in') || null;
    const outLogs = todayLogs.filter((l) => l.type === 'out');
    const lastOut = outLogs.length > 0 ? outLogs[outLogs.length - 1] : null;
    const breaks = [];
    let openStart = null;
    for (const l of todayLogs) {
      if (l.type === 'break_in' && !openStart) openStart = l.time;
      else if (l.type === 'break_out' && openStart) {
        breaks.push({ start: openStart, end: l.time });
        openStart = null;
      }
    }
    if (openStart) breaks.push({ start: openStart, end: lastOut ? lastOut.time : null });

    const todayStart = new Date(`${todayStr}T00:00:00.000+05:30`);
    const todayEnd = new Date(`${todayStr}T23:59:59.999+05:30`);
    const todayLoggedMinutes = timeEntries
      .filter((t) => new Date(t.date) >= todayStart && new Date(t.date) <= todayEnd)
      .reduce((sum, t) => sum + (t.durationMinutes || 0), 0);

    // Log Super Admin live activity view to AccessLog
    await logAccess({
      viewer: req,
      subject: emp._id,
      subjectEmail: emp.personal?.officialEmail || '',
      resource: 'employee_live_activity',
      action: 'view',
      req,
    });

    return sendSuccess(
      res,
      {
        employee: {
          _id: emp._id,
          userId: linkedUser?._id || null,
          employeeId: emp.employeeId,
          name: `${emp.personal?.firstName || ''} ${emp.personal?.lastName || ''}`.trim(),
          email: emp.personal?.officialEmail,
          designation: emp.employment?.designation,
          department: emp.employment?.department?.name || 'General',
          roleKey: linkedUser?.role?.key || 'employee',
          isProtected: Boolean(emp.isProtected) || linkedUser?.role?.key === 'super_admin',
        },
        today: {
          date: todayStr,
          clockIn: firstIn?.time || null,
          clockOut: lastOut?.time || null,
          breaks,
          isOnBreak: Boolean(openStart && !lastOut),
          status: lastOut ? 'Clocked Out' : openStart ? 'On Break' : firstIn ? 'Clocked In' : 'Not Clocked In',
          workedMinutes: dayStatusToday?.workedMinutes || 0,
          lateMinutes: firstIn?.lateMinutes || dayStatusToday?.lateMinutes || 0,
          lateReason: firstIn?.lateReasonLabel || '',
          lateNote: firstIn?.lateNote || '',
          dayStatus: dayStatusToday,
          punches: todayLogs,
          runningTimer: activeTimer,
          todayLoggedMinutes,
        },
        tasksInProgress: inProgressTasks,
        projects,
        history: {
          from: fromStr,
          to: toStr,
          punches: rangeLogs,
          timeEntries,
        },
        serverTime: new Date(),
      },
      'Employee live activity retrieved'
    );
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/v1/admin/view-as/start
 * Starts a read-only "View as <user>" session for Super Admin.
 */
export const startViewAs = async (req, res, next) => {
  try {
    const { targetUserId, targetEmployeeId, reason = '' } = req.body;

    let targetUser = null;
    if (targetUserId) {
      targetUser = await User.findById(targetUserId).populate('role').populate('employee');
    } else if (targetEmployeeId) {
      targetUser = await User.findOne({ employee: targetEmployeeId }).populate('role').populate('employee');
    }

    if (!targetUser) {
      return sendError(res, 'Target user account not found', 404);
    }

    // Rule: Super Admin cannot "view as" another Super Admin without a reason
    const isTargetSuperAdmin = targetUser.role?.key === 'super_admin';
    const isDifferentAdmin = String(targetUser._id) !== String(req.realUser._id);
    if (isTargetSuperAdmin && isDifferentAdmin && (!reason || reason.trim().length < 3)) {
      return sendError(
        res,
        'A reason is required before viewing as another Super Admin.',
        400,
        'REASON_REQUIRED_FOR_SUPER_ADMIN'
      );
    }

    // Deactivate any previous open view-as sessions by this admin
    await ViewAsSession.updateMany(
      { adminUser: req.realUser._id, isActive: true },
      { $set: { isActive: false, endedAt: new Date() } }
    );

    const session = await ViewAsSession.create({
      adminUser: req.realUser._id,
      targetUser: targetUser._id,
      targetEmployee: targetUser.employee?._id || targetUser.employee || null,
      reason: reason.trim(),
      isActive: true,
      startedAt: new Date(),
      expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
      ip: getClientIp(req),
    });

    await logAccess({
      viewer: req.realUser,
      subject: targetUser.employee?._id || targetUser.employee || null,
      subjectEmail: targetUser.email,
      resource: 'view_as_session',
      action: 'start',
      reason: reason.trim(),
      viewAsSession: session._id,
      req,
    });

    const displayName = targetUser.employee?.personal
      ? `${targetUser.employee.personal.firstName || ''} ${targetUser.employee.personal.lastName || ''}`.trim()
      : targetUser.email;

    return sendSuccess(
      res,
      {
        sessionId: session._id,
        targetUser: {
          id: targetUser._id,
          email: targetUser.email,
          name: displayName,
          roleKey: targetUser.role?.key || 'employee',
          employeeId: targetUser.employee?._id || null,
        },
        expiresAt: session.expiresAt,
      },
      `Viewing as ${displayName} - read only`
    );
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/v1/admin/view-as/stop
 */
export const stopViewAs = async (req, res, next) => {
  try {
    const sessionId = req.body?.sessionId || req.headers['x-view-as-session'] || req.viewAsSessionId;
    if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
      const session = await ViewAsSession.findOneAndUpdate(
        { _id: sessionId, adminUser: req.realUser._id, isActive: true },
        { $set: { isActive: false, endedAt: new Date() } },
        { new: true }
      );
      if (session) {
        await logAccess({
          viewer: req.realUser,
          subject: session.targetEmployee || null,
          resource: 'view_as_session',
          action: 'stop',
          viewAsSession: session._id,
          req,
        });
      }
    } else {
      await ViewAsSession.updateMany(
        { adminUser: req.realUser._id, isActive: true },
        { $set: { isActive: false, endedAt: new Date() } }
      );
    }

    return sendSuccess(res, null, 'Exited View-As session');
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/v1/admin/access-logs
 * Searchable AccessLog for Super Admin ONLY.
 */
export const getAccessLogs = async (req, res, next) => {
  try {
    const { search, viewer, subject, resource, from, to, page = 1, limit = 50 } = req.query;
    const query = {};

    if (viewer && mongoose.Types.ObjectId.isValid(viewer)) query.viewer = viewer;
    if (subject && mongoose.Types.ObjectId.isValid(subject)) query.subject = subject;
    if (resource) query.resource = resource;

    if (from || to) {
      query.createdAt = {};
      if (from) query.createdAt.$gte = new Date(`${from}T00:00:00.000+05:30`);
      if (to) query.createdAt.$lte = new Date(`${to}T23:59:59.999+05:30`);
    }

    if (search && search.trim()) {
      const regex = { $regex: search.trim(), $options: 'i' };
      query.$or = [
        { viewerEmail: regex },
        { subjectEmail: regex },
        { resource: regex },
        { action: regex },
        { reason: regex },
      ];
    }

    const pageNum = parseInt(page, 10) || 1;
    const limitNum = Math.min(100, parseInt(limit, 10) || 50);
    const skip = (pageNum - 1) * limitNum;

    const [total, logs] = await Promise.all([
      AccessLog.countDocuments(query),
      AccessLog.find(query)
        .populate('viewer', 'email')
        .populate('subject', 'employeeId personal.firstName personal.lastName personal.officialEmail')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
    ]);

    return sendSuccess(
      res,
      {
        logs,
        pagination: { total, page: pageNum, limit: limitNum, totalPages: Math.ceil(total / limitNum) },
      },
      'Access logs retrieved'
    );
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/v1/visibility/audit-logs
 * Role-scoped audit log viewer: Super Admin sees all; HR sees only non-Super-Admin audit entries.
 */
export const getScopedAuditLogs = async (req, res, next) => {
  try {
    const viewer = await resolveViewer(req);
    if (!viewer.isSuperAdmin && !viewer.isHR) {
      return sendError(res, 'Access denied to audit logs', 403);
    }

    const query = {};
    if (!viewer.isSuperAdmin) {
      // Exclude any Super Admin / protected user audit logs from HR
      const saRoles = await Role.find({ key: 'super_admin' }).select('_id').lean();
      const saUsers = await User.find({ role: { $in: saRoles.map((r) => r._id) } }).select('_id').lean();
      const protectedEmps = await Employee.find({ isProtected: true }).select('_id').lean();
      const protectedEmpUsers = await User.find({ employee: { $in: protectedEmps.map((e) => e._id) } })
        .select('_id')
        .lean();

      const excludedUserIds = [
        ...saUsers.map((u) => u._id),
        ...protectedEmpUsers.map((u) => u._id),
      ];
      if (excludedUserIds.length > 0) {
        query.user = { $nin: excludedUserIds };
      }
      const excludedEntityIds = [
        ...excludedUserIds,
        ...protectedEmps.map((e) => e._id),
      ];
      query.entityId = { $nin: excludedEntityIds };
    }

    const logs = await AuditLog.find(query).sort({ createdAt: -1 }).limit(100).lean();
    return sendSuccess(res, { logs }, 'Audit logs retrieved');
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/v1/search?q=...
 * Central Global Search & Command Palette autocomplete respecting visibility rules.
 */
export const globalSearch = async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) {
      return sendSuccess(res, { employees: [], projects: [], tasks: [] }, 'Empty search query');
    }

    const viewer = await resolveViewer(req);
    const settings = await getVisibilitySettings();
    const regex = { $regex: q, $options: 'i' };

    // 1. Search Employees -> public cards only unless viewer has full rights, never leak protected full details
    const rawEmployees = await Employee.find({
      isDeleted: false,
      $or: [
        { 'personal.firstName': regex },
        { 'personal.lastName': regex },
        { 'personal.officialEmail': regex },
        { employeeId: regex },
        { 'employment.designation': regex },
      ],
    })
      .populate('employment.department', 'name code')
      .limit(15)
      .lean();

    const availMap = settings.showAvailabilityStatus
      ? await getCoarseAvailabilityMap(rawEmployees.map((e) => e._id))
      : new Map();

    const employees = [];
    for (const emp of rawEmployees) {
      // Check if protected: non-super-admins get public card ONLY without protected audit/extra fields
      const isUserSA = await User.exists({ employee: emp._id }).then(async (uid) => {
        if (!uid) return false;
        const u = await User.findById(uid._id).populate('role', 'key').lean();
        return u?.role?.key === 'super_admin';
      });
      const isProtected = Boolean(emp.isProtected) || isUserSA;

      // Never match on hidden email if user is protected and viewer is not super_admin
      if (isProtected && !viewer.isSuperAdmin) {
        const nameAndDesig = `${emp.personal?.firstName || ''} ${emp.personal?.lastName || ''} ${emp.employment?.designation || ''}`.toLowerCase();
        if (!nameAndDesig.includes(q.toLowerCase())) continue;
      }

      const card = await buildPublicCard(
        emp,
        settings,
        isProtected && !viewer.isSuperAdmin ? null : availMap.get(toIdStr(emp._id)),
        isProtected && !viewer.isSuperAdmin
      );
      employees.push(card);
    }

    // 2. Search Projects (scoped to shared membership if not Super Admin)
    const projectQuery = {
      isDeleted: false,
      $or: [{ name: regex }, { projectCode: regex }],
    };
    if (!viewer.isSuperAdmin && viewer.employeeId) {
      projectQuery.$and = [
        { $or: projectQuery.$or },
        { $or: [{ projectManager: viewer.employeeId }, { 'members.employee': viewer.employeeId }] },
      ];
      delete projectQuery.$or;
    } else if (!viewer.isSuperAdmin && !viewer.employeeId) {
      projectQuery._id = new mongoose.Types.ObjectId();
    }

    const projects = await Project.find(projectQuery)
      .select('projectCode name status priority')
      .limit(15)
      .lean();

    // 3. Search Tasks (scoped: Super Admin tasks only if viewer is Super Admin OR directly assigned)
    const taskQuery = {
      isDeleted: false,
      $or: [{ title: regex }, { taskCode: regex }],
    };
    if (!viewer.isSuperAdmin) {
      const visibleProjects = await Project.find(
        viewer.employeeId
          ? { isDeleted: false, $or: [{ projectManager: viewer.employeeId }, { 'members.employee': viewer.employeeId }] }
          : { _id: new mongoose.Types.ObjectId() }
      )
        .select('_id')
        .lean();
      const projIds = visibleProjects.map((p) => p._id);

      taskQuery.$and = [
        { $or: taskQuery.$or },
        {
          $or: [
            { assignees: viewer.employeeId },
            { reporter: viewer.employeeId },
            { project: { $in: projIds } },
          ],
        },
      ];
      delete taskQuery.$or;
    }

    const tasks = await Task.find(taskQuery)
      .populate('project', 'projectCode name')
      .select('taskCode title status priority project')
      .limit(20)
      .lean();

    // 4. Scoped Support Tickets (employees see ONLY own tickets; agents see allowed queue excl. Super Admin tickets)
    const ticketQuery = {
      mergedInto: null,
      $or: [{ ticketNo: regex }, { subject: regex }, { category: regex }],
    };
    if (!viewer.isSuperAdmin) {
      ticketQuery.isSuperAdminTicket = false;
      const isAgentHr = viewer.roleKey === 'hr';
      const isItAgent = viewer.roleKey === 'it_admin' || viewer.permissions?.includes('ticket.viewAll');
      if (isAgentHr) {
        // HR sees HR & general non-Super-Admin tickets
      } else if (isItAgent) {
        ticketQuery.$and = [
          { $or: ticketQuery.$or },
          {
            $or: [
              { requester: viewer.employeeId },
              { isConfidential: false, team: 'it_admin' },
              { isConfidential: false, assignee: viewer.employeeId },
            ],
          },
        ];
        delete ticketQuery.$or;
      } else {
        ticketQuery.requester = viewer.employeeId || new mongoose.Types.ObjectId();
      }
    }

    const tickets = await SupportTicket.find(ticketQuery)
      .select('ticketNo subject category status priority')
      .limit(10)
      .lean();

    // 5. Knowledge Articles & FAQs & Policies
    const [articles, faqs, policies] = await Promise.all([
      KnowledgeArticle.find({ isPublished: true, $or: [{ title: regex }, { summary: regex }] })
        .select('title category summary')
        .limit(8)
        .lean(),
      CompanyFaq.find({ isPublished: true, $or: [{ question: regex }, { answer: regex }] })
        .select('question category')
        .limit(8)
        .lean(),
      CompanyPolicy.find({ isPublished: true, $or: [{ title: regex }, { summary: regex }] })
        .select('title code category version')
        .limit(8)
        .lean(),
    ]);

    // 6. Scoped Documents (only docs permitted for viewer role & department)
    const empRecord = viewer.employeeId ? await Employee.findById(viewer.employeeId).select('employment.department').lean() : null;
    const empDeptStr = empRecord?.employment?.department ? String(empRecord.employment.department) : null;
    const rawDocs = await LibraryDocument.find({ isArchived: false, $or: [{ title: regex }, { description: regex }] })
      .select('title category allowedRoles allowedDepartments currentVersion')
      .limit(15)
      .lean();
    const documents = rawDocs
      .filter((d) => {
        if (viewer.isSuperAdmin) return true;
        const rOk = !d.allowedRoles?.length || d.allowedRoles.includes(viewer.roleKey);
        const dOk = !d.allowedDepartments?.length || (empDeptStr && d.allowedDepartments.map(String).includes(empDeptStr));
        return rOk && dOk;
      })
      .map(({ _id, title, category, currentVersion }) => ({ _id, title, category, currentVersion }));

    // 7. Scoped Announcements (audience filtered)
    const now = new Date();
    const annFilter = {
      $and: [
        { $or: [{ publishAt: null }, { publishAt: { $lte: now } }] },
        { $or: [{ expiresAt: null }, { expiresAt: { $gte: now } }] },
        { title: regex },
      ],
    };
    if (!viewer.isSuperAdmin && viewer.roleKey !== 'hr') {
      const roleId = req.user?.role?._id || req.user?.role || null;
      annFilter.$and.push({
        $or: [
          { audience: 'all' },
          ...(empDeptStr ? [{ audience: 'department', department: empDeptStr }] : []),
          ...(roleId ? [{ audience: 'role', role: roleId }] : []),
          ...(viewer.employeeId ? [{ audience: 'selected', selectedEmployees: viewer.employeeId }] : []),
        ],
      });
    }
    const announcements = await Announcement.find(annFilter).select('title audience pinned').limit(8).lean();

    // 8. Scoped Meetings (participants only unless Super Admin)
    const meetingQuery = { title: regex };
    if (!viewer.isSuperAdmin) {
      meetingQuery.$or = viewer.employeeId
        ? [{ organiser: viewer.employeeId }, { 'attendees.employee': viewer.employeeId }]
        : [{ _id: new mongoose.Types.ObjectId() }];
    }
    const meetings = await Meeting.find(meetingQuery).select('title startAt endAt status locationType').limit(10).lean();

    return sendSuccess(
      res,
      { employees, projects, tasks, tickets, articles, faqs, policies, documents, announcements, meetings },
      'Search results retrieved'
    );
  } catch (err) {
    next(err);
  }
};
