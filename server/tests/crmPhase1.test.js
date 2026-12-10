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
import { AttendancePolicy } from '../src/models/AttendancePolicy.js';
import { AuditLog } from '../src/models/AuditLog.js';
import Client from '../src/models/Client.js';
import Project from '../src/models/Project.js';
import Meeting from '../src/models/Meeting.js';
import CrmLead from '../src/models/CrmLead.js';
import CrmContact from '../src/models/CrmContact.js';
import CrmDeal from '../src/models/CrmDeal.js';
import CrmActivity from '../src/models/CrmActivity.js';
import { signToken } from '../src/utils/jwt.js';
import { syncRolePermissionsCatalog } from '../src/services/supportUtilitiesSeed.service.js';
import { rebuildHierarchyCache } from '../src/services/visibility.service.js';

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
  return { status: res.status, body: json };
};

describe('CRM Phase 1 Integration Suite', () => {
  const createdIds = {
    users: [],
    employees: [],
    leads: [],
    contacts: [],
    deals: [],
    accounts: [],
    activities: [],
    projects: [],
    meetings: [],
  };

  let saToken;
  let mgrToken;
  let sales1Token;
  let sales2Token;
  let hrToken;
  let empToken;

  let saEmp;
  let mgrEmp;
  let sales1Emp;
  let sales2Emp;
  let hrEmp;
  let plainEmp;

  let saLeadId;
  let sales1LeadId;
  let sales2LeadId;
  let dupLeadId;
  let convertedDealId;

  before(async () => {
    const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGO_URI missing');
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(uri);
    }

    await syncRolePermissionsCatalog();

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const dept = await Department.findOne({ isDeleted: false });
    const [saRole, mgrRole, salesRole, hrRole, empRole] = await Promise.all([
      Role.findOne({ key: 'super_admin' }),
      Role.findOne({ key: 'project_manager' }),
      Role.findOne({ key: 'sales' }),
      Role.findOne({ key: 'hr' }),
      Role.findOne({ key: 'employee' }),
    ]);

    assert.ok(salesRole, 'sales role must exist after syncRolePermissionsCatalog');

    const ts = Date.now();
    const makeActor = async (tag, roleDoc, reportingManager = null) => {
      const email = `crm.${tag.toLowerCase()}.${ts}@illusory.test`;
      const emp = await Employee.create({
        employeeId: `CRM-T-${tag}-${ts}`,
        personal: {
          firstName: `Test${tag}`,
          lastName: 'User',
          phone: `99999${String(ts).slice(-5)}`,
          officialEmail: email,
        },
        employment: {
          department: dept?._id,
          designation: `${tag} Role`,
          reportingManager,
        },
        status: 'active',
      });
      createdIds.employees.push(emp._id);

      const user = await User.create({
        email,
        passwordHash: 'TestHash123!',
        role: roleDoc._id,
        employee: emp._id,
        isActive: true,
      });
      createdIds.users.push(user._id);

      const token = signToken({ id: user._id, role: roleDoc.key });
      return { emp, user, token };
    };

    const sa = await makeActor('SA', saRole);
    const mgr = await makeActor('MGR', mgrRole);
    const s1 = await makeActor('SLS1', salesRole, mgr.emp._id);
    const s2 = await makeActor('SLS2', salesRole);
    const hr = await makeActor('HR', hrRole);
    const emp = await makeActor('EMP', empRole);

    saEmp = sa.emp;
    mgrEmp = mgr.emp;
    sales1Emp = s1.emp;
    sales2Emp = s2.emp;
    hrEmp = hr.emp;
    plainEmp = emp.emp;

    saToken = sa.token;
    mgrToken = mgr.token;
    sales1Token = s1.token;
    sales2Token = s2.token;
    hrToken = hr.token;
    empToken = emp.token;

    await rebuildHierarchyCache();
  });

  after(async () => {
    await Promise.all([
      CrmActivity.deleteMany({ _id: { $in: createdIds.activities } }),
      CrmDeal.deleteMany({ _id: { $in: createdIds.deals } }),
      CrmContact.deleteMany({ _id: { $in: createdIds.contacts } }),
      CrmLead.deleteMany({ _id: { $in: createdIds.leads } }),
      Client.deleteMany({ _id: { $in: createdIds.accounts } }),
      Project.deleteMany({ _id: { $in: createdIds.projects } }),
      Meeting.deleteMany({ _id: { $in: createdIds.meetings } }),
      User.deleteMany({ _id: { $in: createdIds.users } }),
      Employee.deleteMany({ _id: { $in: createdIds.employees } }),
    ]);
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  it('blocks HR and non-sales Employees with 403 on CRM endpoints', async () => {
    const hrRes = await apiCall('/api/v1/crm/leads', { token: hrToken });
    assert.strictEqual(hrRes.status, 403);
    const empRes = await apiCall('/api/v1/crm/deals', { token: empToken });
    assert.strictEqual(empRes.status, 403);
  });

  it('loads CRM settings with sample pipelines, sources, and service catalogue', async () => {
    const res = await apiCall('/api/v1/crm/settings', { token: sales1Token });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.data.pipelines.length >= 2);
    assert.ok(res.body.data.serviceCatalogue.every((s) => s.isSample === true));
  });

  it('creates leads with atomic IDS/LD/<yy>/<0001>, score hint, and duplicate detection', async () => {
    const ts = Date.now();
    const res1 = await apiCall('/api/v1/crm/leads', {
      method: 'POST',
      token: sales1Token,
      body: {
        name: 'Aarav Mehta',
        company: `Acme Studio ${ts}`,
        email: `aarav.${ts}@acmestudio.in`,
        phone: '+919876543210',
        source: 'referral',
        serviceInterest: ['branding', 'website'],
        budgetMaxPaise: 30000000, // ₹3,00,000 in paise
      },
    });
    assert.strictEqual(res1.status, 201);
    const lead1 = res1.body.data.lead;
    sales1LeadId = lead1._id;
    createdIds.leads.push(lead1._id);
    assert.match(lead1.leadNo, /^IDS\/LD\/\d{2}\/\d{4}$/);
    assert.ok(lead1.score > 0);

    // Duplicate email should trigger 409 unless allowDuplicate: true
    const dupBlock = await apiCall('/api/v1/crm/leads', {
      method: 'POST',
      token: sales1Token,
      body: {
        name: 'Aarav Duplicate',
        email: `aarav.${ts}@acmestudio.in`,
      },
    });
    assert.strictEqual(dupBlock.status, 409);

    const dupAllow = await apiCall('/api/v1/crm/leads', {
      method: 'POST',
      token: sales1Token,
      body: {
        name: 'Aarav Duplicate',
        email: `aarav.${ts}@acmestudio.in`,
        allowDuplicate: true,
      },
    });
    assert.strictEqual(dupAllow.status, 201);
    dupLeadId = dupAllow.body.data.lead._id;
    createdIds.leads.push(dupLeadId);

    // Sales 2 lead
    const res2 = await apiCall('/api/v1/crm/leads', {
      method: 'POST',
      token: sales2Token,
      body: {
        name: 'Riya Sen',
        company: `Beta Labs ${ts}`,
        email: `riya.${ts}@betalabs.in`,
      },
    });
    assert.strictEqual(res2.status, 201);
    sales2LeadId = res2.body.data.lead._id;
    createdIds.leads.push(sales2LeadId);

    // Super Admin protected lead
    const saRes = await apiCall('/api/v1/crm/leads', {
      method: 'POST',
      token: saToken,
      body: {
        name: 'VIP Founder',
        company: `Stealth Corp ${ts}`,
        email: `vip.${ts}@stealth.in`,
      },
    });
    assert.strictEqual(saRes.status, 201);
    saLeadId = saRes.body.data.lead._id;
    createdIds.leads.push(saLeadId);
    assert.strictEqual(saRes.body.data.lead.isProtected, true);
  });

  it('enforces CRM visibility: sales sees own only, manager sees team, SA protected hidden (404)', async () => {
    // Sales1 sees own, NOT Sales2, NOT SA
    const s1List = await apiCall('/api/v1/crm/leads?limit=50', { token: sales1Token });
    const s1Ids = s1List.body.data.items.map((i) => i._id);
    assert.ok(s1Ids.includes(sales1LeadId));
    assert.ok(!s1Ids.includes(sales2LeadId));
    assert.ok(!s1Ids.includes(saLeadId));

    // Manager sees Sales1 (direct report), NOT Sales2, NOT SA
    const mgrList = await apiCall('/api/v1/crm/leads?limit=50', { token: mgrToken });
    const mgrIds = mgrList.body.data.items.map((i) => i._id);
    assert.ok(mgrIds.includes(sales1LeadId));
    assert.ok(!mgrIds.includes(sales2LeadId));
    assert.ok(!mgrIds.includes(saLeadId));

    // Direct GET on SA protected lead returns 404 to Manager
    const saGetByMgr = await apiCall(`/api/v1/crm/leads/${saLeadId}`, { token: mgrToken });
    assert.strictEqual(saGetByMgr.status, 404);

    // Super Admin sees all 3
    const saList = await apiCall('/api/v1/crm/leads?limit=50', { token: saToken });
    const saIds = saList.body.data.items.map((i) => i._id);
    assert.ok(saIds.includes(sales1LeadId));
    assert.ok(saIds.includes(sales2LeadId));
    assert.ok(saIds.includes(saLeadId));
  });

  it('merges duplicate lead and logs reassignment with mandatory reason', async () => {
    const mergeRes = await apiCall(`/api/v1/crm/leads/${sales1LeadId}/merge`, {
      method: 'POST',
      token: sales1Token,
      body: { sourceLeadId: dupLeadId },
    });
    assert.strictEqual(mergeRes.status, 200);
    assert.ok(mergeRes.body.data.history.some((h) => h.action === 'merged'));

    // Reassign requires reason
    const noReason = await apiCall(`/api/v1/crm/leads/${sales1LeadId}/assign`, {
      method: 'POST',
      token: mgrToken,
      body: { owner: sales1Emp._id, reason: '' },
    });
    assert.strictEqual(noReason.status, 400);

    const withReason = await apiCall(`/api/v1/crm/leads/${sales1LeadId}/assign`, {
      method: 'POST',
      token: mgrToken,
      body: { owner: sales1Emp._id, reason: 'Territory confirmation for Q4' },
    });
    assert.strictEqual(withReason.status, 200);
    const audit = await AuditLog.findOne({
      entity: 'CrmLead',
      entityId: new mongoose.Types.ObjectId(sales1LeadId),
      action: 'ASSIGN',
    });
    assert.ok(audit, 'AuditLog must record lead reassignment');
  });

  it('converts lead to Account + Contact + Deal idempotently, and Deal Won creates Project', async () => {
    const conv1 = await apiCall(`/api/v1/crm/leads/${sales1LeadId}/convert`, {
      method: 'POST',
      token: sales1Token,
      body: {
        dealTitle: 'Acme Rebrand & Website',
        valuePaise: 45000000, // ₹4,50,000
      },
    });
    assert.strictEqual(conv1.status, 200);
    assert.strictEqual(conv1.body.data.alreadyConverted, false);
    const { account, contact, deal } = conv1.body.data;
    createdIds.accounts.push(account._id);
    createdIds.contacts.push(contact._id);
    createdIds.deals.push(deal._id);
    convertedDealId = deal._id;
    assert.match(deal.dealNo, /^IDS\/DL\/\d{2}\/\d{4}$/);
    assert.strictEqual(deal.valuePaise, 45000000);
    assert.strictEqual(account.status, 'prospect');

    // Idempotent second call
    const conv2 = await apiCall(`/api/v1/crm/leads/${sales1LeadId}/convert`, {
      method: 'POST',
      token: sales1Token,
      body: {},
    });
    assert.strictEqual(conv2.status, 200);
    assert.strictEqual(conv2.body.data.alreadyConverted, true);
    assert.strictEqual(conv2.body.data.deal._id, convertedDealId);

    // Transition Deal to Won without reason -> 400
    const wonFail = await apiCall(`/api/v1/crm/deals/${convertedDealId}/transition`, {
      method: 'POST',
      token: sales1Token,
      body: { stage: 'Won' },
    });
    assert.strictEqual(wonFail.status, 400);

    // Transition Deal to Won with createProject: true -> creates Project & activates Client
    const wonOk = await apiCall(`/api/v1/crm/deals/${convertedDealId}/transition`, {
      method: 'POST',
      token: sales1Token,
      body: {
        stage: 'Won',
        wonReason: 'Strong portfolio fit and approved budget',
        createProject: true,
        projectManagerId: mgrEmp._id,
      },
    });
    assert.strictEqual(wonOk.status, 200);
    assert.strictEqual(wonOk.body.data.stage, 'Won');
    assert.ok(wonOk.body.data.linkedProject, 'Project should be created and linked');
    createdIds.projects.push(wonOk.body.data.linkedProject);

    const updatedAccount = await Client.findById(account._id);
    assert.strictEqual(updatedAccount.status, 'active');
  });

  it('logs activity with linked Meeting and blocks reminder dispatch when automationEnabled is OFF', async () => {
    const actRes = await apiCall('/api/v1/crm/activities', {
      method: 'POST',
      token: sales1Token,
      body: {
        type: 'meeting',
        subject: 'Kickoff Discovery Call',
        deal: convertedDealId,
        durationMinutes: 45,
        dueDate: new Date(Date.now() - 60000).toISOString(),
        createMeeting: true,
      },
    });
    assert.strictEqual(actRes.status, 201);
    createdIds.activities.push(actRes.body.data._id);
    assert.ok(actRes.body.data.linkedMeeting, 'linkedMeeting must be created');
    createdIds.meetings.push(actRes.body.data.linkedMeeting);

    // Ensure automationEnabled is false for test, then restore
    const prevPolicy = await AttendancePolicy.findOne({});
    const prevAuto = prevPolicy?.automationEnabled ?? false;
    if (prevPolicy) {
      await AttendancePolicy.updateOne({ _id: prevPolicy._id }, { $set: { automationEnabled: false } });
    }

    const dispatchRes = await apiCall('/api/v1/crm/reminders/dispatch', {
      method: 'POST',
      token: saToken,
    });
    assert.strictEqual(dispatchRes.status, 200);
    assert.strictEqual(dispatchRes.body.data.blocked, true);

    if (prevPolicy) {
      await AttendancePolicy.updateOne({ _id: prevPolicy._id }, { $set: { automationEnabled: prevAuto } });
    }
  });
});
