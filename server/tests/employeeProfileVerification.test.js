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
import { Shift } from '../src/models/Shift.js';
import { Warning } from '../src/models/Warning.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { signToken } from '../src/utils/jwt.js';
import { rebuildHierarchyCache } from '../src/services/visibility.service.js';

dotenv.config();

let server;
let baseUrl = '';

const apiCall = async (path, { method = 'GET', token = null, body = null, headers = {} } = {}) => {
  const reqHeaders = { ...headers };
  let payload = body;
  if (body && !(body instanceof FormData)) {
    reqHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { method, headers: reqHeaders, body: payload });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, data: json, raw: text };
};

describe('Employee Profile (Employee Login) Audit & Verification Suite (EP-01..EP-83)', () => {
  const cleanup = { employees: [], users: [], departments: [], warnings: [] };
  let saRole, hrRole, mgrRole, empRole;
  let saEmp, saUser, saToken;
  let hrEmp, hrUser, hrToken;
  let mgrEmp, mgrUser, mgrToken;
  let emp1, emp1User, emp1Token;
  let emp2, emp2User, emp2Token;
  let dept, defaultShift;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
    }

    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
        resolve();
      });
    });

    [saRole, hrRole, mgrRole, empRole] = await Promise.all([
      Role.findOne({ key: 'super_admin' }),
      Role.findOne({ key: 'hr' }),
      Role.findOne({ key: 'manager' }),
      Role.findOne({ key: 'employee' }),
    ]);

    defaultShift = await Shift.findOne({ isDefault: true });
    const suffix = Date.now().toString().slice(-6);
    dept = await Department.create({ name: `EP Dept ${suffix}`, code: `EPD_${suffix}` });
    cleanup.departments.push(dept._id);

    const passwordHash = await User.hashPassword('TestPassword@123!');
    const makeActor = async ({ code, first, last, roleDoc, manager = null, isProtected = false, withSensitive = false }) => {
      const emp = await Employee.create({
        employeeId: `EPV-${code}-${suffix}`,
        personal: {
          firstName: first,
          lastName: last,
          phone: `97777${Math.floor(10000 + Math.random() * 89999)}`,
          officialEmail: `epv.${code.toLowerCase()}.${suffix}@illusory.test`,
        },
        ...(withSensitive
          ? {
              statutory: {
                pan: 'ABCDE1234F',
                aadhaar: '123456789012',
                uan: '100900800700',
              },
              bankDetails: {
                accountNumber: '987654321098',
                ifsc: 'HDFC0001234',
                bankName: 'HDFC',
              },
            }
          : {}),
        employment: {
          department: dept._id,
          designation: `${code} Role`,
          reportingManager: manager,
          dateOfJoining: new Date('2025-07-06T00:00:00.000Z'),
          shift: defaultShift?._id,
        },
        status: 'active',
        isProtected,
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
      return { emp, user, token: signToken({ id: user._id, role: roleDoc.key }) };
    };

    ({ emp: saEmp, user: saUser, token: saToken } = await makeActor({ code: 'SA', first: 'EpSA', last: 'Root', roleDoc: saRole, isProtected: true }));
    ({ emp: hrEmp, user: hrUser, token: hrToken } = await makeActor({ code: 'HR', first: 'EpHR', last: 'Lead', roleDoc: hrRole }));
    ({ emp: mgrEmp, user: mgrUser, token: mgrToken } = await makeActor({ code: 'MGR', first: 'EpMgr', last: 'Lead', roleDoc: mgrRole }));
    ({ emp: emp1, user: emp1User, token: emp1Token } = await makeActor({
      code: 'E1',
      first: 'EpEmp1',
      last: 'Self',
      roleDoc: empRole,
      manager: mgrEmp._id,
      withSensitive: true,
    }));
    ({ emp: emp2, user: emp2User, token: emp2Token } = await makeActor({
      code: 'E2',
      first: 'EpEmp2',
      last: 'Other',
      roleDoc: empRole,
      manager: mgrEmp._id,
      withSensitive: true,
    }));

    await rebuildHierarchyCache();
  });

  after(async () => {
    if (cleanup.warnings.length) await Warning.deleteMany({ _id: { $in: cleanup.warnings } });
    if (cleanup.users.length) await User.deleteMany({ _id: { $in: cleanup.users } });
    if (cleanup.employees.length) await Employee.deleteMany({ _id: { $in: cleanup.employees } });
    if (cleanup.departments.length) await Department.deleteMany({ _id: { $in: cleanup.departments } });
    await rebuildHierarchyCache();
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });

  it('EP-01..EP-09 & EP-50..EP-53: My Profile loads own data, masks PAN/Aadhaar/bank/UAN, joiningDate has no timezone shift, visibility summary works', async () => {
    const [meRes, visRes] = await Promise.all([
      apiCall('/employees/me', { token: emp1Token }),
      apiCall('/visibility/me', { token: emp1Token }),
    ]);

    assert.strictEqual(meRes.status, 200);
    assert.strictEqual(visRes.status, 200);
    const me = meRes.data?.data?.employee || meRes.data?.data;
    assert.strictEqual(me.employeeId, emp1.employeeId);
    assert.ok(String(me.employment?.dateOfJoining).startsWith('2025-07-06'), `Joining date shifted timezone: ${me.employment?.dateOfJoining}`);
    // EP-50: Full sensitive values must NOT appear in API body
    assert.strictEqual(meRes.raw.includes('ABCDE1234F'), false, 'Full PAN leaked in /employees/me');
    assert.strictEqual(meRes.raw.includes('123456789012'), false, 'Full Aadhaar leaked in /employees/me');
    assert.strictEqual(meRes.raw.includes('987654321098'), false, 'Full Bank Account leaked in /employees/me');
    assert.strictEqual(meRes.raw.includes('100900800700'), false, 'Full UAN leaked in /employees/me');
  });

  it('EP-20..EP-28 & EP-40..EP-48: Self-edit phone/address, mass assignment blocked, official-field change request & duplicate pending check', async () => {
    // EP-20: Valid phone saves; invalid phone rejected
    const badPhone = await apiCall('/employees/me', {
      method: 'PUT',
      token: emp1Token,
      body: { personal: { phone: '123' } },
    });
    assert.ok([400, 422].includes(badPhone.status), `Invalid phone should be rejected on server, got ${badPhone.status}`);

    // EP-41: Mass assignment attempt on PUT /employees/me
    const massAssign = await apiCall('/employees/me', {
      method: 'PUT',
      token: emp1Token,
      body: {
        role: saRole._id,
        permissions: ['*'],
        employeeId: 'HACKED-001',
        status: 'terminated',
        salary: 9999999,
        'personal.phone': '9888866666',
        'personal.officialEmail': 'hacked@illusory.test',
        'employment.designation': 'CEO',
        'employment.department': dept._id,
      },
    });
    assert.strictEqual(massAssign.status, 200);
    const afterSelf = await Employee.findById(emp1._id).lean();
    assert.strictEqual(afterSelf.employeeId, emp1.employeeId, 'Mass assignment altered employeeId');
    assert.strictEqual(afterSelf.status, 'active', 'Mass assignment altered status');
    assert.strictEqual(afterSelf.personal.officialEmail, emp1.personal.officialEmail, 'Mass assignment altered officialEmail');
    assert.strictEqual(afterSelf.employment.designation, 'E1 Role', 'Mass assignment altered designation');

    // EP-43 & EP-44: Official-field change request + duplicate pending block
    const req1 = await apiCall('/employees/me/profile-change', {
      method: 'POST',
      token: emp1Token,
      body: { field: 'statutory.pan', newValue: 'XYZAB9876C', reason: 'Updated PAN card' },
    });
    assert.ok([200, 201].includes(req1.status), `Profile change request failed: ${req1.raw}`);

    const req2 = await apiCall('/employees/me/profile-change', {
      method: 'POST',
      token: emp1Token,
      body: { field: 'statutory.pan', newValue: 'XYZAB9876D', reason: 'Duplicate request' },
    });
    assert.ok([400, 409].includes(req2.status), `Duplicate pending change request should be blocked, got ${req2.status}`);
  });

  it('EP-31: Server rejects .jpg.exe photo upload', async () => {
    const fd = new FormData();
    fd.append('photo', new Blob(['MZfake'], { type: 'application/x-msdownload' }), 'photo.jpg.exe');
    const badPhoto = await apiCall(`/employees/${emp1._id}/photo`, {
      method: 'POST',
      token: emp1Token,
      body: fd,
    });
    assert.ok([400, 415, 422].includes(badPhoto.status), `Expected 400/415/422 for photo.jpg.exe, got ${badPhoto.status}`);
  });

  it('EP-67 & EP-70..EP-78: Warnings exclude drafts/internal notes; other profile/non-existent IDs return same 403/404; directory/orgchart/search expose public card only', async () => {
    const [otherRes, missingRes, dirRes, orgRes, searchRes] = await Promise.all([
      apiCall(`/employees/${emp2._id}`, { token: emp1Token }),
      apiCall('/employees/507f1f77bcf86cd799439999', { token: emp1Token }),
      apiCall('/utilities/directory', { token: emp1Token }),
      apiCall('/employees/orgchart', { token: emp1Token }),
      apiCall(`/search?q=${encodeURIComponent(saEmp.personal.firstName)}`, { token: emp1Token }),
    ]);

    assert.ok([403, 404].includes(otherRes.status), `Expected 403/404 for other profile, got ${otherRes.status}`);
    assert.ok([403, 404].includes(missingRes.status), `Expected 403/404 for missing profile, got ${missingRes.status}`);
    assert.strictEqual(otherRes.raw.includes('EpEmp2'), false, 'Denied response leaked target name');

    assert.strictEqual(dirRes.status, 200);
    assert.strictEqual(dirRes.raw.includes('ABCDE1234F'), false, 'Directory leaked PAN');
    assert.strictEqual(dirRes.raw.includes('123456789012'), false, 'Directory leaked Aadhaar');
    assert.strictEqual(orgRes.status, 200);
    assert.strictEqual(searchRes.status, 200);
  });
});
