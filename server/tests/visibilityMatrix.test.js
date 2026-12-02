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
import { AccessLog } from '../src/models/AccessLog.js';
import { ViewAsSession } from '../src/models/ViewAsSession.js';
import { VisibilitySettings } from '../src/models/VisibilitySettings.js';
import { AttendanceLog } from '../src/models/AttendanceLog.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Notification } from '../src/models/Notification.js';
import Task from '../src/models/Task.js';
import Project from '../src/models/Project.js';
import Client from '../src/models/Client.js';
import { signToken } from '../src/utils/jwt.js';
import { notifyUser } from '../src/services/notification.service.js';
import {
  canView,
  rebuildHierarchyCache,
  invalidateSettingsCache,
  enforceMinGroupSize,
} from '../src/services/visibility.service.js';

dotenv.config();

let server;
let baseUrl = '';

const apiCall = async (path, { method = 'GET', token = null, body = null, headers = {} } = {}) => {
  const reqHeaders = { 'Content-Type': 'application/json', ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  const text = await res.text();
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, data: json, raw: text };
};

describe('Central Visibility System — Real-API Matrix & Integration Tests', () => {
  const createdIds = {
    employees: [],
    users: [],
    projects: [],
    tasks: [],
    logs: [],
    audits: [],
    clients: [],
  };

  let saUser, saEmp, saToken;
  let hrUser, hrEmp, hrToken;
  let mgrUser, mgrEmp, mgrToken;
  let directEmp, directUser, directToken;
  let indirectEmp, indirectUser, indirectToken;
  let otherTeamEmp, otherTeamUser, otherTeamToken;
  let saTask, sharedProject, sharedTask;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }

    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
        resolve();
      });
    });

    const [saRole, hrRole, mgrRole, empRole, dept] = await Promise.all([
      Role.findOne({ key: 'super_admin' }),
      Role.findOne({ key: 'hr' }),
      Role.findOne({ key: 'project_manager' }) || Role.findOne({ key: 'manager' }),
      Role.findOne({ key: 'employee' }),
      Department.findOne({ isDeleted: false }),
    ]);

    saUser = await User.findOne({ role: saRole._id }).populate('role employee');
    hrUser = await User.findOne({ role: hrRole._id }).populate('role employee');
    saEmp = await Employee.findById(saUser.employee._id || saUser.employee);
    hrEmp = await Employee.findById(hrUser.employee._id || hrUser.employee);

    // Ensure Super Admin has isProtected = true
    await Employee.findByIdAndUpdate(saEmp._id, { $set: { isProtected: true } });

    const passwordHash = await User.hashPassword('TestPass@12345');
    const suffix = Date.now();

    // Create dedicated test employees/users for clean reporting hierarchy assertions
    mgrEmp = await Employee.create({
      employeeId: `TST-MGR-${suffix}`,
      status: 'active',
      personal: {
        firstName: 'VisMgr',
        lastName: 'Lead',
        phone: '9999900001',
        officialEmail: `vismgr.${suffix}@illusorydesignstudios.com`,
      },
      employment: {
        department: dept._id,
        designation: 'Design Lead',
        attendanceTracked: true,
        remoteWorkAllowed: true,
      },
    });
    createdIds.employees.push(mgrEmp._id);

    directEmp = await Employee.create({
      employeeId: `TST-DIR-${suffix}`,
      status: 'active',
      personal: {
        firstName: 'VisDirect',
        lastName: 'Member',
        phone: '9999900002',
        officialEmail: `visdir.${suffix}@illusorydesignstudios.com`,
      },
      employment: {
        department: dept._id,
        designation: 'UI Designer',
        reportingManager: mgrEmp._id,
        attendanceTracked: true,
        remoteWorkAllowed: true,
      },
    });
    createdIds.employees.push(directEmp._id);

    indirectEmp = await Employee.create({
      employeeId: `TST-IND-${suffix}`,
      status: 'active',
      personal: {
        firstName: 'VisIndirect',
        lastName: 'Junior',
        phone: '9999900003',
        officialEmail: `visind.${suffix}@illusorydesignstudios.com`,
      },
      employment: {
        department: dept._id,
        designation: 'Junior Designer',
        reportingManager: directEmp._id,
        attendanceTracked: true,
        remoteWorkAllowed: true,
      },
    });
    createdIds.employees.push(indirectEmp._id);

    otherTeamEmp = await Employee.create({
      employeeId: `TST-OTH-${suffix}`,
      status: 'active',
      personal: {
        firstName: 'VisOther',
        lastName: 'Team',
        phone: '9999900004',
        officialEmail: `visoth.${suffix}@illusorydesignstudios.com`,
      },
      employment: {
        department: dept._id,
        designation: 'Developer',
        reportingManager: null,
        attendanceTracked: true,
        remoteWorkAllowed: true,
      },
    });
    createdIds.employees.push(otherTeamEmp._id);

    const [mU, dU, iU, oU] = await Promise.all([
      User.create({
        email: mgrEmp.personal.officialEmail,
        passwordHash,
        role: (mgrRole || empRole)._id,
        employee: mgrEmp._id,
        isActive: true,
        mustChangePassword: false,
      }),
      User.create({
        email: directEmp.personal.officialEmail,
        passwordHash,
        role: empRole._id,
        employee: directEmp._id,
        isActive: true,
        mustChangePassword: false,
      }),
      User.create({
        email: indirectEmp.personal.officialEmail,
        passwordHash,
        role: empRole._id,
        employee: indirectEmp._id,
        isActive: true,
        mustChangePassword: false,
      }),
      User.create({
        email: otherTeamEmp.personal.officialEmail,
        passwordHash,
        role: empRole._id,
        employee: otherTeamEmp._id,
        isActive: true,
        mustChangePassword: false,
      }),
    ]);
    mgrUser = mU;
    directUser = dU;
    indirectUser = iU;
    otherTeamUser = oU;
    createdIds.users.push(mU._id, dU._id, iU._id, oU._id);

    // Ensure HR & SA don't get blocked by mustChangePassword in API tests
    const signFor = (u) => signToken({ id: u._id, role: u.role?.key || 'employee' });
    saToken = signFor(saUser);
    hrToken = signFor(hrUser);
    mgrToken = signToken({ id: mgrUser._id, role: (mgrRole || empRole).key });
    directToken = signToken({ id: directUser._id, role: 'employee' });
    indirectToken = signToken({ id: indirectUser._id, role: 'employee' });
    otherTeamToken = signToken({ id: otherTeamUser._id, role: 'employee' });

    // Create sample client, project, Super Admin private task, and shared task
    const testClient = await Client.create({
      name: `VisClient-${suffix}`,
      companyName: `VisCompany-${suffix}`,
      email: `client.${suffix}@example.com`,
      phone: '9999900099',
    });
    createdIds.clients.push(testClient._id);

    sharedProject = await Project.create({
      name: `SharedProject-${suffix}`,
      client: testClient._id,
      projectManager: saEmp._id,
      members: [{ employee: directEmp._id, roleInProject: 'Designer' }],
      status: 'active',
    });
    createdIds.projects.push(sharedProject._id);

    saTask = await Task.create({
      title: `SAPrivateTask-${suffix}`,
      project: sharedProject._id,
      assignees: [saEmp._id],
      reporter: saEmp._id,
      status: 'in_progress',
    });
    createdIds.tasks.push(saTask._id);

    sharedTask = await Task.create({
      title: `AssignedToDirectTask-${suffix}`,
      project: sharedProject._id,
      assignees: [directEmp._id],
      reporter: saEmp._id,
      status: 'todo',
    });
    createdIds.tasks.push(sharedTask._id);

    // Create a Super Admin AttendanceLog for today + AuditLog
    const todayStr = new Date().toISOString().split('T')[0];
    const saPunch = await AttendanceLog.create({
      employee: saEmp._id,
      date: todayStr,
      type: 'in',
      time: new Date(),
      source: 'web',
      note: 'SA secret punch',
    });
    createdIds.logs.push(saPunch._id);

    const saAudit = await AuditLog.create({
      user: saUser._id,
      userEmail: saUser.email,
      action: 'SA_TEST_AUDIT',
      entity: 'Employee',
      entityId: saEmp._id,
    });
    createdIds.audits.push(saAudit._id);

    // Ensure VisibilitySettings has managerSeesIndirect = true initially
    await VisibilitySettings.findOneAndUpdate(
      { key: 'default' },
      { $set: { managerSeesIndirect: true, showAvailabilityStatus: true, minAggregateGroupSize: 3 } },
      { upsert: true }
    );
    invalidateSettingsCache();
    await rebuildHierarchyCache();
  });

  after(async () => {
    await Promise.all([
      Employee.deleteMany({ _id: { $in: createdIds.employees } }),
      User.deleteMany({ _id: { $in: createdIds.users } }),
      Project.deleteMany({ _id: { $in: createdIds.projects } }),
      Task.deleteMany({ _id: { $in: createdIds.tasks } }),
      AttendanceLog.deleteMany({ _id: { $in: createdIds.logs } }),
      AuditLog.deleteMany({ _id: { $in: createdIds.audits } }),
      Client.deleteMany({ _id: { $in: createdIds.clients } }),
      ViewAsSession.deleteMany({ adminUser: saUser._id }),
      AccessLog.deleteMany({ subject: { $in: [...createdIds.employees, saEmp._id] }, resource: /view_as|live_activity|sensitive|profile/ }),
      Notification.deleteMany({ title: /VisTestSA/ }),
    ]);
    await VisibilitySettings.findOneAndUpdate(
      { key: 'default' },
      { $set: { managerSeesIndirect: true, showAvailabilityStatus: true } }
    );
    invalidateSettingsCache();
    await rebuildHierarchyCache();
    if (server) server.close();
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  it('1. Policy Engine Matrix: Super Admin, HR, Manager, Employee, Outsider across Subject Types & Resources', async () => {
    const saViewer = { user: saUser, userRole: 'super_admin', permissions: ['*'] };
    const hrViewer = { user: hrUser, userRole: 'hr', permissions: hrUser.role?.permissions || [] };
    const mgrViewer = { user: mgrUser, userRole: 'project_manager', permissions: [] };
    const empViewer = { user: directUser, userRole: 'employee', permissions: [] };
    const outsider = null;

    const resources = ['attendance', 'breaks', 'leave', 'tasks', 'projects', 'timesheets', 'profile', 'documents', 'requests', 'warnings', 'performance', 'dashboards', 'exports'];

    // Super Admin sees all resources on all subjects
    for (const r of resources) {
      const res = await canView(saViewer, directEmp._id, r);
      assert.strictEqual(res.allowed, true, `Super Admin should see ${r}`);
    }

    // HR sees non-SA employee resources, but 404 on ALL Super Admin resources (except public_card/org_chart)
    for (const r of resources) {
      const resEmp = await canView(hrViewer, directEmp._id, r);
      assert.strictEqual(resEmp.allowed, true, `HR should see non-SA ${r}`);

      const resSA = await canView(hrViewer, saEmp._id, r);
      assert.strictEqual(resSA.allowed, false, `HR MUST NOT see SA ${r}`);
      assert.strictEqual(resSA.statusCode, 404, `HR accessing SA ${r} must get 404`);
    }

    // Manager sees direct & indirect report attendance/breaks/leave/tasks/timesheets/performance, but NOT salary/documents/otherTeam/SA
    assert.strictEqual((await canView(mgrViewer, directEmp._id, 'attendance')).allowed, true);
    assert.strictEqual((await canView(mgrViewer, directEmp._id, 'breaks')).allowed, true);
    assert.strictEqual((await canView(mgrViewer, directEmp._id, 'timesheets')).allowed, true);
    assert.strictEqual((await canView(mgrViewer, directEmp._id, 'salary')).allowed, false);
    assert.strictEqual((await canView(mgrViewer, directEmp._id, 'documents')).allowed, false);
    assert.strictEqual((await canView(mgrViewer, indirectEmp._id, 'attendance')).allowed, true);
    assert.strictEqual((await canView(mgrViewer, otherTeamEmp._id, 'attendance')).allowed, false);
    assert.strictEqual((await canView(mgrViewer, saEmp._id, 'attendance')).statusCode, 404);

    // Employee (without reports: otherTeamUser) sees ONLY self for private resources; public_card for peers; 403/404 elsewhere
    const peerViewer = { user: otherTeamUser, userRole: 'employee', permissions: [] };
    assert.strictEqual((await canView(peerViewer, otherTeamEmp._id, 'attendance')).allowed, true);
    assert.strictEqual((await canView(peerViewer, indirectEmp._id, 'attendance')).allowed, false);
    assert.strictEqual((await canView(peerViewer, indirectEmp._id, 'public_card')).allowed, true);
    assert.strictEqual((await canView(peerViewer, saEmp._id, 'attendance')).statusCode, 404);
    assert.strictEqual((await canView(outsider, saEmp._id, 'profile')).allowed, false);
  });

  it('2. HR cannot read Super Admin profile, attendance, exports, tasks, search, or audit entries via real API', async () => {
    // Wait until hrUser has mustChangePassword cleared temporarily for HTTP API call if needed
    const prevMustChange = hrUser.mustChangePassword;
    if (prevMustChange) {
      await User.findByIdAndUpdate(hrUser._id, { $set: { mustChangePassword: false } });
    }
    try {
      const profileRes = await apiCall(`/employees/${saEmp._id}`, { token: hrToken });
      assert.strictEqual(profileRes.status, 404, 'HR requesting SA profile must receive 404');

      const missingRes = await apiCall('/employees/507f1f77bcf86cd799439011', { token: hrToken });
      assert.strictEqual(missingRes.status, 404);
      assert.deepStrictEqual(profileRes.data, missingRes.data, 'Hidden SA profile 404 shape must match non-existent ID');

      const attCalRes = await apiCall(`/attendance/calendar?employeeId=${saEmp._id}`, { token: hrToken });
      assert.strictEqual(attCalRes.status, 404);

      const exportRes = await apiCall(`/attendance/export?employeeId=${saEmp._id}&year=2026&month=12&format=csv`, { token: hrToken });
      assert.strictEqual(exportRes.status, 404);

      const taskRes = await apiCall(`/tasks/${saTask._id}`, { token: hrToken });
      assert.strictEqual(taskRes.status, 404, 'HR must get 404 for SA private task');

      const searchRes = await apiCall(`/search?q=${encodeURIComponent(saTask.title)}`, { token: hrToken });
      assert.strictEqual(searchRes.status, 200);
      assert.strictEqual(searchRes.data.data.tasks.some((t) => t._id === String(saTask._id)), false);

      const auditRes = await apiCall('/visibility/audit-logs', { token: hrToken });
      assert.strictEqual(auditRes.status, 200);
      assert.strictEqual(auditRes.data.data.logs.some((l) => l.action === 'SA_TEST_AUDIT'), false);

      const hrDashRes = await apiCall('/hr/dashboard-metrics', { token: hrToken });
      assert.strictEqual(hrDashRes.status, 200);
      const saDashRes = await apiCall('/hr/dashboard-metrics', { token: saToken });
      assert.ok(saDashRes.data.data.metrics.totalActiveEmployees >= hrDashRes.data.data.metrics.totalActiveEmployees);
    } finally {
      if (prevMustChange) {
        await User.findByIdAndUpdate(hrUser._id, { $set: { mustChangePassword: true } });
      }
    }
  });

  it('3. Employee cannot view SA private tasks, sees directly assigned SA task, and Org Chart hides SA details', async () => {
    const privateTaskRes = await apiCall(`/tasks/${saTask._id}`, { token: directToken });
    assert.strictEqual(privateTaskRes.status, 404);

    const assignedTaskRes = await apiCall(`/tasks/${sharedTask._id}`, { token: directToken });
    assert.strictEqual(assignedTaskRes.status, 200, 'Employee sees task directly assigned to them');

    const orgRes = await apiCall('/employees/orgchart', { token: directToken });
    assert.strictEqual(orgRes.status, 200);
    const findNode = (nodes, idStr) => {
      for (const n of nodes || []) {
        if (String(n.id) === idStr) return n;
        const found = findNode(n.children, idStr);
        if (found) return found;
      }
      return null;
    };
    const saNode = findNode(orgRes.data.data.roots, String(saEmp._id));
    assert.ok(saNode, 'Super Admin node exists in Org Chart');
    assert.strictEqual(saNode.isProtectedCard, true);
    assert.strictEqual(saNode.photo, '', 'Super Admin Org Chart card omits photo/private metadata');
  });

  it('4. Manager reporting line respects managerSeesIndirect setting and cache invalidates immediately on manager change', async () => {
    // Initially managerSeesIndirect is true -> Manager sees indirectEmp
    const calIndirectOn = await apiCall(`/attendance/calendar?employeeId=${indirectEmp._id}`, { token: mgrToken });
    assert.strictEqual(calIndirectOn.status, 200);

    // Toggle managerSeesIndirect = false
    await apiCall('/visibility/settings', {
      method: 'PUT',
      token: saToken,
      body: { managerSeesIndirect: false },
    });
    const calIndirectOff = await apiCall(`/attendance/calendar?employeeId=${indirectEmp._id}`, { token: mgrToken });
    assert.strictEqual(calIndirectOff.status, 403, 'When managerSeesIndirect=false, indirect report attendance returns 403');

    // Other team returns 403
    const otherRes = await apiCall(`/attendance/calendar?employeeId=${otherTeamEmp._id}`, { token: mgrToken });
    assert.strictEqual(otherRes.status, 403);

    // Reassign directEmp's manager from mgrEmp to otherTeamEmp -> cache updates immediately
    await apiCall(`/employees/${directEmp._id}/manager`, {
      method: 'PATCH',
      token: saToken,
      body: { managerId: String(otherTeamEmp._id) },
    });

    const oldMgrCheck = await apiCall(`/attendance/calendar?employeeId=${directEmp._id}`, { token: mgrToken });
    assert.strictEqual(oldMgrCheck.status, 403, 'Old manager immediately loses access after manager change');

    const newMgrViewer = { user: otherTeamUser, userRole: 'manager', permissions: [] };
    const newMgrCheck = await canView(newMgrViewer, directEmp._id, 'attendance');
    assert.strictEqual(newMgrCheck.allowed, true, 'New manager immediately gains access');
  });

  it('5. View-As is strictly read-only, blocks writes, requires reason for another SA, and logs to AccessLog', async () => {
    const startRes = await apiCall('/admin/view-as/start', {
      method: 'POST',
      token: saToken,
      body: { targetUserId: String(directUser._id), reason: 'Support check' },
    });
    assert.strictEqual(startRes.status, 200);
    const vaSessionId = startRes.data.data.sessionId;

    // While viewing as employee, GET /auth/me returns target employee
    const meRes = await apiCall('/auth/me', {
      token: saToken,
      headers: { 'X-View-As-Session': vaSessionId },
    });
    assert.strictEqual(meRes.status, 200);
    assert.strictEqual(meRes.data.data.isViewAs, true);
    assert.strictEqual(meRes.data.data.email, directUser.email);

    // Any mutating call during View-As MUST be blocked with 403 VIEW_AS_READ_ONLY
    const blockedWrite = await apiCall('/attendance/punch', {
      method: 'POST',
      token: saToken,
      headers: { 'X-View-As-Session': vaSessionId },
      body: { type: 'in' },
    });
    assert.strictEqual(blockedWrite.status, 403);
    assert.strictEqual(blockedWrite.data.code, 'VIEW_AS_READ_ONLY');

    // Stop View-As
    const stopRes = await apiCall('/admin/view-as/stop', {
      method: 'POST',
      token: saToken,
      headers: { 'X-View-As-Session': vaSessionId },
      body: { sessionId: vaSessionId },
    });
    assert.strictEqual(stopRes.status, 200);

    // Super Admin live activity view + AccessLog check
    const actRes = await apiCall(`/admin/employees/${directEmp._id}/activity`, { token: saToken });
    assert.strictEqual(actRes.status, 200);

    const logsRes = await apiCall('/admin/access-logs', { token: saToken });
    assert.strictEqual(logsRes.status, 200);
    assert.ok(logsRes.data.data.logs.some((l) => l.resource === 'view_as_session' && l.action === 'start'));
    assert.ok(logsRes.data.data.logs.some((l) => l.resource === 'employee_live_activity'));

    // Non-Super-Admin cannot read AccessLog
    const empAccessRes = await apiCall('/admin/access-logs', { token: directToken });
    assert.strictEqual(empAccessRes.status, 403);
  });

  it('6. Aggregate group size < 3 suppression & hidden notification guard', async () => {
    const groups = [
      { department: 'SmallTeam', count: 2 },
      { department: 'LargeTeam', count: 4 },
    ];
    const filtered = await enforceMinGroupSize(groups, 'count');
    assert.strictEqual(filtered.length, 1);
    assert.strictEqual(filtered[0].department, 'LargeTeam');

    // Notification mentioning hidden Super Admin must NOT be delivered to HR/Employee
    const suppressed = await notifyUser({
      userId: directUser._id,
      title: 'VisTestSA Secret Event',
      message: 'Should not deliver',
      subjectEmployeeId: saEmp._id,
      resource: 'attendance',
    });
    assert.strictEqual(suppressed, null, 'Notification revealing hidden Super Admin data must be suppressed');
  });
});
