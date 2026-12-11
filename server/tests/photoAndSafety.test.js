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
const { SafetyInfo } = await import('../src/models/SafetyInfo.js');
const { AccessLog } = await import('../src/models/AccessLog.js');
const { Session } = await import('../src/models/Session.js');

let server;
let baseUrl;
const createdUsers = [];
const createdEmps = [];

async function apiReq(method, urlPath, { cookie, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') : '';
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, cookie: setCookie };
}

test('Profile Photo & My Safety Information Suite', async (t) => {
  await mongoose.connect(process.env.MONGODB_URI);
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
      resolve();
    });
  });

  const stamp = Date.now();
  const password = 'TestPassword@123';
  const passwordHash = await bcrypt.hash(password, 10);
  const roles = await Role.find().lean();
  const findRole = (key) =>
    roles.find((r) => r.slug === key || r.code === key || String(r.name).toLowerCase().replace(/\s+/g, '_') === key) ||
    roles.find((r) => String(r.name).toLowerCase().includes(key.replace('_', ' ')));

  const saRole = roles.find((r) => /super.?admin/i.test(r.slug || r.code || r.name)) || roles[0];
  const hrRole = roles.find((r) => /\bhr\b/i.test(r.slug || r.code || r.name)) || roles[1] || roles[0];
  const mgrRole = roles.find((r) => /manager/i.test(r.slug || r.code || r.name)) || roles[2] || roles[0];
  const empRole = roles.find((r) => /employee/i.test(r.slug || r.code || r.name)) || roles[roles.length - 1];

  const saEmail = `sa.ps.${stamp}@illusory.test`;
  const hrEmail = `hr.ps.${stamp}@illusory.test`;
  const mgrEmail = `mgr.ps.${stamp}@illusory.test`;
  const empEmail = `emp.ps.${stamp}@illusory.test`;

  const saUser = await User.create({ name: 'SA PS', email: saEmail, passwordHash, role: saRole._id, isActive: true, isDemo: true });
  const hrUser = await User.create({ name: 'HR PS', email: hrEmail, passwordHash, role: hrRole._id, isActive: true, isDemo: true });
  const mgrUser = await User.create({ name: 'Mgr PS', email: mgrEmail, passwordHash, role: mgrRole._id, isActive: true, isDemo: true });
  const empUser = await User.create({ name: 'Emp PS', email: empEmail, passwordHash, role: empRole._id, isActive: true, isDemo: true });
  createdUsers.push(saUser._id, hrUser._id, mgrUser._id, empUser._id);

  const deptId = new mongoose.Types.ObjectId();
  const desigId = new mongoose.Types.ObjectId();
  const saEmp = await Employee.create({ user: saUser._id, employeeId: `PS-SA-${stamp}`, personal: { firstName: 'SA', lastName: 'PS', phone: '9999900001', officialEmail: saEmail }, employment: { department: deptId, designation: desigId }, isDemo: true });
  const hrEmp = await Employee.create({ user: hrUser._id, employeeId: `PS-HR-${stamp}`, personal: { firstName: 'HR', lastName: 'PS', phone: '9999900002', officialEmail: hrEmail }, employment: { department: deptId, designation: desigId }, isDemo: true });
  const mgrEmp = await Employee.create({ user: mgrUser._id, employeeId: `PS-MGR-${stamp}`, personal: { firstName: 'Mgr', lastName: 'PS', phone: '9999900003', officialEmail: mgrEmail }, employment: { department: deptId, designation: desigId }, isDemo: true });
  const empEmp = await Employee.create({ user: empUser._id, employeeId: `PS-EMP-${stamp}`, personal: { firstName: 'Emp', lastName: 'PS', phone: '9999900004', officialEmail: empEmail }, employment: { department: deptId, designation: desigId, reportingManager: mgrEmp._id }, reportingManager: mgrEmp._id, isDemo: true });
  createdEmps.push(saEmp._id, hrEmp._id, mgrEmp._id, empEmp._id);

  saUser.employee = saEmp._id; await saUser.save();
  hrUser.employee = hrEmp._id; await hrUser.save();
  mgrUser.employee = mgrEmp._id; await mgrUser.save();
  empUser.employee = empEmp._id; await empUser.save();

  try {
    const empLogin = await apiReq('POST', '/auth/login', { body: { email: empEmail, password } });
    const hrLogin = await apiReq('POST', '/auth/login', { body: { email: hrEmail, password } });
    const mgrLogin = await apiReq('POST', '/auth/login', { body: { email: mgrEmail, password } });
    const saLogin = await apiReq('POST', '/auth/login', { body: { email: saEmail, password } });

    await t.test('SafetyInfo: employee CRUD, encryption at rest, 404 for HR/Manager, SA reveal + AccessLog', async () => {
      const saveRes = await apiReq('PUT', '/safety-info/my', {
        cookie: empLogin.cookie,
        body: {
          fields: { allergies: 'Peanuts', doctorPhone: '9876543210' },
          consentAccepted: true,
          emergencyCard: { enabled: true, sharedFields: ['allergies'] },
        },
      });
      assert.equal(saveRes.status, 200);

      // Encryption at rest: raw doc must NOT contain plaintext "Peanuts"
      const rawDoc = await SafetyInfo.findOne({ employee: empEmp._id }).lean();
      assert.ok(rawDoc);
      assert.equal(JSON.stringify(rawDoc).includes('Peanuts'), false);

      // HR and Manager get 404 on reveal
      const hrReveal = await apiReq('POST', `/safety-info/${empEmp._id}/reveal`, {
        cookie: hrLogin.cookie,
        body: { reason: 'curiosity', password },
      });
      assert.equal(hrReveal.status, 404);

      const mgrReveal = await apiReq('POST', `/safety-info/${empEmp._id}/reveal`, {
        cookie: mgrLogin.cookie,
        body: { reason: 'curiosity', password },
      });
      assert.equal(mgrReveal.status, 404);

      // Super Admin reveal requires reason + password and writes AccessLog
      const saReveal = await apiReq('POST', `/safety-info/${empEmp._id}/reveal`, {
        cookie: saLogin.cookie,
        body: { reason: 'Medical emergency', password },
      });
      assert.equal(saReveal.status, 200);
      assert.equal(saReveal.data.data.fields.allergies, 'Peanuts');

      const logsRes = await apiReq('GET', '/safety-info/my/access-logs', { cookie: empLogin.cookie });
      assert.equal(logsRes.status, 200);
      assert.ok(logsRes.data.data.some((l) => l.reason === 'Medical emergency'));

      // Manager emergency card shares ONLY chosen fields ('allergies', not 'doctorPhone')
      const cardRes = await apiReq('GET', `/safety-info/${empEmp._id}/emergency-card`, { cookie: mgrLogin.cookie });
      assert.equal(cardRes.status, 200);
      assert.equal(cardRes.data.data.fields.allergies, 'Peanuts');
      assert.equal(cardRes.data.data.fields.doctorPhone, undefined);

      // Delete removes data
      const delRes = await apiReq('DELETE', '/safety-info/my', { cookie: empLogin.cookie });
      assert.equal(delRes.status, 200);
      const afterDel = await SafetyInfo.findOne({ employee: empEmp._id }).lean();
      assert.equal(afterDel, null);
    });
  } finally {
    await SafetyInfo.deleteMany({ employee: { $in: createdEmps } });
    await AccessLog.deleteMany({ subject: { $in: createdEmps } });
    await Session.deleteMany({ user: { $in: createdUsers } });
    await Employee.deleteMany({ _id: { $in: createdEmps } });
    await User.deleteMany({ _id: { $in: createdUsers } });
    if (server) server.close();
    await mongoose.disconnect();
  }
});
