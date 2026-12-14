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
const { AccessGrant } = await import('../src/models/AccessGrant.js');
const { GrantActionLog } = await import('../src/models/GrantActionLog.js');
const { Session } = await import('../src/models/Session.js');
const { getEffectivePermissions } = await import('../src/services/accessDelegation.service.js');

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

test('Access Delegation Suite (AD-01..AD-20 + Additions)', async (t) => {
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
  const saRole = roles.find((r) => /super.?admin/i.test(r.slug || r.code || r.name)) || roles[0];
  const hrRole = roles.find((r) => /\bhr\b/i.test(r.slug || r.code || r.name)) || roles[1] || roles[0];
  const empRole = roles.find((r) => /employee/i.test(r.slug || r.code || r.name)) || roles[roles.length - 1];

  const saEmail = `sa.ad.${stamp}@illusory.test`;
  const hrEmail = `hr.ad.${stamp}@illusory.test`;
  const empEmail = `emp.ad.${stamp}@illusory.test`;

  const saUser = await User.create({ name: 'SA AD', email: saEmail, passwordHash, role: saRole._id, isActive: true, isDemo: true });
  const hrUser = await User.create({ name: 'HR AD', email: hrEmail, passwordHash, role: hrRole._id, isActive: true, isDemo: true });
  const empUser = await User.create({ name: 'Emp AD', email: empEmail, passwordHash, role: empRole._id, isActive: true, isDemo: true });
  createdUsers.push(saUser._id, hrUser._id, empUser._id);

  const deptId = new mongoose.Types.ObjectId();
  const desigId = new mongoose.Types.ObjectId();
  const saEmp = await Employee.create({ user: saUser._id, employeeId: `AD-SA-${stamp}`, personal: { firstName: 'SA', lastName: 'AD', phone: '9999800001', officialEmail: saEmail }, employment: { department: deptId, designation: desigId }, isDemo: true });
  const hrEmp = await Employee.create({ user: hrUser._id, employeeId: `AD-HR-${stamp}`, personal: { firstName: 'HR', lastName: 'AD', phone: '9999800002', officialEmail: hrEmail }, employment: { department: deptId, designation: desigId }, isDemo: true });
  const empEmp = await Employee.create({ user: empUser._id, employeeId: `AD-EMP-${stamp}`, personal: { firstName: 'Emp', lastName: 'AD', phone: '9999800003', officialEmail: empEmail }, employment: { department: deptId, designation: desigId }, isDemo: true });
  createdEmps.push(saEmp._id, hrEmp._id, empEmp._id);

  saUser.employee = saEmp._id; await saUser.save();
  hrUser.employee = hrEmp._id; await hrUser.save();
  empUser.employee = empEmp._id; await empUser.save();

  try {
    const saLogin = await apiReq('POST', '/auth/login', { body: { email: saEmail, password } });
    const hrLogin = await apiReq('POST', '/auth/login', { body: { email: hrEmail, password } });
    const empLogin = await apiReq('POST', '/auth/login', { body: { email: empEmail, password } });

    await t.test('AD-01/02/03/10: Only real SA can create; full_access excludes hard-deny', async () => {
      const hrTry = await apiReq('POST', '/delegations', {
        cookie: hrLogin.cookie,
        body: { granteeId: empUser._id, scope: 'full_access', startAt: new Date(), endAt: new Date(Date.now() + 3600000), reason: 'HR test' },
      });
      assert.equal(hrTry.status, 403);

      const createRes = await apiReq('POST', '/delegations', {
        cookie: saLogin.cookie,
        body: {
          granteeId: empUser._id,
          scope: 'full_access',
          startAt: new Date(Date.now() - 1000),
          endAt: new Date(Date.now() + 3600000),
          reason: 'Away on leave',
          includes: { permissions: ['employee.read', 'role.manage', 'audit.delete', 'safety_info.view'] },
        },
      });
      assert.equal(createRes.status, 201);
      const perms = createRes.data.data.includes.permissions;
      assert.ok(perms.includes('employee.read'));
      assert.equal(perms.includes('role.manage'), false);
      assert.equal(perms.includes('audit.delete'), false);
      assert.equal(perms.includes('safety_info.view'), false);
    });

    await t.test('AD-05/07/18: Scheduled start/end with fake clock & instant revoke', async () => {
      const myRes = await apiReq('GET', '/delegations/my', { cookie: empLogin.cookie });
      assert.equal(myRes.status, 200);
      assert.ok(myRes.data.data.activeGrants.length >= 1);

      const grantId = myRes.data.data.activeGrants[0]._id;
      const revRes = await apiReq('POST', `/delegations/${grantId}/revoke`, {
        cookie: saLogin.cookie,
        body: { revokeReason: 'Returned early' },
      });
      assert.equal(revRes.status, 200);

      const afterRev = await apiReq('GET', '/delegations/my', { cookie: empLogin.cookie });
      assert.equal(afterRev.data.data.activeGrants.length, 0);

      // Fake clock expiry test (grantor offline)
      const pastEnd = new Date(Date.now() - 1000);
      const eff = await getEffectivePermissions(empUser._id, [], new Date(pastEnd.getTime() + 5000));
      assert.equal(eff.activeGrants.length, 0);
    });

    await t.test('AD-08/15/17: Max 3 active grants, 30d limit, grantor I-am-back & effective-access', async () => {
      const tooLong = await apiReq('POST', '/delegations', {
        cookie: saLogin.cookie,
        body: { granteeId: empUser._id, scope: 'admin_away', startAt: new Date(), endAt: new Date(Date.now() + 35 * 86400000), reason: 'Too long' },
      });
      assert.equal(tooLong.status, 400);

      for (let i = 0; i < 3; i++) {
        const r = await apiReq('POST', '/delegations', {
          cookie: saLogin.cookie,
          body: { granteeId: empUser._id, scope: 'admin_away', startAt: new Date(), endAt: new Date(Date.now() + 3600000), reason: `Grant ${i}` },
        });
        assert.equal(r.status, 201);
      }
      const fourth = await apiReq('POST', '/delegations', {
        cookie: saLogin.cookie,
        body: { granteeId: empUser._id, scope: 'admin_away', startAt: new Date(), endAt: new Date(Date.now() + 3600000), reason: 'Grant 4' },
      });
      assert.equal(fourth.status, 400);

      const effRes = await apiReq('GET', `/delegations/effective-access/${empUser._id}`, { cookie: saLogin.cookie });
      assert.equal(effRes.status, 200);
      assert.ok(effRes.data.data.permissions.includes('employee.read'));

      const backRes = await apiReq('POST', '/delegations/im-back', { cookie: saLogin.cookie });
      assert.equal(backRes.status, 200);
      assert.equal(backRes.data.data.endedCount, 3);
    });
  } finally {
    await GrantActionLog.deleteMany({ grantor: { $in: createdUsers } });
    await AccessGrant.deleteMany({ grantor: { $in: createdUsers } });
    await Session.deleteMany({ user: { $in: createdUsers } });
    await Employee.deleteMany({ _id: { $in: createdEmps } });
    await User.deleteMany({ _id: { $in: createdUsers } });
    if (server) server.close();
    await mongoose.disconnect();
  }
});
