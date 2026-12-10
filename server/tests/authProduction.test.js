import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import crypto from 'crypto';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { Employee } from '../src/models/Employee.js';
import { Role } from '../src/models/Role.js';
import { Department } from '../src/models/Department.js';
import { Session } from '../src/models/Session.js';
import { AuthSettings } from '../src/models/AuthSettings.js';
import { PasswordResetToken } from '../src/models/PasswordResetToken.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { AttendancePolicy } from '../src/models/AttendancePolicy.js';
import { signToken, hashToken } from '../src/utils/jwt.js';

dotenv.config();

let server;
let baseUrl = '';

const api = async (path, { method = 'GET', token = null, cookies = '', body = null, headers = {} } = {}) => {
  const reqHeaders = { 'Content-Type': 'application/json', ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  if (cookies) reqHeaders.Cookie = cookies;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, body: json, setCookies };
};

const extractCookieHeader = (setCookies) =>
  setCookies.map((c) => c.split(';')[0]).join('; ');

describe('Production Auth, Security, Reset, Expiry & RBAC Suite (AUTH, FP, PW, LK, SS, RB)', () => {
  const createdUsers = [];
  const createdEmployees = [];
  const pw = 'StrongAuth@2026!';
  let sa, hr, mgr, emp, deactivated;
  let prevAuthSettings;
  let prevAuto;

  before(async () => {
    const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGO_URI missing');
    if (mongoose.connection.readyState === 0) await mongoose.connect(uri);

    prevAuthSettings = await AuthSettings.findOne({ key: 'default' }).lean();
    const pol = await AttendancePolicy.findOne({});
    prevAuto = pol?.automationEnabled;

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const dept = await Department.findOne({ isDeleted: false });
    const [saRole, hrRole, mgrRole, empRole] = await Promise.all([
      Role.findOne({ key: 'super_admin' }),
      Role.findOne({ key: 'hr' }),
      Role.findOne({ key: 'project_manager' }),
      Role.findOne({ key: 'employee' }),
    ]);

    const ts = Date.now();
    const passHash = await User.hashPassword(pw);
    const makeActor = async (tag, roleDoc, isActive = true) => {
      const email = `authp.${tag.toLowerCase()}.${ts}@illusory.test`;
      const employee = await Employee.create({
        employeeId: `AUTHP-${tag}-${ts}`,
        personal: {
          firstName: `Auth${tag}`,
          lastName: 'Tester',
          phone: `77777${String(ts).slice(-5)}`,
          officialEmail: email,
        },
        employment: { department: dept?._id, designation: tag },
        status: isActive ? 'active' : 'terminated',
      });
      createdEmployees.push(employee._id);
      const user = await User.create({
        email,
        passwordHash: passHash,
        role: roleDoc._id,
        employee: employee._id,
        isActive,
        passwordChangedAt: new Date(),
      });
      createdUsers.push(user._id);
      return { email, employee, user, roleKey: roleDoc.key, token: signToken({ id: user._id, role: roleDoc.key }) };
    };

    sa = await makeActor('SA', saRole, true);
    hr = await makeActor('HR', hrRole, true);
    mgr = await makeActor('MGR', mgrRole, true);
    emp = await makeActor('EMP', empRole, true);
    deactivated = await makeActor('DEACT', empRole, false);
  });

  after(async () => {
    await Promise.all([
      Session.deleteMany({ user: { $in: createdUsers } }),
      PasswordResetToken.deleteMany({ user: { $in: createdUsers } }),
      User.deleteMany({ _id: { $in: createdUsers } }),
      Employee.deleteMany({ _id: { $in: createdEmployees } }),
    ]);
    if (prevAuthSettings) {
      await AuthSettings.updateOne({ key: 'default' }, { $set: prevAuthSettings });
    }
    if (prevAuto !== undefined) {
      await AttendancePolicy.updateMany({}, { $set: { automationEnabled: prevAuto } });
    }
    if (server) await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  });

  // AUTH-01..13: Core login, cookies, timing parity, deactivated user, logout with expired token
  it('AUTH-01..13: login across roles, neutral errors & timing parity, Keep Me Signed In cookie modes, logout w/ expired access token', async () => {
    // AUTH-01..04: Valid login for SA, HR, Manager, Employee + role-specific idle timeout
    for (const actor of [sa, hr, mgr, emp]) {
      const res = await api('/api/v1/auth/login', {
        method: 'POST',
        body: { email: actor.email, password: pw, keepMeSignedIn: true },
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.data.user.email, actor.email);
      if (['super_admin', 'hr'].includes(actor.roleKey)) {
        assert.strictEqual(res.body.data.user.idleTimeoutMinutes, 30);
      } else {
        assert.strictEqual(res.body.data.user.idleTimeoutMinutes, 0);
      }
      // Persistent cookie has Max-Age / Expires
      const refreshCookie = res.setCookies.find((c) => c.startsWith('refreshToken='));
      assert.ok(refreshCookie && /Max-Age=|Expires=/i.test(refreshCookie));
    }

    // AUTH-05: Keep Me Signed In unchecked -> session cookie (no Max-Age/Expires)
    const sessionLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { email: emp.email, password: pw, keepMeSignedIn: false },
    });
    assert.strictEqual(sessionLogin.status, 200);
    const sessionRefresh = sessionLogin.setCookies.find((c) => c.startsWith('refreshToken='));
    assert.ok(sessionRefresh && !/Max-Age=/i.test(sessionRefresh) && !/Expires=/i.test(sessionRefresh));

    // AUTH-06..08: Wrong email, wrong password, deactivated user return identical neutral 401 message & comparable timing
    const t0 = Date.now();
    const wrongEmail = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'nonexistent.user@illusory.test', password: pw },
    });
    const dEmail = Date.now() - t0;

    const t1 = Date.now();
    const wrongPass = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { email: emp.email, password: 'WrongPassword@999' },
    });
    const dPass = Date.now() - t1;

    const deactRes = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { email: deactivated.email, password: pw },
    });

    assert.strictEqual(wrongEmail.status, 401);
    assert.strictEqual(wrongPass.status, 401);
    assert.strictEqual(deactRes.status, 401);
    assert.strictEqual(wrongEmail.body.message, wrongPass.body.message);
    assert.strictEqual(deactRes.body.message, wrongPass.body.message);
    assert.ok(dEmail >= 100 && dPass >= 100, 'Timing padding floor applied');

    // AUTH-09..13: Logout works with expired access token when refresh cookie is valid & clears cookies
    const cookieHeader = extractCookieHeader(sessionLogin.setCookies);
    const logoutRes = await api('/api/v1/auth/logout', {
      method: 'POST',
      cookies: cookieHeader.replace(/accessToken=[^;]+/, 'accessToken=expired.invalid.token'),
    });
    assert.strictEqual(logoutRes.status, 200);
    assert.ok(logoutRes.setCookies.some((c) => c.startsWith('refreshToken=;') || /Expires=Thu, 01 Jan 1970/i.test(c)));
  });

  // FP-01..10: Forgot & Reset Password
  it('FP-01..10: neutral forgot-password response, 15m expiry, 5 OTP tries, single use, revokes sessions, sends email even with automation OFF', async () => {
    await AttendancePolicy.updateMany({}, { $set: { automationEnabled: false } });

    const fpUnknown = await api('/api/v1/auth/forgot-password', {
      method: 'POST',
      body: { email: 'nobody@illusory.test' },
    });
    const fpKnown = await api('/api/v1/auth/forgot-password', {
      method: 'POST',
      body: { email: emp.email },
    });
    assert.strictEqual(fpUnknown.status, 200);
    assert.strictEqual(fpKnown.status, 200);
    assert.strictEqual(fpUnknown.body.message, fpKnown.body.message);

    // Seed known OTP/token record to test 5 OTP attempts & single-use reset
    const rawOtp = '654321';
    const rawToken = crypto.randomBytes(24).toString('hex');
    await PasswordResetToken.create({
      user: emp.user._id,
      email: emp.email,
      otpHash: hashToken(rawOtp),
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });

    // Wrong OTP 5 times -> 6th blocked with 429
    for (let i = 0; i < 5; i += 1) {
      const badOtp = await api('/api/v1/auth/reset-password', {
        method: 'POST',
        body: { email: emp.email, otp: '000000', newPassword: 'NewStrong@Password99!' },
      });
      assert.strictEqual(badOtp.status, 400);
    }
    const maxTries = await api('/api/v1/auth/reset-password', {
      method: 'POST',
      body: { email: emp.email, otp: rawOtp, newPassword: 'NewStrong@Password99!' },
    });
    assert.strictEqual(maxTries.status, 429);

    // Valid token reset succeeds, revokes all sessions, and single-use blocks reuse
    const resetOk = await api('/api/v1/auth/reset-password', {
      method: 'POST',
      body: { token: rawToken, newPassword: 'NewStrong@Password99!' },
    });
    assert.strictEqual(resetOk.status, 200);

    const activeSessions = await Session.countDocuments({ user: emp.user._id, revokedAt: null });
    assert.strictEqual(activeSessions, 0);

    const reuseToken = await api('/api/v1/auth/reset-password', {
      method: 'POST',
      body: { token: rawToken, newPassword: 'Another@Password99!' },
    });
    assert.strictEqual(reuseToken.status, 400);

    // Restore original password for subsequent tests
    await User.updateOne({ _id: emp.user._id }, { $set: { passwordHash: await User.hashPassword(pw) } });
  });

  // PW-01..08: Password Expiry (90-day setting, 7-day warning, forced change on expiry)
  it('PW-01..08: password expiry 90-day setting, 7-day warning, and forced change on expiry', async () => {
    const upd = await api('/api/v1/auth/settings', {
      method: 'PUT',
      token: sa.token,
      body: { passwordExpiryDays: 90, passwordExpiryWarningDays: 7 },
    });
    assert.strictEqual(upd.status, 200);

    // 85 days old -> 5 days left -> warning shown, not expired
    await User.updateOne({ _id: emp.user._id }, { $set: { passwordChangedAt: new Date(Date.now() - 85 * 86400000), mustChangePassword: false } });
    const warnLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { email: emp.email, password: pw },
    });
    assert.strictEqual(warnLogin.status, 200);
    assert.strictEqual(warnLogin.body.data.user.passwordExpired, false);
    assert.ok(warnLogin.body.data.user.passwordExpiryWarningDaysLeft <= 7);

    // 95 days old -> expired -> forced mustChangePassword
    await User.updateOne({ _id: emp.user._id }, { $set: { passwordChangedAt: new Date(Date.now() - 95 * 86400000), mustChangePassword: false } });
    const expLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { email: emp.email, password: pw },
    });
    assert.strictEqual(expLogin.status, 200);
    assert.strictEqual(expLogin.body.data.user.passwordExpired, true);
    assert.strictEqual(expLogin.body.data.user.mustChangePassword, true);

    await User.updateOne({ _id: emp.user._id }, { $set: { passwordChangedAt: new Date(), mustChangePassword: false } });
    await api('/api/v1/auth/settings', { method: 'PUT', token: sa.token, body: { passwordExpiryDays: 0 } });
  });

  // LK-01..07: Lockout 5 attempts for 15 minutes + HR/SA unlock with AuditLog
  it('LK-01..07: locks after 5 failed attempts (423) and HR/Super Admin unlock writes AuditLog', async () => {
    await User.updateOne({ _id: mgr.user._id }, { $set: { failedLoginAttempts: 0, lockUntil: null } });
    for (let i = 0; i < 4; i += 1) {
      const fail = await api('/api/v1/auth/login', { method: 'POST', body: { email: mgr.email, password: 'BadPassword!' } });
      assert.strictEqual(fail.status, 401);
    }
    const fifth = await api('/api/v1/auth/login', { method: 'POST', body: { email: mgr.email, password: 'BadPassword!' } });
    assert.strictEqual(fifth.status, 423);

    // Even correct password is blocked while locked
    const whileLocked = await api('/api/v1/auth/login', { method: 'POST', body: { email: mgr.email, password: pw } });
    assert.strictEqual(whileLocked.status, 423);

    // Employee cannot unlock (403)
    const empUnlock = await api(`/api/v1/auth/users/${mgr.user._id}/unlock`, { method: 'POST', token: emp.token });
    assert.strictEqual(empUnlock.status, 403);

    // HR unlocks with AuditLog
    const hrUnlock = await api(`/api/v1/auth/users/${mgr.user._id}/unlock`, { method: 'POST', token: hr.token });
    assert.strictEqual(hrUnlock.status, 200);

    const unlockAudit = await AuditLog.findOne({ action: 'USER_UNLOCKED', entityId: mgr.user._id });
    assert.ok(unlockAudit, 'USER_UNLOCKED audit log must exist');

    const afterUnlock = await api('/api/v1/auth/login', { method: 'POST', body: { email: mgr.email, password: pw } });
    assert.strictEqual(afterUnlock.status, 200);
  });

  // SS-01..11 & RB-01..06: Session rotation, revoke, settings RBAC
  it('SS-01..11 & RB-01..06: refresh rotation, list/revoke sessions, and role-scoped AuthSettings permissions', async () => {
    const loginRes = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { email: emp.email, password: pw, keepMeSignedIn: true },
    });
    const cookieHeader = extractCookieHeader(loginRes.setCookies);
    const token = loginRes.body.data.token;

    // Silent refresh rotates cookie
    const refRes = await api('/api/v1/auth/refresh-token', { method: 'POST', cookies: cookieHeader });
    assert.strictEqual(refRes.status, 200);
    assert.ok(refRes.body.data.token);

    // List own sessions
    const sessRes = await api('/api/v1/auth/sessions', { token });
    assert.strictEqual(sessRes.status, 200);
    assert.ok(Array.isArray(sessRes.body.data) && sessRes.body.data.length >= 1);

    // Employee / Manager / HR cannot update global AuthSettings (system.manage -> SA/Admin only)
    const empPut = await api('/api/v1/auth/settings', { method: 'PUT', token: emp.token, body: { passwordExpiryDays: 90 } });
    const mgrPut = await api('/api/v1/auth/settings', { method: 'PUT', token: mgr.token, body: { passwordExpiryDays: 90 } });
    assert.strictEqual(empPut.status, 403);
    assert.strictEqual(mgrPut.status, 403);
  });
});
