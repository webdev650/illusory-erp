import mongoose from 'mongoose';
import { Employee } from '../models/Employee.js';
import { User } from '../models/User.js';
import { Role } from '../models/Role.js';
import { VisibilitySettings } from '../models/VisibilitySettings.js';
import { ManagerHierarchy } from '../models/ManagerHierarchy.js';
import { AccessLog } from '../models/AccessLog.js';
import { AttendanceLog } from '../models/AttendanceLog.js';
import { LeaveRequest } from '../models/LeaveRequest.js';
import { RemoteWorkRequest } from '../models/RemoteWorkRequest.js';
import { toISTDateString } from './dayStatus.service.js';
import { sanitizeEmployee } from '../utils/masking.js';
import { getClientIp } from './session.service.js';

let cachedSettings = null;
let settingsCachedAt = 0;
const SETTINGS_TTL_MS = 30 * 1000;

export const toIdStr = (val) => {
  if (!val) return null;
  if (typeof val === 'string') return val;
  if (val._id) return val._id.toString();
  if (typeof val.toString === 'function') return val.toString();
  return null;
};

/**
 * Retrieve or seed VisibilitySettings in MongoDB
 */
export const getVisibilitySettings = async (forceRefresh = false) => {
  if (!forceRefresh && cachedSettings && Date.now() - settingsCachedAt < SETTINGS_TTL_MS) {
    return cachedSettings;
  }
  let doc = await VisibilitySettings.findOne({ key: 'default' }).lean();
  if (!doc) {
    const created = await VisibilitySettings.create({ key: 'default' });
    doc = created.toObject();
  }
  cachedSettings = doc;
  settingsCachedAt = Date.now();
  return doc;
};

export const invalidateSettingsCache = () => {
  cachedSettings = null;
  settingsCachedAt = 0;
};

/**
 * Compute and persist ManagerHierarchy cache for all active non-deleted employees.
 * Prevents cycles using visited Set during BFS.
 */
export const rebuildHierarchyCache = async () => {
  const [employees, users] = await Promise.all([
    Employee.find({ isDeleted: false })
      .select('_id status isProtected employment.reportingManager')
      .lean(),
    User.find({})
      .populate('role', 'key')
      .select('employee role isActive')
      .lean(),
  ]);

  const userByEmp = new Map();
  for (const u of users) {
    const eid = toIdStr(u.employee);
    if (eid) {
      userByEmp.set(eid, {
        roleKey: u.role?.key || 'employee',
        isActive: u.isActive,
      });
    }
  }

  // Build adjacency map managerId -> [directReportId]
  const directMap = new Map();
  const managerOf = new Map();
  const metaMap = new Map();

  for (const emp of employees) {
    const eid = toIdStr(emp._id);
    const uInfo = userByEmp.get(eid) || { roleKey: 'employee', isActive: true };
    const isSuperAdmin = uInfo.roleKey === 'super_admin';
    const isProtectedSubject = Boolean(emp.isProtected) || isSuperAdmin;
    metaMap.set(eid, {
      reportingManager: toIdStr(emp.employment?.reportingManager),
      roleKey: uInfo.roleKey,
      isProtectedSubject,
    });
    if (!directMap.has(eid)) directMap.set(eid, []);
  }

  for (const emp of employees) {
    const eid = toIdStr(emp._id);
    const mgrId = toIdStr(emp.employment?.reportingManager);
    if (mgrId && mgrId !== eid && metaMap.has(mgrId)) {
      managerOf.set(eid, mgrId);
      directMap.get(mgrId).push(eid);
    } else {
      managerOf.set(eid, null);
    }
  }

  const bulkOps = [];
  const now = new Date();

  for (const emp of employees) {
    const eid = toIdStr(emp._id);
    const directs = directMap.get(eid) || [];
    const allReports = [];
    const indirects = [];
    const visited = new Set([eid]);
    const queue = [...directs.map((d) => ({ id: d, depth: 1 }))];

    while (queue.length > 0) {
      const { id, depth } = queue.shift();
      if (visited.has(id)) continue;
      visited.add(id);
      allReports.push(id);
      if (depth > 1) indirects.push(id);
      const children = directMap.get(id) || [];
      for (const childId of children) {
        if (!visited.has(childId)) {
          queue.push({ id: childId, depth: depth + 1 });
        }
      }
    }

    // Ancestor chain (cycle safe)
    const ancestors = [];
    const seenAnc = new Set([eid]);
    let curMgr = managerOf.get(eid);
    while (curMgr && !seenAnc.has(curMgr)) {
      seenAnc.add(curMgr);
      ancestors.push(curMgr);
      curMgr = managerOf.get(curMgr);
    }

    const meta = metaMap.get(eid);
    bulkOps.push({
      updateOne: {
        filter: { employee: emp._id },
        update: {
          $set: {
            employee: emp._id,
            reportingManager: meta.reportingManager ? new mongoose.Types.ObjectId(meta.reportingManager) : null,
            roleKey: meta.roleKey,
            isProtectedSubject: meta.isProtectedSubject,
            directReports: directs.map((id) => new mongoose.Types.ObjectId(id)),
            indirectReports: indirects.map((id) => new mongoose.Types.ObjectId(id)),
            allReports: allReports.map((id) => new mongoose.Types.ObjectId(id)),
            ancestors: ancestors.map((id) => new mongoose.Types.ObjectId(id)),
            computedAt: now,
          },
        },
        upsert: true,
      },
    });
  }

  // Remove orphaned cache rows
  const activeIds = employees.map((e) => e._id);
  await ManagerHierarchy.deleteMany({ employee: { $nin: activeIds } });
  if (bulkOps.length > 0) {
    await ManagerHierarchy.bulkWrite(bulkOps);
  }
};

export const invalidateHierarchyCache = async () => {
  await rebuildHierarchyCache();
};

const ensureHierarchyEntry = async (employeeId) => {
  const eid = toIdStr(employeeId);
  if (!eid) return null;
  let entry = await ManagerHierarchy.findOne({ employee: eid }).lean();
  if (!entry) {
    await rebuildHierarchyCache();
    entry = await ManagerHierarchy.findOne({ employee: eid }).lean();
  }
  return entry;
};

/**
 * Normalize viewer context from req or user object
 */
export const resolveViewer = async (reqOrViewer) => {
  if (!reqOrViewer) {
    return { userId: null, employeeId: null, roleKey: 'outsider', permissions: [], isAuthenticated: false };
  }

  // Already resolved viewer object
  if (reqOrViewer._isResolvedViewer) return reqOrViewer;

  // Express req (or simulated req)
  const userObj = reqOrViewer.user || reqOrViewer;
  if (!userObj || (!userObj._id && !userObj.id)) {
    return { userId: null, employeeId: null, roleKey: 'outsider', permissions: [], isAuthenticated: false };
  }

  let populatedRole = userObj.role?.key ? userObj.role : null;
  if (!populatedRole && userObj.role && mongoose.Types.ObjectId.isValid(userObj.role)) {
    const { Role } = await import('../models/Role.js');
    populatedRole = await Role.findById(userObj.role).select('key permissions').lean();
  }

  const roleKey =
    reqOrViewer.userRole ||
    populatedRole?.key ||
    (typeof userObj.role === 'string' ? userObj.role : null) ||
    'employee';

  const permissions = reqOrViewer.permissions || populatedRole?.permissions || [];
  const employeeId = toIdStr(userObj.employee);
  const userId = toIdStr(userObj._id || userObj.id);

  // Check if user has reports (can act as manager even if role is 'employee' or 'manager')
  let directReports = [];
  let indirectReports = [];
  if (employeeId) {
    const h = await ensureHierarchyEntry(employeeId);
    if (h) {
      directReports = (h.directReports || []).map(toIdStr);
      indirectReports = (h.indirectReports || []).map(toIdStr);
    }
  }

  return {
    _isResolvedViewer: true,
    isAuthenticated: true,
    userId,
    employeeId,
    roleKey,
    permissions,
    directReports,
    indirectReports,
    email: userObj.email || '',
    isSuperAdmin: roleKey === 'super_admin',
    isHR: roleKey === 'hr',
    isManagerRole: ['manager', 'project_manager'].includes(roleKey) || directReports.length > 0,
  };
};

/**
 * Resolve subject metadata (protected status, role, manager, team)
 */
export const resolveSubject = async (subjectOrId) => {
  if (!subjectOrId) return null;
  const sid = toIdStr(subjectOrId);
  if (!sid || !mongoose.Types.ObjectId.isValid(sid)) return null;

  let h = await ensureHierarchyEntry(sid);
  if (h) return h;

  const emp = await Employee.findOne({ _id: sid, isDeleted: false }).select('_id isProtected employment.reportingManager').lean();
  if (!emp) return null;
  await rebuildHierarchyCache();
  return ManagerHierarchy.findOne({ employee: sid }).lean();
};

/**
 * Central policy check: canView(viewer, subject, resource, action, extra)
 * Returns { allowed: boolean, statusCode: 200 | 403 | 404, reason: string }
 */
export const canView = async (reqOrViewer, subjectOrId, resource = 'profile', action = 'read', extra = {}) => {
  const viewer = await resolveViewer(reqOrViewer);
  if (!viewer.isAuthenticated) {
    return { allowed: false, statusCode: 403, reason: 'UNAUTHENTICATED' };
  }

  const subjectId = toIdStr(subjectOrId);
  const subjectMeta = subjectId ? await resolveSubject(subjectId) : null;
  const isProtected = Boolean(subjectMeta?.isProtectedSubject);

  // Super Admin viewer: can view everything (sensitive fields handled by projectRecord / reveal-with-reason)
  if (viewer.isSuperAdmin) {
    return { allowed: true, statusCode: 200, reason: 'SUPER_ADMIN' };
  }

  // Subject does not exist -> 404
  if (subjectId && !subjectMeta) {
    return { allowed: false, statusCode: 404, reason: 'NOT_FOUND' };
  }

  // Own data -> full access (with resource-level exceptions like unissued warnings)
  const isSelf = viewer.employeeId && subjectId && viewer.employeeId === subjectId;
  if (isSelf) {
    if (resource === 'hr_internal_notes' || resource === 'audit') {
      return { allowed: false, statusCode: 403, reason: 'FORBIDDEN_INTERNAL' };
    }
    return { allowed: true, statusCode: 200, reason: 'SELF' };
  }

  // Public card & Org chart: allowed for authenticated staff (even for protected subjects, as minimal card)
  if (resource === 'public_card' || resource === 'org_chart') {
    return { allowed: true, statusCode: 200, reason: 'PUBLIC_CARD' };
  }

  // PROTECTED SUBJECT (Super Admin or isProtected = true):
  // Hidden from ALL non-Super-Admin viewers (HR, Manager, Employee, Outsider) -> 404
  if (isProtected) {
    // Special exception: Employee/Manager can view a specific task ONLY if directly assigned or mentioned
    if (resource === 'tasks' && extra.isDirectlyAssignedOrMentioned) {
      return { allowed: true, statusCode: 200, reason: 'DIRECT_TASK_ASSIGNEE_OR_MENTION' };
    }
    if (resource === 'projects' && extra.isSharedProjectMember) {
      return { allowed: true, statusCode: 200, reason: 'SHARED_PROJECT_CONTEXT' };
    }
    return { allowed: false, statusCode: 404, reason: 'PROTECTED_SUBJECT_HIDDEN' };
  }

  // HR viewer (for non-Super-Admin / non-protected subjects)
  if (viewer.isHR) {
    const hrAllowedResources = new Set([
      'attendance',
      'breaks',
      'leave',
      'remote_work',
      'tasks',
      'projects',
      'timesheets',
      'profile',
      'documents',
      'requests',
      'letters',
      'warnings',
      'performance',
      'goals',
      'one_on_ones',
      'dashboards',
      'reports',
      'exports',
      'search',
      'notifications',
      'approvals',
    ]);
    const hrDeniedResources = new Set(['security_settings', 'role_settings', 'payroll_approval', 'access_logs']);
    if (hrDeniedResources.has(resource)) {
      return { allowed: false, statusCode: 403, reason: 'HR_LEAST_ACCESS' };
    }
    if (hrAllowedResources.has(resource)) {
      return { allowed: true, statusCode: 200, reason: 'HR_ACCESS' };
    }
    return { allowed: false, statusCode: 403, reason: 'HR_RESOURCE_DENIED' };
  }

  // Reporting-line Manager check (for non-protected subjects)
  const settings = await getVisibilitySettings();
  const visibleTeam = new Set(viewer.directReports);
  if (settings.managerSeesIndirect) {
    for (const id of viewer.indirectReports) visibleTeam.add(id);
  }
  const isInReportingLine = subjectId && visibleTeam.has(subjectId);

  if (isInReportingLine) {
    // Manager CANNOT view salary, sensitive statutory/bank, personal HR documents, HR internal notes, audit, or warnings they didn't issue
    const managerDenied = new Set([
      'salary',
      'sensitive_fields',
      'documents',
      'hr_internal_notes',
      'audit',
      'access_logs',
    ]);
    if (managerDenied.has(resource)) {
      return { allowed: false, statusCode: 403, reason: 'MANAGER_DENIED_SENSITIVE' };
    }
    if (resource === 'warnings' && extra.issuedByUserId && toIdStr(extra.issuedByUserId) !== viewer.userId) {
      return { allowed: false, statusCode: 403, reason: 'MANAGER_WARNING_NOT_ISSUER' };
    }
    const managerAllowed = new Set([
      'attendance',
      'breaks',
      'leave',
      'remote_work',
      'tasks',
      'projects',
      'timesheets',
      'goals',
      'one_on_ones',
      'performance',
      'requests',
      'approvals',
      'dashboards',
      'reports',
      'exports',
      'profile',
      'warnings',
      'search',
      'notifications',
    ]);
    if (managerAllowed.has(resource)) {
      return { allowed: true, statusCode: 200, reason: 'MANAGER_REPORTING_LINE' };
    }
  }

  // Regular Employee / Peer (outside reporting line)
  if (resource === 'projects' && extra.isSharedProjectMember) {
    return { allowed: true, statusCode: 200, reason: 'SHARED_PROJECT_CONTEXT' };
  }
  if (resource === 'tasks' && (extra.isSharedProjectMember || extra.isDirectlyAssignedOrMentioned)) {
    return { allowed: true, statusCode: 200, reason: 'SHARED_PROJECT_TASK' };
  }

  return { allowed: false, statusCode: 403, reason: 'DEFAULT_DENY' };
};

/**
 * Returns allowed and protected subject IDs for database-level query filtering.
 */
export const visibleSubjectIds = async (reqOrViewer, resource = 'profile') => {
  const viewer = await resolveViewer(reqOrViewer);
  if (!viewer.isAuthenticated) {
    return { mode: 'none', ids: [], protectedIds: [] };
  }

  const protectedDocs = await ManagerHierarchy.find({ isProtectedSubject: true }).select('employee').lean();
  const protectedIds = protectedDocs.map((d) => d.employee);

  // Super Admin sees all
  if (viewer.isSuperAdmin) {
    return { mode: 'all', ids: null, protectedIds: [] };
  }

  // Public card / directory / org chart lists everyone (projection handles Super Admin stripping)
  if (resource === 'public_card' || resource === 'org_chart') {
    return { mode: 'all', ids: null, protectedIds };
  }

  // HR sees all EXCEPT protected / Super Admin subjects
  if (viewer.isHR) {
    const allowedHR = new Set([
      'attendance',
      'breaks',
      'leave',
      'remote_work',
      'tasks',
      'projects',
      'timesheets',
      'profile',
      'documents',
      'requests',
      'letters',
      'warnings',
      'performance',
      'goals',
      'one_on_ones',
      'dashboards',
      'reports',
      'exports',
      'search',
      'notifications',
      'approvals',
    ]);
    if (!allowedHR.has(resource)) {
      return {
        mode: 'filter',
        ids: viewer.employeeId ? [new mongoose.Types.ObjectId(viewer.employeeId)] : [],
        protectedIds,
      };
    }
    return { mode: 'exclude_protected', ids: null, protectedIds };
  }

  // Manager (or employee with reports) sees self + reporting line (excluding any protected subject)
  const settings = await getVisibilitySettings();
  const allowedSet = new Set();
  if (viewer.employeeId) allowedSet.add(viewer.employeeId);

  const managerResources = new Set([
    'attendance',
    'breaks',
    'leave',
    'remote_work',
    'tasks',
    'projects',
    'timesheets',
    'goals',
    'one_on_ones',
    'performance',
    'requests',
    'approvals',
    'dashboards',
    'reports',
    'exports',
    'profile',
    'search',
    'notifications',
  ]);

  if (viewer.isManagerRole && managerResources.has(resource)) {
    const protectedStrSet = new Set(protectedIds.map(toIdStr));
    for (const id of viewer.directReports) {
      if (!protectedStrSet.has(id)) allowedSet.add(id);
    }
    if (settings.managerSeesIndirect) {
      for (const id of viewer.indirectReports) {
        if (!protectedStrSet.has(id)) allowedSet.add(id);
      }
    }
  }

  const ids = Array.from(allowedSet)
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  return { mode: 'filter', ids, protectedIds };
};

/**
 * Inject subject visibility filter directly into a Mongoose query object.
 */
export const applySubjectFilter = async (query, fieldPath, reqOrViewer, resource = 'profile') => {
  const scope = await visibleSubjectIds(reqOrViewer, resource);
  if (scope.mode === 'all') return query;

  if (scope.mode === 'none') {
    query[fieldPath] = { $in: [] };
    return query;
  }

  if (scope.mode === 'exclude_protected') {
    if (scope.protectedIds.length > 0) {
      if (query[fieldPath]) {
        query.$and = query.$and || [];
        query.$and.push({ [fieldPath]: { $nin: scope.protectedIds } });
      } else {
        query[fieldPath] = { $nin: scope.protectedIds };
      }
    }
    return query;
  }

  // mode === 'filter'
  if (query[fieldPath]) {
    query.$and = query.$and || [];
    query.$and.push({ [fieldPath]: { $in: scope.ids } });
  } else {
    query[fieldPath] = { $in: scope.ids };
  }
  return query;
};

/**
 * Resolve coarse availability status (available, on_leave, remote, out_of_office) without leave reasons.
 */
export const getCoarseAvailabilityMap = async (employeeIds = []) => {
  const map = new Map();
  const dateStr = toISTDateString(new Date());
  const dateUTC = new Date(`${dateStr}T12:00:00.000Z`);

  const [approvedLeaves, approvedRemotes, todayLogs] = await Promise.all([
    LeaveRequest.find({
      employee: { $in: employeeIds },
      status: 'approved',
      fromDate: { $lte: dateStr },
      toDate: { $gte: dateStr },
    })
      .select('employee')
      .lean(),
    RemoteWorkRequest.find({
      employee: { $in: employeeIds },
      status: 'approved',
      fromDate: { $lte: dateUTC },
      toDate: { $gte: dateUTC },
    })
      .select('employee')
      .lean(),
    AttendanceLog.find({
      employee: { $in: employeeIds },
      date: dateStr,
      isDeleted: false,
    })
      .sort({ time: 1 })
      .select('employee type')
      .lean(),
  ]);

  const leaveSet = new Set(approvedLeaves.map((l) => toIdStr(l.employee)));
  const remoteSet = new Set(approvedRemotes.map((r) => toIdStr(r.employee)));
  const punchState = new Map();
  for (const log of todayLogs) {
    const eid = toIdStr(log.employee);
    if (log.type === 'in' || log.type === 'break_out') punchState.set(eid, 'available');
    else if (log.type === 'break_in') punchState.set(eid, 'on_break');
    else if (log.type === 'out') punchState.set(eid, 'out_of_office');
  }

  for (const rawId of employeeIds) {
    const eid = toIdStr(rawId);
    if (leaveSet.has(eid)) map.set(eid, 'on_leave');
    else if (remoteSet.has(eid)) map.set(eid, 'remote');
    else if (punchState.has(eid)) map.set(eid, punchState.get(eid) === 'on_break' ? 'available' : punchState.get(eid));
    else map.set(eid, 'out_of_office');
  }

  return map;
};

/**
 * Build public card object strictly honoring VisibilitySettings.
 */
export const buildPublicCard = async (emp, settings = null, availabilityStatus = null, isOrgChartProtected = false) => {
  const cfg = settings || (await getVisibilitySettings());
  const raw = emp?.toObject ? emp.toObject() : { ...emp };
  const fields = cfg.publicCardFields || {};

  // Org chart rule for Super Admin: ONLY name and designation card
  if (isOrgChartProtected) {
    return {
      _id: raw._id,
      employeeId: raw.employeeId,
      isProtectedCard: true,
      visibilityScope: 'org_chart_protected',
      personal: {
        firstName: raw.personal?.firstName || '',
        lastName: raw.personal?.lastName || '',
      },
      employment: {
        designation: raw.employment?.designation || '',
        department: raw.employment?.department || null,
        reportingManager: raw.employment?.reportingManager || null,
      },
    };
  }

  const card = {
    _id: raw._id,
    employeeId: raw.employeeId,
    status: raw.status,
    visibilityScope: 'public_card',
    personal: {},
    employment: {},
  };

  if (fields.name !== false) {
    card.personal.firstName = raw.personal?.firstName || '';
    card.personal.lastName = raw.personal?.lastName || '';
  }
  if (fields.photo !== false) {
    card.personal.photo = raw.personal?.photo || { url: '' };
  }
  if (fields.officialEmail !== false) {
    card.personal.officialEmail = raw.personal?.officialEmail || '';
  }
  if (fields.phone !== false) {
    card.personal.phone = raw.personal?.phone || '';
  }
  if (fields.designation !== false) {
    card.employment.designation = raw.employment?.designation || '';
  }
  if (fields.department !== false) {
    card.employment.department = raw.employment?.department || null;
  }
  if (fields.reportingManager !== false) {
    card.employment.reportingManager = raw.employment?.reportingManager || null;
  }
  if (cfg.showAvailabilityStatus !== false && fields.availabilityStatus !== false && availabilityStatus) {
    card.availabilityStatus = availabilityStatus;
  }

  return card;
};

/**
 * Field-level projection / masking for records returned from APIs.
 */
export const projectRecord = async (reqOrViewer, subjectOrId, resource, record, extra = {}) => {
  if (!record) return null;
  const viewer = await resolveViewer(reqOrViewer);
  const subjectId = toIdStr(subjectOrId || record?._id);
  const subjectMeta = subjectId ? await resolveSubject(subjectId) : null;
  const isProtected = Boolean(subjectMeta?.isProtectedSubject);
  const isSelf = viewer.employeeId && subjectId && viewer.employeeId === subjectId;

  if (resource === 'employee' || resource === 'profile') {
    if (viewer.isSuperAdmin || isSelf) {
      return sanitizeEmployee(record, viewer.permissions, isSelf);
    }

    if (isProtected) {
      return buildPublicCard(record, extra.settings, null, extra.orgChartMode === true);
    }

    if (viewer.isHR) {
      return sanitizeEmployee(record, viewer.permissions, false);
    }

    // Manager on direct/indirect report: non-sensitive team profile (no statutory/bank/salary/documents)
    const check = await canView(viewer, subjectId, 'profile');
    if (check.allowed) {
      const sanitized = sanitizeEmployee(record, [], false);
      delete sanitized.documents;
      delete sanitized.statutory;
      delete sanitized.bank;
      delete sanitized.salary;
      delete sanitized.scheduledChanges;
      return sanitized;
    }

    // Peer / non-report: Public card only
    return buildPublicCard(record, extra.settings, extra.availabilityStatus || null, false);
  }

  return record;
};

/**
 * Enforce minimum aggregate group size (>= 3 by default) on dashboard & report buckets.
 */
export const enforceMinGroupSize = async (groups = [], countField = 'count') => {
  const settings = await getVisibilitySettings();
  const minSize = Math.max(3, settings.minAggregateGroupSize || 3);
  return (groups || []).filter((g) => (g?.[countField] || 0) >= minSize);
};

/**
 * Write an entry to AccessLog in MongoDB.
 */
export const logAccess = async ({
  viewer,
  subject,
  subjectEmail = '',
  resource,
  action,
  reason = '',
  isSensitiveReveal = false,
  viewAsSession = null,
  req = null,
}) => {
  try {
    const resolved = await resolveViewer(viewer);
    if (!resolved.userId) return null;
    const subjectId = toIdStr(subject);
    return await AccessLog.create({
      viewer: resolved.userId,
      viewerEmployee: resolved.employeeId || null,
      viewerEmail: resolved.email || '',
      viewerRole: resolved.roleKey || '',
      subject: subjectId && mongoose.Types.ObjectId.isValid(subjectId) ? subjectId : null,
      subjectEmail,
      resource,
      action,
      reason,
      isSensitiveReveal: Boolean(isSensitiveReveal),
      viewAsSession: viewAsSession || req?.viewAsSessionId || null,
      ip: req ? getClientIp(req) : '',
      userAgent: req?.headers?.['user-agent']?.slice(0, 200) || '',
    });
  } catch (err) {
    console.warn('AccessLog write warning:', err.message);
    return null;
  }
};

/**
 * Send uniform hidden response (404 for protected/Super Admin, 403 otherwise)
 */
export const sendVisibilityDenied = (res, checkResult) => {
  const code = checkResult?.statusCode || 403;
  if (code === 404) {
    return res.status(404).json({
      success: false,
      message: 'Resource not found',
    });
  }
  return res.status(403).json({
    success: false,
    message: 'You do not have permission to access this resource',
  });
};

export default {
  toIdStr,
  getVisibilitySettings,
  invalidateSettingsCache,
  rebuildHierarchyCache,
  invalidateHierarchyCache,
  resolveViewer,
  resolveSubject,
  canView,
  visibleSubjectIds,
  applySubjectFilter,
  getCoarseAvailabilityMap,
  buildPublicCard,
  projectRecord,
  enforceMinGroupSize,
  logAccess,
  sendVisibilityDenied,
};
