import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import app from '../src/app.js';
import { toProperCase } from '../src/controllers/menuConfig.controller.js';
import { DEFAULT_ROLE_MENUS } from '../src/models/MenuConfig.js';
import { Shift } from '../src/models/Shift.js';
import { AttendancePolicy } from '../src/models/AttendancePolicy.js';
import { Employee } from '../src/models/Employee.js';
import { User } from '../src/models/User.js';
import { AttendanceLog } from '../src/models/AttendanceLog.js';
import { Attendance } from '../src/models/Attendance.js';
import { ClockInIntent } from '../src/models/ClockInIntent.js';
import { signToken } from '../src/utils/jwt.js';
import {
  checkClockInLateness,
  initiateClockIn,
  submitLateClockIn,
} from '../src/services/clockIn.service.js';
import { ensureDemoTestEmployees } from '../src/services/supportUtilitiesSeed.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

let server;
let baseUrl;

const apiCall = async (method, urlPath, token, body = null) => {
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

describe('Employee Home View & Menu Scoping Tests', () => {
  let demo1Emp, demo1User, demo1Token;
  let demo2Emp, demo2User, demo2Token;
  let hrUser, hrToken;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }
    await ensureDemoTestEmployees();

    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    demo1Emp = await Employee.findOne({ employeeId: 'IDS-DEMO-001' }).lean();
    demo2Emp = await Employee.findOne({ employeeId: 'IDS-DEMO-002' }).lean();
    demo1User = await User.findOne({ employee: demo1Emp._id }).populate('role').lean();
    demo2User = await User.findOne({ employee: demo2Emp._id }).populate('role').lean();
    hrUser = await User.findOne({ email: 'hr@illusorydesignstudios.com' }).populate('role').lean();

    demo1Token = signToken({ id: demo1User._id, role: 'employee' });
    demo2Token = signToken({ id: demo2User._id, role: 'employee' });
    hrToken = signToken({ id: hrUser._id, role: 'hr' });
  });

  after(async () => {
    // Clean any test punch logs created on demo employees today
    if (demo1Emp?._id) {
      await AttendanceLog.deleteMany({ employee: demo1Emp._id });
      await Attendance.deleteMany({ employee: demo1Emp._id });
      await ClockInIntent.deleteMany({ employee: demo1Emp._id });
    }
    if (server) server.close();
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  describe('1. Greeting Proper Case Formatting', () => {
    it('properly converts ALL-CAPS names to Title Case', () => {
      assert.strictEqual(toProperCase('PALLABI'), 'Pallabi');
      assert.strictEqual(toProperCase('TEJASWINI'), 'Tejaswini');
      assert.strictEqual(toProperCase('rahul'), 'Rahul');
      assert.strictEqual(toProperCase('mIHiR'), 'Mihir');
      assert.strictEqual(toProperCase(''), 'Team Member');
      assert.strictEqual(toProperCase(null), 'Team Member');
    });
  });

  describe('2. Menu Scoping by Role', () => {
    const roleMenuMap = Object.fromEntries(DEFAULT_ROLE_MENUS.map((m) => [m.roleKey, m]));

    it('restricts employee role strictly to employee modules and submenus', () => {
      const empConfig = roleMenuMap.employee;
      assert.ok(empConfig, 'Employee menu config must exist');

      const expectedModules = ['home', 'hrms', 'projects', 'support', 'utilities'];
      assert.deepStrictEqual(empConfig.allowedModuleKeys.sort(), expectedModules.sort());

      const forbiddenModules = ['payroll', 'recruitment', 'crm', 'assets', 'travel', 'reports', 'finance', 'configurations'];
      for (const forbidden of forbiddenModules) {
        assert.ok(!empConfig.allowedModuleKeys.includes(forbidden), `Employee must NOT see ${forbidden}`);
      }

      const allowedHrmsSubs = [
        'my-profile', 'attendance-calendar', 'attendance-leave', 'attendance-regularization',
        'attendance-remote-work', 'my-letters', 'my-warnings', 'my-performance', 'company-directory',
      ];
      const actualHrmsSubs = empConfig.allowedSubmenuKeys.hrms || [];
      for (const sub of allowedHrmsSubs) {
        assert.ok(actualHrmsSubs.includes(sub), `Employee must have submenu ${sub}`);
      }

      const tabLabels = (empConfig.topTabs || []).map((t) => t.label);
      assert.deepStrictEqual(tabLabels, ['Home', 'Tasks', 'Meeting(s)']);
    });

    it('grants manager role employee menu plus Approvals tab', () => {
      const mgrConfig = roleMenuMap.manager;
      const tabLabels = (mgrConfig.topTabs || []).map((t) => t.label);
      assert.ok(tabLabels.includes('Approvals'));
      assert.ok((mgrConfig.allowedSubmenuKeys.hrms || []).includes('team-attendance'));
    });

    it('grants HR role HR menu plus Reports tab', () => {
      const hrConfig = roleMenuMap.hr;
      const tabLabels = (hrConfig.topTabs || []).map((t) => t.label);
      assert.ok(hrConfig.allowedModuleKeys.includes('reports'));
      assert.ok(tabLabels.includes('HR'));
      assert.ok(tabLabels.includes('Reports'));
    });

    it('grants Super Admin all modules', () => {
      const adminConfig = roleMenuMap.super_admin;
      assert.ok(adminConfig.allowedModuleKeys.includes('configurations'));
      assert.ok(adminConfig.allowedModuleKeys.includes('payroll'));
    });
  });

  describe('3. Attendance Policy Hours, Cutoffs & Server-Time Frozen Clock-In', () => {
    it('resolves standard studio shift to 07 hr 45 min and enforces remoteWorkAllowed per employee', async () => {
      const res1 = await apiCall('GET', '/hr/attendance/today', demo1Token);
      assert.strictEqual(res1.status, 200);
      assert.strictEqual(res1.data.data.policyHoursFormatted, '07 hr 45 min');
      assert.strictEqual(res1.data.data.remoteWorkAllowed, true);
      assert.ok(res1.data.data.serverTime);

      const res2 = await apiCall('GET', '/hr/attendance/today', demo2Token);
      assert.strictEqual(res2.status, 200);
      assert.strictEqual(res2.data.data.remoteWorkAllowed, false);
    });

    it('evaluates clock-in at 9:44, 9:46, 10:00 as ON-TIME and 10:01 as LATE via service', async () => {
      const cases = [
        { isoIst: '2026-12-08T09:44:00+05:30', expectedLate: false },
        { isoIst: '2026-12-08T09:46:00+05:30', expectedLate: false },
        { isoIst: '2026-12-08T10:00:00+05:30', expectedLate: false },
        { isoIst: '2026-12-08T10:01:00+05:30', expectedLate: true },
      ];
      for (const c of cases) {
        const chk = await checkClockInLateness(demo1Emp._id, new Date(c.isoIst));
        assert.strictEqual(chk.isLate, c.expectedLate, `Expected isLate=${c.expectedLate} at ${c.isoIst}`);
      }
    });

    it('saves frozen first-press timestamp when submitting late clock-in at 10:01 IST', async () => {
      const firstPressUtc = new Date('2026-12-08T10:01:22+05:30');
      await AttendanceLog.deleteMany({ employee: demo1Emp._id, date: '2026-12-08' });
      await ClockInIntent.deleteMany({ employee: demo1Emp._id });

      let thrownErr = null;
      try {
        await initiateClockIn({
          employeeId: demo1Emp._id,
          userId: demo1User._id,
          forceServerTime: firstPressUtc,
        });
      } catch (err) {
        thrownErr = err;
      }
      assert.ok(thrownErr && thrownErr.statusCode === 409 && thrownErr.code === 'LATE_REASON_REQUIRED');
      const { intentId, reasons } = thrownErr.data;
      assert.ok(Array.isArray(reasons) && reasons.length >= 1);

      const saved = await submitLateClockIn({
        intentId,
        reasonKey: reasons[0].key,
        note: 'Bhubaneswar traffic',
        userId: demo1User._id,
      });
      assert.strictEqual(new Date(saved.log.time).getTime(), firstPressUtc.getTime());
    });

    it('has breakPunchingMandatory enabled in default studio policy', async () => {
      const policy = await AttendancePolicy.findOne({ isDefault: true }).lean();
      assert.ok(policy, 'Default AttendancePolicy must exist');
      assert.strictEqual(policy.breakPunchingMandatory, true);
    });
  });

  describe('4. Hidden Module API 403 Guards, Layout Persistence & HR Account Setup', () => {
    it('returns 403 when an employee hits hidden admin/HR/asset/config API endpoints', async () => {
      const hiddenEndpoints = [
        '/hr/dashboard-metrics',
        '/hr/account-setup',
        '/admin/live-activity',
        '/configurations/menu-access',
        '/assets',
      ];
      for (const ep of hiddenEndpoints) {
        const res = await apiCall('GET', ep, demo1Token);
        assert.strictEqual(res.status, 403, `Expected 403 for employee on ${ep}, got ${res.status}`);
      }
    });

    it('persists reordered homeLayout and resets cleanly in MongoDB', async () => {
      const customOrder = ['welcome', 'announcements', 'my_tasks'];
      const putRes = await apiCall('PUT', '/preferences', demo1Token, { homeLayout: customOrder });
      assert.strictEqual(putRes.status, 200);
      assert.deepStrictEqual(putRes.data.data.homeLayout, customOrder);

      const getRes = await apiCall('GET', '/preferences', demo1Token);
      assert.strictEqual(getRes.status, 200);
      assert.deepStrictEqual(getRes.data.data.homeLayout, customOrder);

      const resetRes = await apiCall('POST', '/preferences/reset-layout', demo1Token, {});
      assert.strictEqual(resetRes.status, 200);
      assert.ok(resetRes.data.data.homeLayout.length > 3);
    });

    it('allows HR to view account setup status including real staff & demo testers', async () => {
      const res = await apiCall('GET', '/hr/account-setup', hrToken);
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(res.data.data.rows));
      assert.ok(res.data.data.rows.some((r) => r.employeeId === 'IDS-DEMO-001'));
    });
  });
});
