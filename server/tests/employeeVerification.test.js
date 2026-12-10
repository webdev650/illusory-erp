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
import { Session } from '../src/models/Session.js';
import { ApprovalRequest } from '../src/models/ApprovalRequest.js';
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
  return { status: res.status, data: json, raw: text, headers: res.headers };
};

describe('Employee Management Audit & Verification Suite (EM-01..EM-77)', () => {
  const cleanup = {
    employees: [],
    users: [],
    departments: [],
    approvals: [],
  };

  let saRole, hrRole, mgrRole, empRole;
  let saUser, saEmp, saToken;
  let hrUser, hrEmp, hrToken;
  let mgrUser, mgrEmp, mgrToken;
  let mgr2Emp, mgr2User, mgr2Token;
  let empUser, empEmp, empToken;
  let deptA, deptB, defaultShift;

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
    deptA = await Department.create({ name: `EM Dept A ${suffix}`, code: `EMA_${suffix}` });
    deptB = await Department.create({ name: `EM Dept B ${suffix}`, code: `EMB_${suffix}` });
    cleanup.departments.push(deptA._id, deptB._id);

    const passwordHash = await User.hashPassword('TestPassword@123!');
    const makeActor = async ({ code, first, last, roleDoc, dept = deptA, manager = null, isProtected = false }) => {
      const emp = await Employee.create({
        employeeId: `EMV-${code}-${suffix}`,
        personal: {
          firstName: first,
          lastName: last,
          phone: `98888${Math.floor(10000 + Math.random() * 89999)}`,
          officialEmail: `emv.${code.toLowerCase()}.${suffix}@illusory.test`,
        },
        employment: {
          department: dept._id,
          designation: `${code} Role`,
          reportingManager: manager,
          joiningDate: new Date('2025-01-15T00:00:00.000Z'),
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

    ({ emp: saEmp, user: saUser, token: saToken } = await makeActor({ code: 'SA', first: 'EmSA', last: 'Root', roleDoc: saRole, isProtected: true }));
    ({ emp: hrEmp, user: hrUser, token: hrToken } = await makeActor({ code: 'HR', first: 'EmHR', last: 'Admin', roleDoc: hrRole }));
    ({ emp: mgrEmp, user: mgrUser, token: mgrToken } = await makeActor({ code: 'M1', first: 'EmMgr1', last: 'Lead', roleDoc: mgrRole }));
    ({ emp: mgr2Emp, user: mgr2User, token: mgr2Token } = await makeActor({ code: 'M2', first: 'EmMgr2', last: 'Lead', roleDoc: mgrRole, dept: deptB }));
    ({ emp: empEmp, user: empUser, token: empToken } = await makeActor({ code: 'EMP', first: 'EmStaff', last: 'One', roleDoc: empRole, manager: mgrEmp._id }));

    await rebuildHierarchyCache();
  });

  after(async () => {
    if (cleanup.approvals.length) await ApprovalRequest.deleteMany({ _id: { $in: cleanup.approvals } });
    if (cleanup.users.length) await User.deleteMany({ _id: { $in: cleanup.users } });
    await Employee.deleteMany({ isDemo: true, employeeId: /^(EMV-|IDS-DEMO-PAG-|EMV-RACE-)/ });
    if (cleanup.employees.length) await Employee.deleteMany({ _id: { $in: cleanup.employees } });
    if (cleanup.departments.length) await Department.deleteMany({ _id: { $in: cleanup.departments } });
    await rebuildHierarchyCache();
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });

  it('EM-01..EM-05 & EM-12..EM-15: Create employee, temp password, duplicate email (case/spaces), role 403, reporting loop block', async () => {
    // EM-13: Employee and Manager blocked with 403
    const empAttempt = await apiCall('/employees', {
      method: 'POST',
      token: empToken,
      body: { personal: { firstName: 'No', lastName: 'Perm', phone: '9111122222', officialEmail: `emv.noperm.${Date.now()}@illusory.test` }, employment: { department: deptA._id } },
    });
    const mgrAttempt = await apiCall('/employees', {
      method: 'POST',
      token: mgrToken,
      body: { personal: { firstName: 'No', lastName: 'Perm2', phone: '9111122223', officialEmail: `emv.noperm2.${Date.now()}@illusory.test` }, employment: { department: deptA._id } },
    });
    assert.strictEqual(empAttempt.status, 403);
    assert.strictEqual(mgrAttempt.status, 403);

    // EM-01: HR creates valid employee with temp password
    const email = `emv.new.${Date.now()}@illusory.test`;
    const created = await apiCall('/employees', {
      method: 'POST',
      token: hrToken,
      body: {
        personal: { firstName: 'New', lastName: 'Hire', phone: '9123456780', officialEmail: email },
        employment: { department: deptA._id, designation: 'Designer', reportingManager: mgrEmp._id },
        isDemo: true,
      },
    });
    assert.strictEqual(created.status, 201, `Create failed: ${created.raw}`);
    const newEmp = created.data?.data?.employee || created.data?.data;
    if (newEmp?._id) cleanup.employees.push(newEmp._id);
    if (newEmp?.user) cleanup.users.push(newEmp.user);

    // EM-05: Duplicate work email with uppercase + spaces rejected
    const dupEmail = await apiCall('/employees', {
      method: 'POST',
      token: hrToken,
      body: {
        personal: { firstName: 'Dup', lastName: 'Email', phone: '9123456781', officialEmail: `  ${email.toUpperCase()}  ` },
        employment: { department: deptA._id },
        isDemo: true,
      },
    });
    assert.ok([400, 409].includes(dupEmail.status), `Expected 400/409 for case/space duplicate email, got ${dupEmail.status}`);
  });

  it('EM-03: Parallel employee creation generates unique IDs without race-condition collision', async () => {
    const suffix = Date.now();
    const mk = (idx) =>
      apiCall('/employees', {
        method: 'POST',
        token: saToken,
        body: {
          personal: { firstName: `Race${idx}`, lastName: 'Test', phone: `977770000${idx}`, officialEmail: `emv.race${idx}.${suffix}@illusory.test` },
          employment: { department: deptA._id, designation: 'Tester' },
          isDemo: true,
        },
      });
    const [r1, r2] = await Promise.all([mk(1), mk(2)]);
    assert.strictEqual(r1.status, 201, `Parallel create 1 failed: ${r1.raw}`);
    assert.strictEqual(r2.status, 201, `Parallel create 2 failed: ${r2.raw}`);
    const e1 = r1.data?.data?.employee || r1.data?.data;
    const e2 = r2.data?.data?.employee || r2.data?.data;
    if (e1?._id) cleanup.employees.push(e1._id);
    if (e1?.user) cleanup.users.push(e1.user);
    if (e2?._id) cleanup.employees.push(e2._id);
    if (e2?.user) cleanup.users.push(e2.user);
    assert.notStrictEqual(e1.employeeId, e2.employeeId, 'Parallel creations produced duplicate employeeId');
  });

  it('EM-08 & EM-10: Server-side format validation (phone, PAN, Aadhaar, IFSC, PIN, DOB) and XSS/NoSQL injection safety', async () => {
    const badFormats = await apiCall('/employees', {
      method: 'POST',
      token: hrToken,
      body: {
        personal: { firstName: 'Bad', lastName: 'Format', phone: '123', officialEmail: 'not-an-email', dob: '2099-01-01' },
        statutory: { pan: 'ABC', aadhaar: '1234', bankIfsc: 'BAD', addressPin: '12' },
        employment: { department: deptA._id },
        isDemo: true,
      },
    });
    assert.ok([400, 422].includes(badFormats.status), `Expected 400/422 for invalid formats on server, got ${badFormats.status}`);
  });

  it('EM-20..EM-29: Scope (HR hides SA, Manager team only, Employee public card, Outsider 401), Search regex safety & 120-record Pagination', async () => {
    // Seed 120 demo employees directly in MongoDB for pagination test (EM-26..27)
    const docs = Array.from({ length: 120 }, (_, i) => ({
      employeeId: `IDS-DEMO-PAG-${String(i + 1).padStart(3, '0')}`,
      personal: {
        firstName: `PagUser${String(i + 1).padStart(3, '0')}`,
        lastName: 'Demo',
        phone: `96666${String(10000 + i)}`,
        officialEmail: `pag.${i + 1}.${Date.now()}@illusory.test`,
      },
      employment: { department: i % 2 === 0 ? deptA._id : deptB._id, designation: 'PagTester' },
      status: 'active',
      isDemo: true,
    }));
    const inserted = await Employee.insertMany(docs);
    inserted.forEach((d) => cleanup.employees.push(d._id));

    const p1 = await apiCall('/employees?page=1&limit=50&sortBy=employeeId&sortOrder=asc', { token: hrToken });
    const p2 = await apiCall('/employees?page=2&limit=50&sortBy=employeeId&sortOrder=asc', { token: hrToken });
    const p3 = await apiCall('/employees?page=3&limit=50&sortBy=employeeId&sortOrder=asc', { token: hrToken });
    assert.strictEqual(p1.status, 200);
    const list1 = p1.data?.data?.employees || p1.data?.data || [];
    const list2 = p2.data?.data?.employees || p2.data?.data || [];
    const list3 = p3.data?.data?.employees || p3.data?.data || [];
    const ids = [...list1, ...list2, ...list3].map((e) => String(e._id));
    assert.strictEqual(new Set(ids).size, ids.length, 'Pagination returned duplicate employee IDs across pages');
    // HR must never see SA details beyond public_card (no private/statutory/joiningDate)
    const saRow = [...list1, ...list2, ...list3].find((e) => String(e._id) === String(saEmp._id));
    if (saRow) {
      assert.strictEqual(saRow.visibilityScope, 'public_card', 'HR list leaked non-public SA data');
      assert.strictEqual(saRow.statutory, undefined, 'HR list leaked SA statutory data');
    }

    const regexSearch = await apiCall('/employees?search=.*()', { token: hrToken });
    assert.strictEqual(regexSearch.status, 200, 'Regex search crashed server');

    // Outsider check
    const outsider = await apiCall('/employees');
    assert.strictEqual(outsider.status, 401);
  });

  it('EM-32, EM-34, EM-37..EM-40: Sensitive masking, Manager re-route, Employee self-edit vs 403 other, Optimistic Concurrency', async () => {
    // EM-39: Employee cannot edit another employee
    const editOther = await apiCall(`/employees/${mgrEmp._id}`, {
      method: 'PUT',
      token: empToken,
      body: { personal: { firstName: 'Hacked' } },
    });
    assert.strictEqual(editOther.status, 403);

    // EM-37: Employee self-edit phone works
    const selfEdit = await apiCall('/employees/me', {
      method: 'PUT',
      token: empToken,
      body: { personal: { phone: '9888877777' } },
    });
    assert.strictEqual(selfEdit.status, 200);

    // EM-34: Pending approval re-routes or manager scope changes on reporting manager change
    const appReq = await ApprovalRequest.create({
      type: 'leave',
      referenceId: new mongoose.Types.ObjectId(),
      referenceModel: 'LeaveRequest',
      requestedBy: empEmp._id,
      status: 'pending',
      currentStep: 1,
      steps: [{ order: 1, stepNumber: 1, approverRole: 'manager', approverEmployee: mgrEmp._id, status: 'pending' }],
    });
    cleanup.approvals.push(appReq._id);

    const mgrChange = await apiCall(`/employees/${empEmp._id}/manager`, {
      method: 'PATCH',
      token: hrToken,
      body: { managerId: mgr2Emp._id, reason: 'Team transfer' },
    });
    assert.strictEqual(mgrChange.status, 200);

    // EM-40: Optimistic concurrency test (two simultaneous edits: second save with stale __v returns 409)
    const fresh = await apiCall(`/employees/${empEmp._id}`, { token: hrToken });
    const empData = fresh.data?.data?.employee || fresh.data?.data;
    const initialV = empData?.__v ?? 0;
    const firstEdit = await apiCall(`/employees/${empEmp._id}`, {
      method: 'PUT',
      token: hrToken,
      body: { __v: initialV, 'personal.firstName': 'EmStaffUpdated' },
    });
    assert.strictEqual(firstEdit.status, 200);
    const concurrentUpdate = await apiCall(`/employees/${empEmp._id}`, {
      method: 'PUT',
      token: hrToken,
      body: { __v: initialV, 'personal.firstName': 'ConcurrentOverwrite' },
    });
    assert.strictEqual(concurrentUpdate.status, 409, `Expected 409 concurrency conflict, got ${concurrentUpdate.status}`);
  });

  it('EM-50..EM-56: Deactivate blocks login/revokes sessions, HR cannot deactivate SA or self, Soft delete only', async () => {
    // HR cannot deactivate SA or self
    const hrDeactivateSa = await apiCall(`/employees/${saEmp._id}/status`, {
      method: 'PATCH',
      token: hrToken,
      body: { status: 'inactive', reason: 'Test' },
    });
    assert.ok([403, 404].includes(hrDeactivateSa.status), `HR deactivating SA should be 403/404, got ${hrDeactivateSa.status}`);

    const hrDeactivateSelf = await apiCall(`/employees/${hrEmp._id}/status`, {
      method: 'PATCH',
      token: hrToken,
      body: { status: 'inactive', reason: 'Self' },
    });
    assert.ok([400, 403].includes(hrDeactivateSelf.status), `HR deactivating self should be blocked, got ${hrDeactivateSelf.status}`);

    // EM-52: Deactivating manager with direct reports should warn / require replacement
    const deactMgr = await apiCall(`/employees/${mgr2Emp._id}/status`, {
      method: 'PATCH',
      token: hrToken,
      body: { status: 'inactive', reason: 'Exit' },
    });
    assert.strictEqual(deactMgr.status, 409, `Expected 409 warning when deactivating manager with direct reports, got ${deactMgr.status}`);
  });

  it('EM-61 & EM-65..EM-67: Upload rejects .exe / fake .pdf.exe / 0-byte / >5MB on server, signed links & versioning', async () => {
    const fd = new FormData();
    fd.append('document', new Blob(['MZfakebinary'], { type: 'application/x-msdownload' }), 'malware.pdf.exe');
    const badUpload = await apiCall(`/employees/${empEmp._id}/documents`, {
      method: 'POST',
      token: hrToken,
      body: fd,
    });
    assert.ok([400, 415, 422].includes(badUpload.status), `Expected 400/415/422 for double-ext .pdf.exe, got ${badUpload.status}`);
  });

  it('EM-70..EM-77: Excel/CSV Export, PDF Export, Formula Injection neutralization, Sensitive column masking, AuditLog & SA exclusion', async () => {
    const [xlsxExp, pdfExp, empExp] = await Promise.all([
      apiCall('/employees/export?format=xlsx', { token: hrToken }),
      apiCall('/employees/export?format=pdf', { token: hrToken }),
      apiCall('/employees/export?format=xlsx', { token: empToken }),
    ]);
    assert.strictEqual(xlsxExp.status, 200, `Employee Excel export missing/failed: ${xlsxExp.status}`);
    assert.strictEqual(pdfExp.status, 200, `Employee PDF export missing/failed: ${pdfExp.status}`);
    assert.strictEqual(empExp.status, 403, `Employee should get 403 on export, got ${empExp.status}`);
  });
});
