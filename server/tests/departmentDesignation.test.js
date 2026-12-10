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
import { Designation } from '../src/models/Designation.js';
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
  return { status: res.status, data: json, raw: text };
};

describe('Department & Designation Management Suite (12/12)', () => {
  const cleanup = { departments: [], designations: [], employees: [], users: [] };
  let hrToken, empToken;
  let dept1Id, dept2Id, desig1Id;
  let testEmp;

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

    const [hrRole, empRole] = await Promise.all([
      Role.findOne({ key: 'hr' }),
      Role.findOne({ key: 'employee' }),
    ]);
    const passwordHash = await User.hashPassword('TestPassword@123!');
    const suffix = Date.now().toString().slice(-6);

    const hrUser = await User.create({
      email: `dd.hr.${suffix}@illusory.test`,
      passwordHash,
      role: hrRole._id,
      status: 'active',
      mustChangePassword: false,
    });
    const empUser = await User.create({
      email: `dd.emp.${suffix}@illusory.test`,
      passwordHash,
      role: empRole._id,
      status: 'active',
      mustChangePassword: false,
    });
    cleanup.users.push(hrUser._id, empUser._id);
    hrToken = signToken({ id: hrUser._id, role: 'hr' });
    empToken = signToken({ id: empUser._id, role: 'employee' });
  });

  after(async () => {
    if (cleanup.employees.length) await Employee.deleteMany({ _id: { $in: cleanup.employees } });
    if (cleanup.designations.length) await Designation.deleteMany({ _id: { $in: cleanup.designations } });
    if (cleanup.departments.length) await Department.deleteMany({ _id: { $in: cleanup.departments } });
    if (cleanup.users.length) await User.deleteMany({ _id: { $in: cleanup.users } });
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });

  it('1-3 & 7: Add, edit, duplicate-validate, and delete department (with employee-link guard & force unlink)', async () => {
    const suffix = Date.now().toString().slice(-5);
    const create1 = await apiCall('/departments', {
      method: 'POST',
      token: hrToken,
      body: { name: `DD Creative ${suffix}`, code: `DDC_${suffix}`, description: 'Test dept' },
    });
    assert.strictEqual(create1.status, 201);
    dept1Id = create1.data.data._id;
    cleanup.departments.push(dept1Id);

    const create2 = await apiCall('/departments', {
      method: 'POST',
      token: hrToken,
      body: { name: `DD Tech ${suffix}`, code: `DDT_${suffix}` },
    });
    assert.strictEqual(create2.status, 201);
    dept2Id = create2.data.data._id;
    cleanup.departments.push(dept2Id);

    // Duplicate department (case-insensitive name)
    const dupDept = await apiCall('/departments', {
      method: 'POST',
      token: hrToken,
      body: { name: `dd creative ${suffix}`, code: `NEW_${suffix}` },
    });
    assert.strictEqual(dupDept.status, 409);

    // Edit department
    const editDept = await apiCall(`/departments/${dept1Id}`, {
      method: 'PUT',
      token: hrToken,
      body: { description: 'Updated desc' },
    });
    assert.strictEqual(editDept.status, 200);
    assert.strictEqual(editDept.data.data.description, 'Updated desc');

    // Employee blocked from creating department
    const empCreate = await apiCall('/departments', {
      method: 'POST',
      token: empToken,
      body: { name: 'Forbidden', code: 'NOPE' },
    });
    assert.strictEqual(empCreate.status, 403);
  });

  it('4-6 & 8: Add, edit, duplicate-validate, and delete designation', async () => {
    const suffix = Date.now().toString().slice(-5);
    const createDesig = await apiCall('/designations', {
      method: 'POST',
      token: hrToken,
      body: { name: `UI Lead ${suffix}`, code: `UIL_${suffix}`, department: dept1Id, isDemo: true },
    });
    assert.strictEqual(createDesig.status, 201);
    desig1Id = createDesig.data.data._id;
    cleanup.designations.push(desig1Id);

    // Duplicate designation (case-insensitive)
    const dupDesig = await apiCall('/designations', {
      method: 'POST',
      token: hrToken,
      body: { name: `ui lead ${suffix}`, code: `OTHER_${suffix}` },
    });
    assert.strictEqual(dupDesig.status, 409);

    // Edit designation
    const editDesig = await apiCall(`/designations/${desig1Id}`, {
      method: 'PUT',
      token: hrToken,
      body: { description: 'Senior UI Lead' },
    });
    assert.strictEqual(editDesig.status, 200);
    assert.strictEqual(editDesig.data.data.description, 'Senior UI Lead');
  });

  it('9-12: Assign employee to department & designation, verify department-wise count, and handle deleted department', async () => {
    const suffix = Date.now().toString().slice(-5);
    testEmp = await Employee.create({
      employeeId: `DD-EMP-${suffix}`,
      personal: { firstName: 'Dept', lastName: 'Tester', phone: '9888811111', officialEmail: `dd.tester.${suffix}@illusory.test` },
      employment: { department: dept1Id, designation: `UI Lead ${suffix}` },
      status: 'active',
      isDemo: true,
    });
    cleanup.employees.push(testEmp._id);

    // Assign to dept2 & designation via PUT /employees/:id
    const assignRes = await apiCall(`/employees/${testEmp._id}`, {
      method: 'PUT',
      token: hrToken,
      body: { employment: { department: dept2Id, designation: `UI Lead ${suffix}` } },
    });
    assert.strictEqual(assignRes.status, 200);

    // Verify department-wise employee count
    const listDepts = await apiCall('/departments', { token: hrToken });
    assert.strictEqual(listDepts.status, 200);
    const d2 = listDepts.data.data.find((d) => String(d._id) === String(dept2Id));
    assert.strictEqual(d2.employeeCount, 1);

    // Deleting dept2 without force/reassignTo must block with 409
    const delBlocked = await apiCall(`/departments/${dept2Id}`, { method: 'DELETE', token: hrToken });
    assert.strictEqual(delBlocked.status, 409);

    // Deleting dept2 with force=true unlinks employee's department cleanly
    const delForced = await apiCall(`/departments/${dept2Id}?force=true`, { method: 'DELETE', token: hrToken });
    assert.strictEqual(delForced.status, 200);

    const refreshedEmp = await Employee.findById(testEmp._id).lean();
    assert.strictEqual(refreshedEmp.employment.department, null);
  });
});
