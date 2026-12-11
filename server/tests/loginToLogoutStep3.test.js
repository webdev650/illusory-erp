import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { default: app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Role } = await import('../src/models/Role.js');
const { Employee } = await import('../src/models/Employee.js');
const { AuthEvent } = await import('../src/models/AuthEvent.js');
const { Session } = await import('../src/models/Session.js');
const { AttendanceLog } = await import('../src/models/AttendanceLog.js');
const { AuditLog } = await import('../src/models/AuditLog.js');

let server;
let baseUrl;
const createdUserIds = [];
const createdEmpIds = [];

async function apiReq(method, urlPath, { cookie, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') : '';
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data, headers: res.headers, cookie: setCookie };
}

test('Step 3: Login-to-Logout, AuthEvent, DayTimeline & Login/Session Report', async (t) => {
  await mongoose.connect(process.env.MONGODB_URI);
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
      resolve();
    });
  });

  const stamp = Date.now();
  const saEmail = `sa.step3.${stamp}@illusory.test`;
  const hrEmail = `hr.step3.${stamp}@illusory.test`;
  const empEmail = `emp.step3.${stamp}@illusory.test`;
  const password = 'TestPassword@123';
  const passwordHash = await bcrypt.hash(password, 10);

  const roles = await Role.find().lean();
  const findRole = (key) =>
    roles.find((r) => r.slug === key || r.code === key || String(r.name).toLowerCase().replace(/\s+/g, '_') === key) ||
    roles.find((r) => String(r.name).toLowerCase().includes(key.replace('_', ' ')));
  const saRole = findRole('super_admin') || roles[0];
  const hrRole = findRole('hr') || roles.find((r) => String(r.name).toLowerCase().includes('hr')) || roles[0];
  const empRole = findRole('employee') || roles[0];

  const saUser = await User.create({ name: 'SA Test', email: saEmail, passwordHash, role: saRole._id, isActive: true, isDemo: true });
  const hrUser = await User.create({ name: 'HR Test', email: hrEmail, passwordHash, role: hrRole._id, isActive: true, isDemo: true });
  const empUser = await User.create({ name: 'Emp Test', email: empEmail, passwordHash, role: empRole._id, isActive: true, isDemo: true });
  createdUserIds.push(saUser._id, hrUser._id, empUser._id);

  const deptId = new mongoose.Types.ObjectId();
  const desigId = new mongoose.Types.ObjectId();
  const saEmp = await Employee.create({ user: saUser._id, employeeId: `TEST-SA-${stamp}`, personal: { firstName: 'SA', lastName: 'Test', phone: '9999999901', officialEmail: saEmail }, employment: { department: deptId, designation: desigId }, isDemo: true });
  const hrEmp = await Employee.create({ user: hrUser._id, employeeId: `TEST-HR-${stamp}`, personal: { firstName: 'HR', lastName: 'Test', phone: '9999999902', officialEmail: hrEmail }, employment: { department: deptId, designation: desigId }, isDemo: true });
  const empEmp = await Employee.create({ user: empUser._id, employeeId: `TEST-EMP-${stamp}`, personal: { firstName: 'Emp', lastName: 'Test', phone: '9999999903', officialEmail: empEmail }, employment: { department: deptId, designation: desigId }, isDemo: true });
  createdEmpIds.push(saEmp._id, hrEmp._id, empEmp._id);

  saUser.employee = saEmp._id; await saUser.save();
  hrUser.employee = hrEmp._id; await hrUser.save();
  empUser.employee = empEmp._id; await empUser.save();

  try {
    await t.test('AuthEvent records failure and success without storing password', async () => {
      const bad = await apiReq('POST', '/auth/login', { body: { email: empEmail, password: 'WrongPassword!' } });
      assert.equal(bad.status, 401);
      const failEv = await AuthEvent.findOne({ email: empEmail, result: 'failure' }).lean();
      assert.ok(failEv, 'Failure AuthEvent should exist');
      assert.equal(failEv.reason, 'invalid_password');
      assert.equal(JSON.stringify(failEv).includes('WrongPassword!'), false);

      const good = await apiReq('POST', '/auth/login', { body: { email: empEmail, password } });
      assert.equal(good.status, 200);
      const okEv = await AuthEvent.findOne({ email: empEmail, result: 'success' }).lean();
      assert.ok(okEv, 'Success AuthEvent should exist');
    });

    await t.test('DayTimeline returns chronological events and LOG_ERROR on past missing clock-out', async () => {
      const loginRes = await apiReq('POST', '/auth/login', { body: { email: empEmail, password } });
      const empCookie = loginRes.cookie;

      const pastDate = '2026-11-10';
      await AttendanceLog.create({
        employee: empEmp._id,
        date: pastDate,
        type: 'in',
        time: new Date(`${pastDate}T04:30:00.000Z`), // 10:00 IST
        source: 'web',
        isDemo: true,
      });

      const tl = await apiReq('GET', `/attendance/day-timeline?employeeId=${empEmp._id}&date=${pastDate}`, { cookie: empCookie });
      assert.equal(tl.status, 200);
      assert.equal(tl.data.data.dayStatus.status, 'LOG_ERROR');
      assert.ok(tl.data.data.events.some((e) => e.kind === 'in'));
    });

    await t.test('Login/Session report hides Super Admin from HR and logs xlsx export audit', async () => {
      await apiReq('POST', '/auth/login', { body: { email: saEmail, password } });
      const hrLogin = await apiReq('POST', '/auth/login', { body: { email: hrEmail, password } });
      const hrCookie = hrLogin.cookie;

      const rep = await apiReq('GET', '/attendance/login-session-report', { cookie: hrCookie });
      assert.equal(rep.status, 200);
      const hasSa = rep.data.data.rows.some((r) => r.EmployeeID === `TEST-SA-${stamp}`);
      assert.equal(hasSa, false, 'HR must not see Super Admin sessions');

      const xlsx = await apiReq('GET', '/attendance/login-session-report?format=xlsx', { cookie: hrCookie });
      assert.equal(xlsx.status, 200);
      const audit = await AuditLog.findOne({ action: 'EXPORT_LOGIN_SESSION_REPORT' }).lean();
      assert.ok(audit, 'AuditLog entry should be created for xlsx export');
    });
  } finally {
    await AuthEvent.deleteMany({ email: { $in: [saEmail, hrEmail, empEmail] } });
    await Session.deleteMany({ user: { $in: createdUserIds } });
    await AttendanceLog.deleteMany({ employee: { $in: createdEmpIds } });
    await AuditLog.deleteMany({ actor: { $in: createdUserIds } });
    await Employee.deleteMany({ _id: { $in: createdEmpIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });
    if (server) server.close();
    await mongoose.disconnect();
  }
});
