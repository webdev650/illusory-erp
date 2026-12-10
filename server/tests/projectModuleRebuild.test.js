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
import Client from '../src/models/Client.js';
import Project from '../src/models/Project.js';
import Task from '../src/models/Task.js';
import ProjectWorkflow from '../src/models/ProjectWorkflow.js';
import ProjectIssue from '../src/models/ProjectIssue.js';
import ProjectRelease from '../src/models/ProjectRelease.js';
import TestScenario from '../src/models/TestScenario.js';
import ActiveTimer from '../src/models/ActiveTimer.js';
import TimeEntry from '../src/models/TimeEntry.js';
import { ApprovalRequest } from '../src/models/ApprovalRequest.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { signToken } from '../src/utils/jwt.js';
import { syncRolePermissionsCatalog } from '../src/services/supportUtilitiesSeed.service.js';
import { ensureProjectModuleDefaults, ensureDemoProjectsAndTasks } from '../src/services/projectSeed.service.js';
import { rebuildHierarchyCache } from '../src/services/visibility.service.js';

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
  return { status: res.status, body: json };
};

describe('Project Module Rebuild Integration Suite', () => {
  const created = {
    users: [],
    employees: [],
    clients: [],
    projects: [],
    tasks: [],
    issues: [],
    releases: [],
    approvals: [],
    timeEntries: [],
  };

  let saToken, mgrToken, mgr2Token, emp1Token, emp2Token, hrToken;
  let mgrEmp, mgr2Emp, emp1, emp2;
  let strictProjectId, otherProjectId, taskId, issueId, releaseId;

  before(async () => {
    const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGO_URI missing');
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(uri);
    }

    await syncRolePermissionsCatalog();
    await ensureProjectModuleDefaults();
    await ensureDemoProjectsAndTasks();

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const dept = await Department.findOne({ isDeleted: false });
    const [saRole, mgrRole, empRole, hrRole] = await Promise.all([
      Role.findOne({ key: 'super_admin' }),
      Role.findOne({ key: 'project_manager' }),
      Role.findOne({ key: 'employee' }),
      Role.findOne({ key: 'hr' }),
    ]);

    const ts = Date.now();
    const makeActor = async (tag, roleDoc, reportingManager = null) => {
      const email = `prj.${tag.toLowerCase()}.${ts}@illusory.test`;
      const emp = await Employee.create({
        employeeId: `PRJ-T-${tag}-${ts}`,
        personal: {
          firstName: `Prj${tag}`,
          lastName: 'Tester',
          phone: `88888${String(ts).slice(-5)}`,
          officialEmail: email,
        },
        employment: {
          department: dept?._id,
          designation: tag,
          reportingManager,
        },
        status: 'active',
      });
      created.employees.push(emp._id);
      const user = await User.create({
        email,
        passwordHash: 'TestHash123!',
        role: roleDoc._id,
        employee: emp._id,
        isActive: true,
      });
      created.users.push(user._id);
      return { emp, user, token: signToken({ id: user._id, role: roleDoc.key }) };
    };

    const sa = await makeActor('SA', saRole);
    const mgr = await makeActor('MGR1', mgrRole);
    const mgr2 = await makeActor('MGR2', mgrRole);
    const e1 = await makeActor('EMP1', empRole, mgr.emp._id);
    const e2 = await makeActor('EMP2', empRole);
    const hr = await makeActor('HR', hrRole);

    saToken = sa.token;
    mgrToken = mgr.token;
    mgr2Token = mgr2.token;
    emp1Token = e1.token;
    emp2Token = e2.token;
    hrToken = hr.token;

    mgrEmp = mgr.emp;
    mgr2Emp = mgr2.emp;
    emp1 = e1.emp;
    emp2 = e2.emp;

    await rebuildHierarchyCache();

    const client = await Client.create({
      name: `Test Project Client ${ts}`,
      status: 'active',
    });
    created.clients.push(client._id);

    const devWf = await ProjectWorkflow.findOne({ key: 'development-default' });

    const strictProj = await Project.create({
      name: `Strict Portal ${ts}`,
      client: client._id,
      category: 'Development',
      projectSeries: `SP${String(ts).slice(-3)}`,
      mode: 'strict',
      workflow: devWf?._id,
      projectManager: mgrEmp._id,
      members: [{ employee: emp1._id, roleInProject: 'Developer' }],
      budget: { amount: 50000000, currency: 'INR' },
    });
    created.projects.push(strictProj._id);
    strictProjectId = String(strictProj._id);

    const otherProj = await Project.create({
      name: `Other Team App ${ts}`,
      client: client._id,
      category: 'Design',
      mode: 'free',
      projectManager: mgr2Emp._id,
      members: [{ employee: emp2._id, roleInProject: 'Designer' }],
      budget: { amount: 25000000, currency: 'INR' },
    });
    created.projects.push(otherProj._id);
    otherProjectId = String(otherProj._id);

    const task = await Task.create({
      title: 'Implement workflow guard',
      project: strictProj._id,
      assignees: [emp1._id],
      reporter: mgrEmp._id,
      status: 'active',
    });
    created.tasks.push(task._id);
    taskId = String(task._id);
  });

  after(async () => {
    await Promise.all([
      ActiveTimer.deleteMany({ employee: { $in: created.employees } }),
      TimeEntry.deleteMany({ employee: { $in: created.employees } }),
      ApprovalRequest.deleteMany({ referenceId: { $in: created.releases } }),
      ProjectRelease.deleteMany({ _id: { $in: created.releases } }),
      ProjectIssue.deleteMany({ _id: { $in: created.issues } }),
      Task.deleteMany({ _id: { $in: created.tasks } }),
      Project.deleteMany({ _id: { $in: created.projects } }),
      Client.deleteMany({ _id: { $in: created.clients } }),
      User.deleteMany({ _id: { $in: created.users } }),
      Employee.deleteMany({ _id: { $in: created.employees } }),
    ]);
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  it('seeds 21 default Test Scenarios, sample workflows, and 2 demo projects', async () => {
    const scCount = await TestScenario.countDocuments({ isDefault: true });
    assert.ok(scCount >= 21, `Expected >= 21 default scenarios, got ${scCount}`);

    const demoProjects = await Project.countDocuments({ isDemo: true, isDeleted: false });
    assert.ok(demoProjects >= 2, `Expected >= 2 demo projects, got ${demoProjects}`);

    const cfgRes = await apiCall('/api/v1/projects/config', { token: emp1Token });
    assert.strictEqual(cfgRes.status, 200);
    assert.ok(cfgRes.body.data.workflows.length >= 3);
  });

  it('prevents deleting default Test Scenarios (400) and blocks employees from Project Configuration writes (403)', async () => {
    const defScenario = await TestScenario.findOne({ isDefault: true });
    const empWrite = await apiCall('/api/v1/projects/config', {
      method: 'PUT',
      token: emp1Token,
      body: { companies: ['Hack Corp'] },
    });
    assert.strictEqual(empWrite.status, 403);

    const delDefault = await apiCall(`/api/v1/test-scenarios/${defScenario._id}`, {
      method: 'DELETE',
      token: saToken,
    });
    assert.strictEqual(delDefault.status, 400);
  });

  it('enforces strict workflow transitions (blocks employee moving active -> done, allows active -> qa_round)', async () => {
    const blockedMove = await apiCall(`/api/v1/tasks/${taskId}/status`, {
      method: 'PATCH',
      token: emp1Token,
      body: { status: 'done' },
    });
    assert.strictEqual(blockedMove.status, 403);

    const allowedMove = await apiCall(`/api/v1/tasks/${taskId}/status`, {
      method: 'PATCH',
      token: emp1Token,
      body: { status: 'qa_round' },
    });
    assert.strictEqual(allowedMove.status, 200);

    // Manager can complete qa_round -> done
    const mgrDone = await apiCall(`/api/v1/tasks/${taskId}/status`, {
      method: 'PATCH',
      token: mgrToken,
      body: { status: 'done' },
    });
    assert.strictEqual(mgrDone.status, 200);
  });

  it('scopes issues by project membership (404 outside scope) and enforces one running timer per person', async () => {
    const createRes = await apiCall('/api/v1/issues', {
      method: 'POST',
      token: emp1Token,
      body: {
        title: 'Button alignment off at 360px',
        project: strictProjectId,
        issueType: 'bug',
        severity: 'high',
        linkedTask: taskId,
      },
    });
    assert.strictEqual(createRes.status, 201);
    issueId = createRes.body.data._id;
    created.issues.push(issueId);

    // Employee 2 (not a member of strictProject) gets 404
    const outsiderGet = await apiCall(`/api/v1/issues/${issueId}`, { token: emp2Token });
    assert.strictEqual(outsiderGet.status, 404);

    // Start timer -> 201, second start -> 409, stop -> 200 & TimeEntry created
    const t1 = await apiCall(`/api/v1/issues/${issueId}/timer/start`, { method: 'POST', token: emp1Token });
    assert.strictEqual(t1.status, 201);
    const t2 = await apiCall(`/api/v1/issues/${issueId}/timer/start`, { method: 'POST', token: emp1Token });
    assert.strictEqual(t2.status, 409);
    const stop = await apiCall(`/api/v1/issues/${issueId}/timer/stop`, { method: 'POST', token: emp1Token });
    assert.strictEqual(stop.status, 200);
    assert.ok(stop.body.data.entry);
  });

  it('enforces Release QA -> Manager approval chain and blocks self-approval (403)', async () => {
    const relRes = await apiCall('/api/v1/releases', {
      method: 'POST',
      token: mgrToken,
      body: {
        project: strictProjectId,
        version: `1.0.${Date.now() % 1000}`,
        platform: 'web',
        releaseType: 'minor',
        description: 'Initial strict release',
      },
    });
    assert.strictEqual(relRes.status, 201);
    releaseId = relRes.body.data._id;
    created.releases.push(releaseId);
    assert.ok(relRes.body.data.checklist.length >= 21);

    // Cannot approve before QA passes
    const earlyApprove = await apiCall(`/api/v1/releases/${releaseId}/approve`, {
      method: 'POST',
      token: saToken,
      body: { decision: 'approved' },
    });
    assert.strictEqual(earlyApprove.status, 400);

    // QA passes
    const qaPass = await apiCall(`/api/v1/releases/${releaseId}/qa`, {
      method: 'PUT',
      token: mgrToken,
      body: { qaStatus: 'passed' },
    });
    assert.strictEqual(qaPass.status, 200);

    // Creator (mgrToken) cannot self-approve
    const selfApprove = await apiCall(`/api/v1/releases/${releaseId}/approve`, {
      method: 'POST',
      token: mgrToken,
      body: { decision: 'approved' },
    });
    assert.strictEqual(selfApprove.status, 403);

    // Super Admin approves, then mark released
    const saApprove = await apiCall(`/api/v1/releases/${releaseId}/approve`, {
      method: 'POST',
      token: saToken,
      body: { decision: 'approved' },
    });
    assert.strictEqual(saApprove.status, 200);

    const markRel = await apiCall(`/api/v1/releases/${releaseId}/status`, {
      method: 'PATCH',
      token: saToken,
      body: { releaseStatus: 'released' },
    });
    assert.strictEqual(markRel.status, 200);
    assert.strictEqual(markRel.body.data.releaseStatus, 'released');
  });

  it('hides budgets from HR/Employee on Project Dashboard and hides small workload groups (<3)', async () => {
    const empDash = await apiCall('/api/v1/projects/dashboard', { token: emp1Token });
    assert.strictEqual(empDash.status, 200);
    assert.strictEqual(empDash.body.data.canViewBudget, false);
    assert.ok(empDash.body.data.projects.every((p) => p.budgetHidden === true && p.budget === null));
    assert.strictEqual(empDash.body.data.workload.length, 0);

    const hrDash = await apiCall('/api/v1/projects/dashboard', { token: hrToken });
    assert.strictEqual(hrDash.status, 200);
    assert.strictEqual(hrDash.body.data.canViewBudget, false);
  });

  it('blocks employee editing/moving/deleting another task, blocks manager editing unmanaged project, and tests free mode', async () => {
    // Free project task assigned to emp2
    const freeTask = await Task.create({
      title: 'Free mode task',
      project: otherProjectId,
      assignees: [emp2._id],
      reporter: mgr2Emp._id,
      status: 'active',
    });
    created.tasks.push(freeTask._id);

    // emp1 cannot edit, move, or delete emp2's task
    const moveOther = await apiCall(`/api/v1/tasks/${freeTask._id}/status`, {
      method: 'PATCH',
      token: emp1Token,
      body: { status: 'done' },
    });
    assert.ok([403, 404].includes(moveOther.status));

    const delOther = await apiCall(`/api/v1/tasks/${freeTask._id}`, {
      method: 'DELETE',
      token: emp1Token,
    });
    assert.strictEqual(delOther.status, 403);

    // emp2 CAN move active -> done in free mode
    const freeMove = await apiCall(`/api/v1/tasks/${freeTask._id}/status`, {
      method: 'PATCH',
      token: emp2Token,
      body: { status: 'done' },
    });
    assert.strictEqual(freeMove.status, 200);

    // mgr1 cannot edit otherProjectId managed by mgr2
    const mgrEditOther = await apiCall(`/api/v1/projects/${otherProjectId}`, {
      method: 'PUT',
      token: mgrToken,
      body: { name: 'Hijacked' },
    });
    assert.ok([403, 404].includes(mgrEditOther.status));
  });

  it('writes AuditLog on attendance and approval exports and blocks unauthorized route access', async () => {
    // Employee blocked from route-level guarded endpoints
    const empRep = await apiCall('/api/v1/attendance/reports/monthly-register', { token: emp1Token });
    assert.strictEqual(empRep.status, 403);
    const empDash = await apiCall('/api/v1/hrms/dashboard/status-summary', { token: emp1Token });
    assert.strictEqual(empDash.status, 403);

    // Export approvals writes AuditLog
    const expApp = await apiCall('/api/v1/approvals/export', { token: saToken });
    assert.strictEqual(expApp.status, 200);
    const appAudit = await AuditLog.findOne({ action: 'EXPORT', entity: 'ApprovalRequest' }).sort({ createdAt: -1 });
    assert.ok(appAudit, 'Approval export must write AuditLog');

    // Export attendance writes AuditLog
    const expAtt = await apiCall(`/api/v1/attendance/export?employeeId=${emp1._id}&year=2026&month=11&format=csv`, {
      token: saToken,
    });
    assert.strictEqual(expAtt.status, 200);
    const attAudit = await AuditLog.findOne({ action: 'EXPORT', entity: 'Attendance' }).sort({ createdAt: -1 });
    assert.ok(attAudit, 'Attendance export must write AuditLog');
  });
});
