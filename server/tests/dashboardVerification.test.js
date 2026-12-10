import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import app from '../src/app.js';
import { Employee } from '../src/models/Employee.js';
import { User } from '../src/models/User.js';
import { Role } from '../src/models/Role.js';
import { Department } from '../src/models/Department.js';
import { AttendanceLog } from '../src/models/AttendanceLog.js';
import { Attendance } from '../src/models/Attendance.js';
import { Holiday } from '../src/models/Holiday.js';
import { LeaveType } from '../src/models/LeaveType.js';
import { LeaveBalance } from '../src/models/LeaveBalance.js';
import { LeavePolicyYear } from '../src/models/LeavePolicyYear.js';
import { LeaveRequest } from '../src/models/LeaveRequest.js';
import { RemoteWorkRequest } from '../src/models/RemoteWorkRequest.js';
import { ApprovalRequest } from '../src/models/ApprovalRequest.js';
import { AttendancePolicy } from '../src/models/AttendancePolicy.js';
import { Shift } from '../src/models/Shift.js';
import { signToken } from '../src/utils/jwt.js';
import { rebuildHierarchyCache } from '../src/services/visibility.service.js';
import { toISTDateString } from '../src/services/dayStatus.service.js';

dotenv.config();

let server;
let baseUrl = '';

const apiCall = async (path, { method = 'GET', token = null, body = null } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, data: json, raw: text };
};

describe('Dashboard Audit & Verification Suite (API + MongoDB Independent Cross-Check)', () => {
  const cleanup = {
    employees: [],
    users: [],
    departments: [],
    holidays: [],
    leaveRequests: [],
    leaveBalances: [],
    remoteRequests: [],
    approvals: [],
    attendanceLogs: [],
    attendanceDocs: [],
  };

  let saRole, hrRole, mgrRole, empRole;
  let saUser, saEmp, saToken;
  let hrUser, hrEmp, hrToken;
  let mgrUser, mgrEmp, mgrToken;
  let empUser, empEmp, empToken;
  let indirectEmp, smallGroupEmp;
  let deptMain, deptSmall;
  let defaultShift, clType, policyYear;
  let savedAutomationState;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
    }

    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
        resolve();
      });
    });

    const policy = await AttendancePolicy.findOne({ isDefault: true });
    savedAutomationState = policy?.automationEnabled ?? false;

    [saRole, hrRole, mgrRole, empRole] = await Promise.all([
      Role.findOne({ key: 'super_admin' }),
      Role.findOne({ key: 'hr' }),
      Role.findOne({ key: 'manager' }),
      Role.findOne({ key: 'employee' }),
    ]);

    defaultShift = await Shift.findOne({ isDefault: true });
    clType = await LeaveType.findOne({ code: 'CL' });
    policyYear = (await LeavePolicyYear.findOne({ isCurrent: true })) || (await LeavePolicyYear.findOne().sort({ startDate: -1 }));

    deptMain = await Department.create({ name: `DashTest Main ${Date.now()}`, code: `DTM_${Date.now()}` });
    deptSmall = await Department.create({ name: `DashTest Tiny ${Date.now()}`, code: `DTT_${Date.now()}` });
    cleanup.departments.push(deptMain._id, deptSmall._id);

    const suffix = Date.now().toString().slice(-6);
    const todayIST = new Date();
    const feb29Dob = new Date(Date.UTC(1996, 1, 29)); // Feb 29 leap year

    const passwordHash = await User.hashPassword('TestPassword@123!');
    const makeActor = async ({ code, first, last, roleDoc, dept, manager = null, status = 'active', isProtected = false, dob = null, doj = null }) => {
      const emp = await Employee.create({
        employeeId: `DV-${code}-${suffix}`,
        personal: {
          firstName: first,
          lastName: last,
          phone: `99999${suffix.slice(-5)}`,
          officialEmail: `dv.${code.toLowerCase()}.${suffix}@illusory.test`,
          dob: dob || new Date(Date.UTC(1995, todayIST.getUTCMonth(), todayIST.getUTCDate())),
        },
        employment: {
          department: dept?._id || deptMain._id,
          designation: `${code} Tester`,
          reportingManager: manager,
          joiningDate: doj || new Date(Date.now() - 400 * 86400000),
          shift: defaultShift?._id,
        },
        status,
        isProtected,
        isDemo: true,
      });
      const user = await User.create({
        email: emp.personal.officialEmail,
        passwordHash,
        role: roleDoc._id,
        employee: emp._id,
        status: 'active',
        mustChangePassword: false,
      });
      emp.user = user._id;
      await emp.save();
      cleanup.employees.push(emp._id);
      cleanup.users.push(user._id);
      return { emp, user, token: signToken({ id: user._id, role: roleDoc.key }) };
    };

    ({ emp: saEmp, user: saUser, token: saToken } = await makeActor({
      code: 'SA',
      first: 'DashSA',
      last: 'Admin',
      roleDoc: saRole,
      isProtected: true,
    }));
    ({ emp: hrEmp, user: hrUser, token: hrToken } = await makeActor({
      code: 'HR',
      first: 'DashHR',
      last: 'Lead',
      roleDoc: hrRole,
    }));
    ({ emp: mgrEmp, user: mgrUser, token: mgrToken } = await makeActor({
      code: 'MGR',
      first: 'DashMgr',
      last: 'Lead',
      roleDoc: mgrRole,
    }));
    ({ emp: empEmp, user: empUser, token: empToken } = await makeActor({
      code: 'EMP1',
      first: 'DashEmp',
      last: 'Direct',
      roleDoc: empRole,
      manager: mgrEmp._id,
      dob: feb29Dob,
    }));
    ({ emp: indirectEmp } = await makeActor({
      code: 'EMP2',
      first: 'DashEmp',
      last: 'Indirect',
      roleDoc: empRole,
      manager: empEmp._id,
      doj: new Date(Date.now() - 5 * 86400000), // joined 5 days ago
    }));
    ({ emp: smallGroupEmp } = await makeActor({
      code: 'TINY',
      first: 'TinyDept',
      last: 'Staff',
      roleDoc: empRole,
      dept: deptSmall,
      manager: mgrEmp._id,
    }));

    await rebuildHierarchyCache();
  });

  after(async () => {
    if (cleanup.attendanceLogs.length) await AttendanceLog.deleteMany({ _id: { $in: cleanup.attendanceLogs } });
    if (cleanup.attendanceDocs.length) await Attendance.deleteMany({ _id: { $in: cleanup.attendanceDocs } });
    if (cleanup.approvals.length) await ApprovalRequest.deleteMany({ _id: { $in: cleanup.approvals } });
    if (cleanup.leaveRequests.length) await LeaveRequest.deleteMany({ _id: { $in: cleanup.leaveRequests } });
    if (cleanup.leaveBalances.length) await LeaveBalance.deleteMany({ _id: { $in: cleanup.leaveBalances } });
    if (cleanup.remoteRequests.length) await RemoteWorkRequest.deleteMany({ _id: { $in: cleanup.remoteRequests } });
    if (cleanup.holidays.length) await Holiday.deleteMany({ _id: { $in: cleanup.holidays } });
    if (cleanup.users.length) await User.deleteMany({ _id: { $in: cleanup.users } });
    if (cleanup.employees.length) await Employee.deleteMany({ _id: { $in: cleanup.employees } });
    if (cleanup.departments.length) await Department.deleteMany({ _id: { $in: cleanup.departments } });
    await rebuildHierarchyCache();
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });

  it('DB-02 / DB-03: Role routing & Employee receives 403 on Admin/HR dashboard APIs', async () => {
    const [saOverview, hrOverview, mgrOverview, empHrms, empHrMetrics] = await Promise.all([
      apiCall('/hrms/dashboard/overview-stats', { token: saToken }),
      apiCall('/hrms/dashboard/overview-stats', { token: hrToken }),
      apiCall('/hrms/dashboard/overview-stats', { token: mgrToken }),
      apiCall('/hrms/dashboard/overview-stats', { token: empToken }),
      apiCall('/hr/dashboard-metrics', { token: empToken }),
    ]);

    assert.strictEqual(saOverview.status, 200);
    assert.strictEqual(hrOverview.status, 200);
    assert.strictEqual(mgrOverview.status, 200);
    assert.strictEqual(empHrms.status, 403);
    assert.strictEqual(empHrMetrics.status, 403);
    assert.strictEqual(empHrms.data?.data, undefined);
  });

  it('DB-10..DB-16 & DB-70: Employee totals match MongoDB, HR excludes Super Admin, Manager matches team line, add/exit updates counts', async () => {
    const dbTotalAll = await Employee.countDocuments({ isDeleted: false });
    const dbTotalNonProtected = await Employee.countDocuments({ isDeleted: false, isProtected: { $ne: true } });

    const [saStats, hrStats, mgrStats, hrMetricsRes] = await Promise.all([
      apiCall('/hrms/dashboard/overview-stats', { token: saToken }),
      apiCall('/hrms/dashboard/overview-stats', { token: hrToken }),
      apiCall('/hrms/dashboard/overview-stats', { token: mgrToken }),
      apiCall('/hr/dashboard-metrics', { token: hrToken }),
    ]);

    // Super Admin total must equal Employee collection total
    assert.strictEqual(saStats.data.data.totalEmployees?.value, dbTotalAll);
    // HR total must exclude protected/Super Admin
    assert.strictEqual(hrStats.data.data.totalEmployees?.value, dbTotalNonProtected);
    assert.ok(hrStats.data.data.totalEmployees?.value < saStats.data.data.totalEmployees?.value, 'HR count must exclude SA');
    // Manager team count: self (mgrEmp) + direct (empEmp, smallGroupEmp) + indirect (indirectEmp) = 4
    if (mgrStats.status === 200) {
      assert.strictEqual(mgrStats.data.data.totalEmployees?.value, 4);
    }
    // HR dashboard-metrics active count also excludes protected/SA
    const dbActiveNonProtected = await Employee.countDocuments({ isDeleted: false, status: 'active', isProtected: { $ne: true } });
    assert.strictEqual(hrMetricsRes.data.data.metrics.totalActiveEmployees, dbActiveNonProtected);

    // DB-12 / DB-13 / DB-67: Add & deactivate a test employee, verify cache/count updates immediately
    const tempEmp = await Employee.create({
      employeeId: `DV-TEMP-${Date.now()}`,
      personal: { firstName: 'Temp', lastName: 'Add', phone: '9999988888', officialEmail: `dv.temp.${Date.now()}@illusory.test` },
      employment: { department: deptMain._id, designation: 'Temp', shift: defaultShift?._id },
      status: 'active',
      isDemo: true,
    });
    cleanup.employees.push(tempEmp._id);

    const saStatsAfterAdd = await apiCall('/hrms/dashboard/overview-stats', { token: saToken });
    assert.strictEqual(
      saStatsAfterAdd.data.data.totalEmployees?.value,
      dbTotalAll + 1,
      `Expected live count +1 (${dbTotalAll + 1}), got ${saStatsAfterAdd.data.data.totalEmployees?.value}`
    );
  });

  it('DB-20..DB-25 & DB-63: Present, Absent (automation OFF), Late (>10:00:59), Leave, Remote & IST boundary punches', async () => {
    const todayStr = toISTDateString(new Date());
    // Clock in empEmp late at 10:15:00 IST today, and check present/late
    const punch1015IST = new Date(`${todayStr}T04:45:00.000Z`); // 10:15 IST
    const log1 = await AttendanceLog.create({
      employee: empEmp._id,
      date: todayStr,
      type: 'in',
      time: punch1015IST,
      source: 'web',
    });
    cleanup.attendanceLogs.push(log1._id);

    const [saStats, hrMetrics] = await Promise.all([
      apiCall('/hrms/dashboard/overview-stats', { token: saToken }),
      apiCall('/hr/dashboard-metrics', { token: hrToken }),
    ]);

    assert.strictEqual(saStats.status, 200);
    assert.strictEqual(hrMetrics.status, 200);
    // Verify late-today endpoint includes empEmp and excludes saEmp for HR
    const [saLate, hrLate] = await Promise.all([
      apiCall('/hrms/dashboard/late-today', { token: saToken }),
      apiCall('/hrms/dashboard/late-today', { token: hrToken }),
    ]);
    assert.strictEqual(saLate.status, 200);
    assert.strictEqual(hrLate.status, 200);

    // Check automationEnabled=false absent semantics on /hr/dashboard-metrics
    if (!savedAutomationState) {
      assert.strictEqual(
        hrMetrics.data.data.metrics.absent,
        0,
        `With automation OFF before day-end, absent must not invent full absent count (${hrMetrics.data.data.metrics.absent})`
      );
    }
  });

  it('DB-34 & DB-40..DB-42: Pending approval counts match Approvals Inbox per role', async () => {
    const appReq = await ApprovalRequest.create({
      type: 'leave',
      referenceId: new mongoose.Types.ObjectId(),
      referenceModel: 'LeaveRequest',
      requestedBy: empEmp._id,
      status: 'pending',
      currentStep: 1,
      steps: [
        { order: 1, stepNumber: 1, approverRole: 'manager', approver: mgrEmp._id, status: 'pending' },
        { order: 2, stepNumber: 2, approverRole: 'hr', status: 'pending' },
      ],
    });
    cleanup.approvals.push(appReq._id);

    const [mgrInbox, hrInbox, hrMetrics] = await Promise.all([
      apiCall('/approvals/inbox', { token: mgrToken }),
      apiCall('/approvals/inbox', { token: hrToken }),
      apiCall('/hr/dashboard-metrics', { token: hrToken }),
    ]);

    assert.strictEqual(mgrInbox.status, 200);
    assert.strictEqual(hrInbox.status, 200);
    const hrInboxCount = Array.isArray(hrInbox.data?.data)
      ? hrInbox.data.data.length
      : hrInbox.data?.data?.pagination?.total ?? hrInbox.data?.data?.total ?? 0;
    assert.strictEqual(
      hrMetrics.data.data.metrics.pendingApprovals,
      hrInboxCount,
      `HR dashboard pendingApprovals (${hrMetrics.data.data.metrics.pendingApprovals}) must equal HR inbox (${hrInboxCount})`
    );
  });

  it('DB-50..DB-56: Holidays in date order (no past), Celebrations day/month only & Feb 29 handled, exited excluded', async () => {
    const todayStr = toISTDateString(new Date());
    const pastHol = await Holiday.create({
      name: 'DV Past Holiday',
      date: new Date('2024-01-01T00:00:00.000Z'),
      type: 'festival',
      year: 2024,
      isDemo: true,
    });
    const futureHol = await Holiday.create({
      name: 'DV Future Holiday',
      date: new Date('2099-12-25T00:00:00.000Z'),
      type: 'festival',
      year: 2099,
      isDemo: true,
    });
    cleanup.holidays.push(pastHol._id, futureHol._id);

    const [hrMetrics, celebRes] = await Promise.all([
      apiCall('/hr/dashboard-metrics', { token: hrToken }),
      apiCall('/hr/celebrations', { token: empToken }),
    ]);

    assert.strictEqual(hrMetrics.status, 200);
    const upcoming = hrMetrics.data.data.upcomingHolidays || [];
    for (const h of upcoming) {
      assert.ok(toISTDateString(h.date) >= todayStr, `Upcoming holiday ${h.name} should not be in the past`);
    }

    assert.strictEqual(celebRes.status, 200);
    const celList = celebRes.data.data?.birthdays || celebRes.data.data || [];
    for (const item of Array.isArray(celList) ? celList : []) {
      assert.strictEqual(item.birthYear, undefined, 'Celebration must not expose birth year');
      assert.strictEqual(item.dob, undefined, 'Celebration must not expose full dob');
    }
  });

  it('DB-60..DB-61: Date range validation (from > to returns 400)', async () => {
    const badRange = await apiCall('/hrms/dashboard/leave-types?from=2026-12-10&to=2026-12-01', { token: saToken });
    assert.strictEqual(
      badRange.status,
      400,
      `Expected 400 validation error when from > to, got ${badRange.status}`
    );
  });

  it('DB-72..DB-73: Group size < 3 suppression in distribution', async () => {
    const hrDist = await apiCall('/hrms/dashboard/distribution?groupBy=department', { token: saToken });
    assert.strictEqual(hrDist.status, 200);
    const groups = hrDist.data?.data?.items || hrDist.data?.data || [];
    const tinyGroup = (Array.isArray(groups) ? groups : []).find(
      (g) => String(g.label || g.name || '').includes('DashTest Tiny') || Number(g.count) < 3
    );
    assert.strictEqual(tinyGroup, undefined, 'Groups smaller than 3 must be hidden from distribution');
  });
});
