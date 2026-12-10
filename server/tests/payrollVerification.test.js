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
import { SalaryStructure } from '../src/models/SalaryStructure.js';
import { EmployeeSalary } from '../src/models/EmployeeSalary.js';
import { PayrollRun } from '../src/models/PayrollRun.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { signToken } from '../src/utils/jwt.js';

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
  return { status: res.status, data: json, raw: text, headers: res.headers };
};

describe('Payroll Module Verification Suite', () => {
  const cleanup = { employees: [], users: [], departments: [], structures: [], salaries: [], runs: [] };
  let saToken, emp1Token, emp2Token;
  let emp1, emp2, dept;
  let runId;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
    }

    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const [saRole, empRole] = await Promise.all([
      Role.findOne({ key: 'super_admin' }),
      Role.findOne({ key: 'employee' }),
    ]);

    const suffix = Date.now().toString().slice(-6);
    dept = await Department.create({ name: `PR Dept ${suffix}`, code: `PRD_${suffix}` });
    cleanup.departments.push(dept._id);
    const passwordHash = await User.hashPassword('TestPassword@123!');

    const mk = async (code, roleDoc) => {
      const emp = await Employee.create({
        employeeId: `PRV-${code}-${suffix}`,
        personal: { firstName: code, lastName: 'Payroll', phone: '9888822222', officialEmail: `prv.${code.toLowerCase()}.${suffix}@illusory.test` },
        employment: { department: dept._id, designation: 'Engineer' },
        status: 'active',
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
      return { emp, token: signToken({ id: user._id, role: roleDoc.key }) };
    };

    ({ token: saToken } = await mk('SA', saRole));
    ({ emp: emp1, token: emp1Token } = await mk('E1', empRole));
    ({ emp: emp2, token: emp2Token } = await mk('E2', empRole));
  });

  after(async () => {
    if (cleanup.runs.length) await PayrollRun.deleteMany({ _id: { $in: cleanup.runs } });
    if (cleanup.salaries.length) await EmployeeSalary.deleteMany({ _id: { $in: cleanup.salaries } });
    if (cleanup.structures.length) await SalaryStructure.deleteMany({ _id: { $in: cleanup.structures } });
    if (cleanup.employees.length) await Employee.deleteMany({ _id: { $in: cleanup.employees } });
    if (cleanup.users.length) await User.deleteMany({ _id: { $in: cleanup.users } });
    if (cleanup.departments.length) await Department.deleteMany({ _id: { $in: cleanup.departments } });
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });

  it('1. Employee blocked (403) from salary structures, salary config, and payroll generation', async () => {
    const [r1, r2, r3] = await Promise.all([
      apiCall('/payroll/structures', { token: emp1Token }),
      apiCall(`/payroll/salary/${emp1._id}`, { method: 'PUT', token: emp1Token, body: { basicPaise: 5000000 } }),
      apiCall('/payroll/generate', { method: 'POST', token: emp1Token, body: { employeeId: emp1._id, month: 11, year: 2026 } }),
    ]);
    assert.strictEqual(r1.status, 403);
    assert.strictEqual(r2.status, 403);
    assert.strictEqual(r3.status, 403);
  });

  it('2. Super Admin creates structure, configures salary in integer paise, generates payroll, and prevents duplicate run (409)', async () => {
    const struct = await apiCall('/payroll/structures', {
      method: 'POST',
      token: saToken,
      body: { name: `Standard ${Date.now()}`, basicPaise: 3000000, hraPaise: 1200000, allowancesPaise: 800000, isDemo: true },
    });
    assert.strictEqual(struct.status, 201);
    cleanup.structures.push(struct.data.data._id);

    const sal = await apiCall(`/payroll/salary/${emp1._id}`, {
      method: 'PUT',
      token: saToken,
      body: {
        structure: struct.data.data._id,
        basicPaise: 3000000,
        hraPaise: 1200000,
        allowancesPaise: 800000,
        pfPaise: 180000,
        ptPaise: 20000,
        isDemo: true,
      },
    });
    assert.strictEqual(sal.status, 200);
    cleanup.salaries.push(sal.data.data._id);

    const gen = await apiCall('/payroll/generate', {
      method: 'POST',
      token: saToken,
      body: { employeeId: emp1._id, month: 11, year: 2026, isDemo: true },
    });
    assert.strictEqual(gen.status, 201);
    runId = gen.data.data._id;
    cleanup.runs.push(runId);
    assert.strictEqual(gen.data.data.grossPaise, 5000000);
    assert.strictEqual(gen.data.data.deductionsPaise, 200000);
    assert.strictEqual(gen.data.data.netPaise, 4800000);

    // Duplicate run for same employee + month + year -> 409
    const dup = await apiCall('/payroll/generate', {
      method: 'POST',
      token: saToken,
      body: { employeeId: emp1._id, month: 11, year: 2026 },
    });
    assert.strictEqual(dup.status, 409);
  });

  it('3. Approve payroll, employee views own payslip & downloads PDF, other employee blocked (403)', async () => {
    const appRes = await apiCall(`/payroll/runs/${runId}/approve`, { method: 'PATCH', token: saToken });
    assert.strictEqual(appRes.status, 200);
    assert.strictEqual(appRes.data.data.status, 'approved');

    const mySlips = await apiCall('/payroll/my-payslips', { token: emp1Token });
    assert.strictEqual(mySlips.status, 200);
    assert.strictEqual(mySlips.data.data.length, 1);

    const pdfSelf = await apiCall(`/payroll/payslips/${runId}/pdf`, { token: emp1Token });
    assert.strictEqual(pdfSelf.status, 200);
    assert.ok(pdfSelf.headers.get('content-type')?.includes('application/pdf'));

    const pdfOther = await apiCall(`/payroll/payslips/${runId}/pdf`, { token: emp2Token });
    assert.strictEqual(pdfOther.status, 403);
  });
});
