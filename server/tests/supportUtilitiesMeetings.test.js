import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import app from '../src/app.js';
import User from '../src/models/User.js';
import Employee from '../src/models/Employee.js';
import Role from '../src/models/Role.js';
import Department from '../src/models/Department.js';
import Holiday from '../src/models/Holiday.js';
import LeaveRequest from '../src/models/LeaveRequest.js';
import LeaveType from '../src/models/LeaveType.js';
import AttendancePolicy from '../src/models/AttendancePolicy.js';
import SupportTicket from '../src/models/SupportTicket.js';
import Announcement from '../src/models/Announcement.js';
import LibraryDocument from '../src/models/LibraryDocument.js';
import CompanyPolicy from '../src/models/CompanyPolicy.js';
import Meeting from '../src/models/Meeting.js';
import MeetingRoom from '../src/models/MeetingRoom.js';
import Project from '../src/models/Project.js';
import Client from '../src/models/Client.js';
import Task from '../src/models/Task.js';
import Notification from '../src/models/Notification.js';
import { signToken } from '../src/utils/jwt.js';
import { createDocumentDownloadToken } from '../src/services/signedUrl.service.js';
import { calculateSlaDueDate } from '../src/services/support.service.js';
import { syncRolePermissionsCatalog, seedSupportUtilitiesSamples } from '../src/services/supportUtilitiesSeed.service.js';

let server;
let baseUrl;

const apiRequest = async (method, urlPath, token, body = null) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
};

const loginUser = async (email, password) => {
  const res = await apiRequest('POST', '/auth/login', null, { email, password });
  assert.strictEqual(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.data)}`);
  return res.data.data.token || res.data.data.accessToken;
};

describe('Support, Utilities & Meetings — Real-API Integration & Security Tests', () => {
  const created = {
    employees: [],
    users: [],
    tickets: [],
    announcements: [],
    documents: [],
    policies: [],
    rooms: [],
    meetings: [],
    projects: [],
    clients: [],
    tasks: [],
    holidays: [],
    leaves: [],
  };

  let saUser, saToken, hrUser, hrToken;
  let empA, userA, tokenA;
  let empB, userB, tokenB;
  let deptA, projectA;
  let prevAutomation = false;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }
    await syncRolePermissionsCatalog();
    await seedSupportUtilitiesSamples();

    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const attPol = await AttendancePolicy.findOne({ isActive: true });
    prevAutomation = Boolean(attPol?.automationEnabled);
    if (attPol && attPol.automationEnabled) {
      attPol.automationEnabled = false;
      await attPol.save();
    }

    const [saRole, hrRole, empRole, dept] = await Promise.all([
      Role.findOne({ key: 'super_admin' }),
      Role.findOne({ key: 'hr' }),
      Role.findOne({ key: 'employee' }),
      Department.findOne({ isDeleted: false }),
    ]);
    deptA = dept;

    saUser = await User.findOne({ role: saRole._id, isActive: true }).populate('role employee');
    hrUser = await User.findOne({ role: hrRole._id, isActive: true }).populate('role employee');

    const suffix = Date.now();
    // Clean up any stale failed SumTest fixtures if present
    await Employee.deleteMany({ 'personal.firstName': 'SumTest' });

    const passHash = await User.hashPassword('TestPass@12345');

    empA = await Employee.create({
      employeeId: `TST-SUMA-${suffix}`,
      status: 'active',
      personal: {
        firstName: 'SumTest',
        lastName: 'Alpha',
        phone: '9999901001',
        officialEmail: `sumtesta.${suffix}@illusorydesignstudios.com`,
        dob: new Date('1995-05-14T00:00:00Z'),
      },
      employment: { department: dept._id, designation: 'UI Designer', dateOfJoining: new Date('2023-03-01T00:00:00Z') },
    });
    created.employees.push(empA._id);

    empB = await Employee.create({
      employeeId: `TST-SUMB-${suffix}`,
      status: 'active',
      personal: {
        firstName: 'SumTest',
        lastName: 'Beta',
        phone: '9999901002',
        officialEmail: `sumtestb.${suffix}@illusorydesignstudios.com`,
      },
      employment: { department: dept._id, designation: 'Developer' },
    });
    created.employees.push(empB._id);

    userA = await User.create({
      email: empA.personal.officialEmail,
      passwordHash: passHash,
      role: empRole._id,
      employee: empA._id,
      isActive: true,
      mustChangePassword: false,
    });
    userB = await User.create({
      email: empB.personal.officialEmail,
      passwordHash: passHash,
      role: empRole._id,
      employee: empB._id,
      isActive: true,
      mustChangePassword: false,
    });
    created.users.push(userA._id, userB._id);

    if (hrUser.mustChangePassword) {
      await User.findByIdAndUpdate(hrUser._id, { $set: { mustChangePassword: false } });
    }

    tokenA = await loginUser(userA.email, 'TestPass@12345');
    tokenB = await loginUser(userB.email, 'TestPass@12345');
    saToken = signToken({ id: saUser._id, role: 'super_admin' });
    hrToken = signToken({ id: hrUser._id, role: 'hr' });

    const testClient = await Client.create({
      name: `SumTestClient-${suffix}`,
      companyName: `SumTestCo-${suffix}`,
      email: `sumclient.${suffix}@example.com`,
      phone: '9999901099',
    });
    created.clients.push(testClient._id);

    projectA = await Project.create({
      name: `SumTest Project ${suffix}`,
      client: testClient._id,
      projectManager: empA._id,
      members: [{ employee: empA._id, roleInProject: 'Lead' }, { employee: empB._id, roleInProject: 'Dev' }],
      status: 'active',
    });
    created.projects.push(projectA._id);
  });

  after(async () => {
    await Promise.all([
      SupportTicket.deleteMany({ _id: { $in: created.tickets } }),
      Announcement.deleteMany({ _id: { $in: created.announcements } }),
      LibraryDocument.deleteMany({ _id: { $in: created.documents } }),
      CompanyPolicy.deleteMany({ _id: { $in: created.policies } }),
      Meeting.deleteMany({ _id: { $in: created.meetings } }),
      MeetingRoom.deleteMany({ _id: { $in: created.rooms } }),
      Task.deleteMany({ _id: { $in: created.tasks } }),
      Project.deleteMany({ _id: { $in: created.projects } }),
      Client.deleteMany({ _id: { $in: created.clients } }),
      Holiday.deleteMany({ _id: { $in: created.holidays } }),
      LeaveRequest.deleteMany({ _id: { $in: created.leaves } }),
      User.deleteMany({ _id: { $in: created.users } }),
      Employee.deleteMany({ _id: { $in: created.employees } }),
      Notification.deleteMany({ user: { $in: created.users } }),
    ]);
    if (prevAutomation) {
      await AttendancePolicy.updateOne({ isActive: true }, { $set: { automationEnabled: true } });
    }
    if (server) server.close();
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });

  it('1. Support Ticket Creation, Atomic Series, Team Routing, Sanitation & Employee Isolation', async () => {
    // Employee A raises an IT ticket with unsafe <script> HTML
    const resIT = await apiRequest('POST', '/support/tickets', tokenA, {
      category: 'IT or access',
      priority: 'high',
      subject: 'VPN access <script>alert(1)</script> broken',
      description: '<p>Need VPN credentials</p><script>evil()</script>',
    });
    assert.strictEqual(resIT.status, 201);
    const itTicket = resIT.data.data;
    created.tickets.push(itTicket._id);

    assert.match(itTicket.ticketNo, /^IDS\/TKT\/\d{2}\/\d{4}$/);
    assert.strictEqual(itTicket.team, 'it_admin');
    assert.strictEqual(itTicket.description.includes('<script>'), false);

    // Employee A raises Confidential Payroll ticket
    const resPay = await apiRequest('POST', '/support/tickets', tokenA, {
      category: 'Payroll or payslip',
      priority: 'normal',
      subject: 'Payslip discrepancy',
      description: 'Check tax line',
    });
    assert.strictEqual(resPay.status, 201);
    created.tickets.push(resPay.data.data._id);
    assert.strictEqual(resPay.data.data.isConfidential, true);
    assert.strictEqual(resPay.data.data.team, 'hr');

    // Super Admin ticket routes ONLY to super_admin; HR must get 404 & never find it in queue/search
    const resSA = await apiRequest('POST', '/support/tickets', saToken, {
      category: 'IT or access',
      priority: 'urgent',
      subject: 'Executive Secret Issue X99',
      description: 'Protected admin request',
    });
    assert.strictEqual(resSA.status, 201);
    const saTicket = resSA.data.data;
    created.tickets.push(saTicket._id);
    assert.strictEqual(saTicket.isSuperAdminTicket, true);
    assert.strictEqual(saTicket.team, 'super_admin');

    const hrReadSA = await apiRequest('GET', `/support/tickets/${saTicket._id}`, hrToken);
    assert.strictEqual(hrReadSA.status, 404);

    const hrSearchSA = await apiRequest('GET', '/search?q=Executive%20Secret%20Issue%20X99', hrToken);
    assert.strictEqual((hrSearchSA.data.data.tickets || []).length, 0);

    // Employee B cannot open Employee A's ticket (403)
    const empBOpenA = await apiRequest('GET', `/support/tickets/${itTicket._id}`, tokenB);
    assert.strictEqual(empBOpenA.status, 403);

    // Employee A cannot post internal notes (403)
    const empAInternal = await apiRequest('POST', `/support/tickets/${itTicket._id}/reply`, tokenA, {
      body: 'Trying internal',
      isInternal: true,
    });
    assert.strictEqual(empAInternal.status, 403);

    // HR posts internal note on confidential payroll ticket -> hidden from Employee A!
    const hrInternal = await apiRequest('POST', `/support/tickets/${resPay.data.data._id}/reply`, hrToken, {
      body: 'Secret HR verification note XYZ',
      isInternal: true,
    });
    assert.strictEqual(hrInternal.status, 200);

    const empReadPay = await apiRequest('GET', `/support/tickets/${resPay.data.data._id}`, tokenA);
    assert.strictEqual(empReadPay.status, 200);
    assert.strictEqual(
      (empReadPay.data.data.messages || []).some((m) => m.isInternal || m.body.includes('Secret HR')),
      false
    );
  });

  it('2. Support SLA Holiday Awareness, Automation-OFF Escalation Block, Resolve/Rate/Reopen', async () => {
    // Holiday-aware SLA check
    const hol = await Holiday.create({
      name: 'SumTest Holiday',
      date: new Date('2026-12-10T00:00:00Z'),
      year: 2026,
      type: 'national',
    });
    created.holidays.push(hol._id);
    const dueNoHoliday = await calculateSlaDueDate({
      startDate: new Date('2026-12-09T06:00:00Z'),
      priority: 'normal',
      settings: { slaHours: { normal: 16 }, useWorkingHours: true, workStartHour: 10, workEndHour: 18.75, holidayAware: false },
    });
    const dueWithHoliday = await calculateSlaDueDate({
      startDate: new Date('2026-12-09T06:00:00Z'),
      priority: 'normal',
      settings: { slaHours: { normal: 16 }, useWorkingHours: true, workStartHour: 10, workEndHour: 18.75, holidayAware: true },
    });
    assert.ok(dueWithHoliday > dueNoHoliday, 'Holiday-aware SLA due date should skip holiday and finish later');

    // Automation OFF blocks live SLA escalation while preview succeeds
    const slaLive = await apiRequest('POST', '/support/sla/check', hrToken, {});
    assert.strictEqual(slaLive.status, 200);
    assert.strictEqual(slaLive.data.data.executed, false);
    assert.strictEqual(slaLive.data.data.automationEnabled, false);

    // Resolve -> Rate -> Reopen within 7 days -> Expired reopen (>7 days) blocked
    const tId = created.tickets[0];
    const resolved = await apiRequest('PATCH', `/support/tickets/${tId}/manage`, hrToken, { status: 'resolved' });
    assert.strictEqual(resolved.status, 200);

    const rated = await apiRequest('POST', `/support/tickets/${tId}/rate`, tokenA, {
      rating: 5,
      comment: 'Fast fix!',
    });
    assert.strictEqual(rated.status, 200);
    assert.strictEqual(rated.data.data.satisfaction.rating, 5);

    const reopened = await apiRequest('POST', `/support/tickets/${tId}/reopen`, tokenA, { reason: 'Still seeing glitch' });
    assert.strictEqual(reopened.status, 200);
    assert.strictEqual(reopened.data.data.status, 'reopened');

    // Push resolvedAt 15 days into past and check reopen fails with 400
    await SupportTicket.findByIdAndUpdate(tId, {
      $set: { status: 'resolved', resolvedAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000) },
    });
    const reopenExpired = await apiRequest('POST', `/support/tickets/${tId}/reopen`, tokenA, { reason: 'Too late' });
    assert.strictEqual(reopenExpired.status, 400);
  });

  it('3. Utilities: Announcement Audience, Hidden Read Receipts, Signed URL Expiry, Policy Ack & Day/Month Birthdays', async () => {
    // Selected-employee announcement only for empA (with XSS stripped)
    const annRes = await apiRequest('POST', '/utilities/announcements', hrToken, {
      title: 'Private Update A',
      body: '<p>Hello Alpha</p><script>bad()</script>',
      audience: 'selected',
      selectedEmployees: [empA._id],
      requiresAcknowledgement: true,
    });
    assert.strictEqual(annRes.status, 201);
    const ann = annRes.data.data;
    created.announcements.push(ann._id);
    assert.strictEqual(ann.body.includes('<script>'), false);

    // Employee B should NOT see it & gets 403 trying to mark read
    const listB = await apiRequest('GET', '/utilities/announcements', tokenB);
    assert.strictEqual((listB.data.data.announcements || []).some((a) => String(a._id) === String(ann._id)), false);
    const readByB = await apiRequest('POST', `/utilities/announcements/${ann._id}/read`, tokenB);
    assert.strictEqual(readByB.status, 403);

    // Employee A sees it, marks read + ack, and NEVER sees readReceipts array; HR DOES see readReceipts!
    const ackA = await apiRequest('POST', `/utilities/announcements/${ann._id}/acknowledge`, tokenA);
    assert.strictEqual(ackA.status, 200);
    assert.strictEqual(ackA.data.data.readReceipts, undefined);

    const listHr = await apiRequest('GET', '/utilities/announcements', hrToken);
    const hrAnn = (listHr.data.data.announcements || []).find((a) => String(a._id) === String(ann._id));
    assert.ok(hrAnn && Array.isArray(hrAnn.readReceipts) && hrAnn.readReceipts.length >= 1);

    // Document restriction + short-lived signed link + expiry check
    const restrictedDoc = await LibraryDocument.create({
      title: 'HR Confidential Handbook',
      category: 'handbook',
      currentVersion: 1,
      versions: [{ version: 1, url: 'https://example.com/hr-doc.pdf', fileName: 'hr-doc.pdf' }],
      allowedRoles: ['hr', 'super_admin'],
    });
    created.documents.push(restrictedDoc._id);

    const empSignedReq = await apiRequest('POST', `/utilities/documents/${restrictedDoc._id}/signed-url`, tokenA);
    assert.strictEqual(empSignedReq.status, 403);

    const hrSignedReq = await apiRequest('POST', `/utilities/documents/${restrictedDoc._id}/signed-url`, hrToken);
    assert.strictEqual(hrSignedReq.status, 200);
    const dlOk = await apiRequest('GET', `/utilities/documents/${restrictedDoc._id}/download?token=${encodeURIComponent(hrSignedReq.data.data.token)}`, hrToken);
    assert.strictEqual(dlOk.status, 200);

    // Tampered / Expired token fails with 403/410
    const { token: fakeExpired } = createDocumentDownloadToken({
      documentId: restrictedDoc._id,
      version: 1,
      userId: hrUser._id,
      ttlSeconds: -10,
    });
    const badDl = await apiRequest('GET', `/utilities/documents/${restrictedDoc._id}/download?token=${encodeURIComponent(fakeExpired)}`, hrToken);
    assert.ok([403, 410].includes(badDl.status));

    // Policy acknowledgement & Automation-OFF reminder block
    const pol = await CompanyPolicy.create({
      title: 'SumTest Remote Security',
      code: `POL-TEST-${Date.now()}`,
      version: '1.0',
      summary: 'VPN rules',
      requiresAcknowledgement: true,
    });
    created.policies.push(pol._id);

    const ackPol = await apiRequest('POST', `/utilities/policies/${pol._id}/acknowledge`, tokenA);
    assert.strictEqual(ackPol.status, 200);

    const remBlocked = await apiRequest('POST', `/utilities/policies/${pol._id}/remind`, hrToken, {});
    assert.strictEqual(remBlocked.data.data.executed, false);
    assert.strictEqual(remBlocked.data.data.automationEnabled, false);

    // Calendar returns Day & Month birthdays ONLY (no full year/dob exposed)
    const calRes = await apiRequest('GET', '/utilities/calendar', tokenA);
    assert.strictEqual(calRes.status, 200);
    const empABday = (calRes.data.data.birthdays || []).find((b) => String(b._id) === String(empA._id));
    assert.ok(empABday && empABday.month === 5 && empABday.day === 14);
    assert.strictEqual(empABday.dob, undefined);
  });

  it('4. Meetings: Room Clash, Recurrence, Privacy (Non-Attendee 403/404), Free-Slot Busy-Only, Action Item to Task', async () => {
    const room = await MeetingRoom.create({
      name: `Clash Test Room ${Date.now()}`,
      code: `CLR-${Date.now().toString().slice(-5)}`,
      capacity: 8,
    });
    created.rooms.push(room._id);

    const start1 = new Date('2026-12-15T05:30:00Z'); // 11:00 IST
    const end1 = new Date('2026-12-15T06:30:00Z');   // 12:00 IST

    // Recurring weekly room booking (2 occurrences)
    const mRes = await apiRequest('POST', '/meetings', tokenA, {
      title: 'Weekly Sprint Design Sync',
      startAt: start1.toISOString(),
      endAt: end1.toISOString(),
      locationType: 'room',
      room: room._id,
      project: projectA._id,
      attendeeIds: [empB._id],
      recurrence: { frequency: 'weekly', interval: 1, count: 2 },
    });
    assert.strictEqual(mRes.status, 201);
    assert.strictEqual(mRes.data.data.count, 2);
    const firstMeeting = mRes.data.data.meetings[0];
    for (const m of mRes.data.data.meetings) created.meetings.push(m._id);

    // Overlapping room booking MUST return 409 Conflict
    const clashRes = await apiRequest('POST', '/meetings', tokenB, {
      title: 'Conflicting Standup',
      startAt: '2026-12-15T06:00:00Z',
      endAt: '2026-12-15T07:00:00Z',
      locationType: 'room',
      room: room._id,
    });
    assert.strictEqual(clashRes.status, 409);

    // Employee B responds Accepted, HR (non-attendee) gets 403 opening meeting details
    const rsvpB = await apiRequest('PATCH', `/meetings/${firstMeeting._id}/respond`, tokenB, { status: 'accepted' });
    assert.strictEqual(rsvpB.status, 200);
    const hrOpenMeeting = await apiRequest('GET', `/meetings/${firstMeeting._id}`, hrToken);
    assert.strictEqual(hrOpenMeeting.status, 403);

    // Super Admin meeting hidden with 404 from Employee A
    const saMeetingRes = await apiRequest('POST', '/meetings', saToken, {
      title: 'Board Confidential Review',
      startAt: '2026-12-16T05:30:00Z',
      endAt: '2026-12-16T06:30:00Z',
      locationType: 'online',
    });
    assert.strictEqual(saMeetingRes.status, 201);
    const saMeetingId = saMeetingRes.data.data._id;
    created.meetings.push(saMeetingId);
    const empReadSaMeeting = await apiRequest('GET', `/meetings/${saMeetingId}`, tokenA);
    assert.strictEqual(empReadSaMeeting.status, 404);

    // Approved leave marks entire day 'busy' with ZERO reason leaked
    const lt = await LeaveType.findOne({ isActive: true });
    if (lt) {
      const leave = await LeaveRequest.create({
        employee: empB._id,
        leaveType: lt._id,
        fromDate: new Date('2026-12-18T00:00:00Z'),
        toDate: new Date('2026-12-18T23:59:59Z'),
        days: 1,
        reason: 'Private medical surgery reason',
        status: 'approved',
      });
      created.leaves.push(leave._id);

      const slotsRes = await apiRequest('GET', `/meetings/free-slots?employeeIds=${empB._id}&date=2026-12-18`, tokenA);
      assert.strictEqual(slotsRes.status, 200);
      assert.strictEqual(JSON.stringify(slotsRes.data.data).includes('medical surgery'), false);
      assert.strictEqual(slotsRes.data.data.busyByEmployee[String(empB._id)][0].status, 'busy');
    }

    // Add Action Item & Convert directly into Project Task
    const addActRes = await apiRequest('PATCH', `/meetings/${firstMeeting._id}/minutes`, tokenA, {
      minutes: '<p>Approved wireframes</p>',
      actionItems: [{ title: 'Export Figma Icons', assignee: empB._id }],
    });
    assert.strictEqual(addActRes.status, 200);
    const itemId = addActRes.data.data.actionItems[0]._id;

    const taskRes = await apiRequest('POST', `/meetings/${firstMeeting._id}/action-items/${itemId}/create-task`, tokenA, {});
    assert.strictEqual(taskRes.status, 201);
    const createdTask = taskRes.data.data.task;
    created.tasks.push(createdTask._id);
    assert.strictEqual(createdTask.title, 'Export Figma Icons');
    assert.strictEqual(String(createdTask.project), String(projectA._id));
  });
});
