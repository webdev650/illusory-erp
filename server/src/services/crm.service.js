import Counter from '../models/Counter.js';
import CrmSettings, {
  DEFAULT_CRM_PIPELINES,
  DEFAULT_LEAD_SOURCES,
  DEFAULT_SERVICE_CATALOGUE,
  DEFAULT_SCORING_RULES,
  DEFAULT_LOST_REASONS,
} from '../models/CrmSettings.js';
import CrmLead from '../models/CrmLead.js';
import CrmContact from '../models/CrmContact.js';
import CrmDeal from '../models/CrmDeal.js';
import CrmActivity from '../models/CrmActivity.js';
import Client from '../models/Client.js';
import Project from '../models/Project.js';
import User from '../models/User.js';
import { AttendancePolicy } from '../models/AttendancePolicy.js';
import { resolveViewer, visibleSubjectIds } from './visibility.service.js';
import { notifyUser } from './notification.service.js';

const getTwoDigitYear = (date = new Date()) => String(date.getUTCFullYear()).slice(-2);

export const generateLeadNo = async () => {
  const yy = getTwoDigitYear();
  const counter = await Counter.findOneAndUpdate(
    { _id: `crm_lead_${yy}` },
    { $inc: { seq: 1 }, $setOnInsert: { prefix: 'IDS/LD', year: new Date().getUTCFullYear() } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return `IDS/LD/${yy}/${String(counter.seq).padStart(4, '0')}`;
};

export const generateDealNo = async () => {
  const yy = getTwoDigitYear();
  const counter = await Counter.findOneAndUpdate(
    { _id: `crm_deal_${yy}` },
    { $inc: { seq: 1 }, $setOnInsert: { prefix: 'IDS/DL', year: new Date().getUTCFullYear() } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return `IDS/DL/${yy}/${String(counter.seq).padStart(4, '0')}`;
};

export const ensureCrmSettings = async () => {
  let settings = await CrmSettings.findOne({ key: 'default' });
  if (!settings) {
    settings = await CrmSettings.create({
      key: 'default',
      pipelines: DEFAULT_CRM_PIPELINES,
      leadSources: DEFAULT_LEAD_SOURCES,
      serviceCatalogue: DEFAULT_SERVICE_CATALOGUE,
      scoringRules: DEFAULT_SCORING_RULES,
      lostReasons: DEFAULT_LOST_REASONS,
      salesCanSeeTeamTotals: false,
    });
  }
  return settings;
};

export const isEmployeeSuperAdmin = async (employeeId) => {
  if (!employeeId) return false;
  const ownerUser = await User.findOne({ employee: employeeId, isDeleted: { $ne: true } })
    .populate('role', 'key')
    .lean();
  return ownerUser?.role?.key === 'super_admin';
};

export const getUserPermissionSet = (user) => {
  const perms = user?.role?.permissions || user?.permissions || [];
  return new Set(Array.isArray(perms) ? perms : []);
};

export const buildCrmVisibilityFilter = async (reqUser) => {
  const viewer = await resolveViewer(reqUser);
  const permSet = getUserPermissionSet(reqUser);

  if (viewer.roleKey === 'super_admin' || permSet.has('*')) {
    return { viewer, permSet, filter: { isDeleted: false }, canViewAll: true };
  }

  if (permSet.has('crm.viewAll')) {
    return {
      viewer,
      permSet,
      filter: { isDeleted: false, isProtected: { $ne: true } },
      canViewAll: true,
    };
  }

  if (permSet.has('crm.viewTeam') || viewer.roleKey === 'project_manager') {
    const scope = await visibleSubjectIds(viewer, 'profile');
    const visibleIds = (scope?.ids || []).map((id) => id);
    return {
      viewer,
      permSet,
      visibleIds: visibleIds.map(String),
      filter: {
        isDeleted: false,
        isProtected: { $ne: true },
        $or: [
          ...(scope?.mode === 'all' ? [{}] : [{ owner: { $in: visibleIds } }]),
          ...(viewer.employeeId ? [{ sharedWith: viewer.employeeId }] : []),
        ],
      },
      canViewAll: false,
    };
  }

  // Sales or individual scope: own + explicitly shared only
  if (!viewer.employeeId) {
    return {
      viewer,
      permSet,
      filter: { _id: null, isDeleted: false },
      canViewAll: false,
    };
  }

  return {
    viewer,
    permSet,
    visibleIds: [String(viewer.employeeId)],
    filter: {
      isDeleted: false,
      isProtected: { $ne: true },
      $or: [{ owner: viewer.employeeId }, { sharedWith: viewer.employeeId }],
    },
    canViewAll: false,
  };
};

export const canAccessCrmRecord = async (reqUser, record) => {
  if (!record || record.isDeleted) return { allowed: false, reason: 'not_found' };
  const viewer = await resolveViewer(reqUser);
  const permSet = getUserPermissionSet(reqUser);

  // Super Admin protection: HR/Managers/Sales must never see SA-owned CRM records
  if (record.isProtected && viewer.roleKey !== 'super_admin' && !permSet.has('*')) {
    return { allowed: false, reason: 'protected' };
  }

  if (viewer.roleKey === 'super_admin' || permSet.has('*') || permSet.has('crm.viewAll')) {
    return { allowed: true, viewer, permSet };
  }

  const ownerId = record.owner ? String(record.owner._id || record.owner) : null;
  const viewerEmpId = viewer.employeeId ? String(viewer.employeeId) : null;

  if (viewerEmpId && ownerId && viewerEmpId === ownerId) {
    return { allowed: true, viewer, permSet };
  }

  if (
    viewerEmpId &&
    Array.isArray(record.sharedWith) &&
    record.sharedWith.some((s) => String(s._id || s) === viewerEmpId)
  ) {
    return { allowed: true, viewer, permSet };
  }

  if (permSet.has('crm.viewTeam') || viewer.roleKey === 'project_manager') {
    const scope = await visibleSubjectIds(viewer, 'profile');
    const visibleIdStrings = (scope?.ids || []).map((id) => String(id));
    if (scope?.mode === 'all' || (ownerId && visibleIdStrings.includes(ownerId))) {
      return { allowed: true, viewer, permSet };
    }
  }

  return { allowed: false, reason: 'forbidden' };
};

export const sanitizeDealForViewer = (dealDoc, reqUser) => {
  const obj = typeof dealDoc.toObject === 'function' ? dealDoc.toObject() : { ...dealDoc };
  const permSet = getUserPermissionSet(reqUser);
  const roleKey = reqUser?.role?.key || reqUser?.roleKey;
  if (roleKey !== 'super_admin' && !permSet.has('*') && !permSet.has('crm.viewValue')) {
    obj.valueHidden = true;
    obj.valuePaise = null;
    if (Array.isArray(obj.serviceLines)) {
      obj.serviceLines = obj.serviceLines.map((line) => ({ ...line, amountPaise: null }));
    }
  }
  return obj;
};

export const computeLeadScore = (leadData, settings) => {
  const rules = settings?.scoringRules || DEFAULT_SCORING_RULES;
  let score = 0;
  for (const rule of rules) {
    if (!rule.isActive) continue;
    if (rule.key === 'has_email' && leadData.email) score += rule.points;
    else if (rule.key === 'has_phone' && leadData.phone) score += rule.points;
    else if (rule.key === 'has_company' && leadData.company) score += rule.points;
    else if (rule.key === 'budget_1l_plus' && (leadData.budgetMaxPaise || 0) >= 10000000) score += rule.points;
    else if (rule.key === 'budget_5l_plus' && (leadData.budgetMaxPaise || 0) >= 50000000) score += rule.points;
    else if (
      rule.key === 'referral_or_existing' &&
      ['referral', 'existing client'].includes(String(leadData.source || '').toLowerCase())
    ) {
      score += rule.points;
    }
  }
  return Math.max(0, Math.min(100, score));
};

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const findLeadDuplicates = async ({ email, phone, company, excludeId = null }) => {
  const orConditions = [];
  if (email && String(email).trim()) {
    orConditions.push({ email: String(email).trim().toLowerCase() });
  }
  if (phone && String(phone).trim()) {
    const digits = String(phone).replace(/\D/g, '');
    if (digits.length >= 7) {
      orConditions.push({ phone: new RegExp(`${escapeRegex(digits.slice(-10))}$`) });
    } else {
      orConditions.push({ phone: String(phone).trim() });
    }
  }
  if (company && String(company).trim()) {
    orConditions.push({ company: new RegExp(`^${escapeRegex(String(company).trim())}$`, 'i') });
  }
  if (orConditions.length === 0) return [];

  const query = { isDeleted: false, $or: orConditions };
  if (excludeId) query._id = { $ne: excludeId };
  return CrmLead.find(query)
    .select('leadNo name company email phone status owner')
    .limit(10)
    .lean();
};

export const findAccountDuplicates = async ({ companyName, name, email, phone, gstin, excludeId = null }) => {
  const orConditions = [];
  const cname = companyName || name;
  if (cname && String(cname).trim()) {
    const rx = new RegExp(`^${escapeRegex(String(cname).trim())}$`, 'i');
    orConditions.push({ companyName: rx }, { name: rx });
  }
  if (email && String(email).trim()) {
    orConditions.push({ email: String(email).trim().toLowerCase() });
  }
  if (phone && String(phone).trim()) {
    orConditions.push({ phone: String(phone).trim() });
  }
  if (gstin && String(gstin).trim()) {
    const g = String(gstin).trim().toUpperCase();
    orConditions.push({ gstin: g }, { gstNumber: g });
  }
  if (orConditions.length === 0) return [];
  const query = { isDeleted: false, $or: orConditions };
  if (excludeId) query._id = { $ne: excludeId };
  return Client.find(query).select('name companyName email phone gstin gstNumber status').limit(10).lean();
};

export const resolveLeadOwner = async ({ leadData, settings, explicitOwnerId, fallbackEmployeeId }) => {
  if (explicitOwnerId) return explicitOwnerId;

  // 1. Rule-based assignment (sorted by priority ascending)
  const activeRules = (settings?.assignmentRules || [])
    .filter((r) => r.isActive && r.assignToEmployee)
    .sort((a, b) => (a.priority ?? 10) - (b.priority ?? 10));

  for (const rule of activeRules) {
    if (
      rule.matchField === 'serviceInterest' &&
      Array.isArray(leadData.serviceInterest) &&
      leadData.serviceInterest.some((s) => s.toLowerCase() === rule.matchValue.toLowerCase())
    ) {
      return rule.assignToEmployee;
    }
    if (
      rule.matchField === 'source' &&
      leadData.source &&
      leadData.source.toLowerCase() === rule.matchValue.toLowerCase()
    ) {
      return rule.assignToEmployee;
    }
  }

  // 2. Round-robin pool
  if (Array.isArray(settings?.roundRobinPool) && settings.roundRobinPool.length > 0) {
    const updated = await CrmSettings.findOneAndUpdate(
      { key: 'default' },
      { $inc: { roundRobinIndex: 1 } },
      { new: true }
    );
    const idx = ((updated?.roundRobinIndex || 1) - 1) % settings.roundRobinPool.length;
    return settings.roundRobinPool[idx];
  }

  return fallbackEmployeeId || null;
};

export const notifyLeadOwner = async (ownerEmployeeId, lead, titlePrefix = 'New Lead Assigned') => {
  if (!ownerEmployeeId) return;
  const ownerUser = await User.findOne({ employee: ownerEmployeeId, isDeleted: { $ne: true } })
    .select('_id')
    .lean();
  if (!ownerUser?._id) return;
  await notifyUser(ownerUser._id, {
    title: `${titlePrefix}: ${lead.leadNo}`,
    message: `${lead.name}${lead.company ? ` (${lead.company})` : ''} has been assigned to you.`,
    link: `/crm/leads/${lead._id}`,
    type: 'crm',
  });
};

export const convertLeadToAccountContactDeal = async ({ lead, payload, reqUser }) => {
  if (lead.status === 'converted' && lead.convertedTo?.deal) {
    const [account, contact, deal] = await Promise.all([
      Client.findById(lead.convertedTo.account),
      CrmContact.findById(lead.convertedTo.contact),
      CrmDeal.findById(lead.convertedTo.deal),
    ]);
    return { lead, account, contact, deal, alreadyConverted: true };
  }

  const settings = await ensureCrmSettings();
  const ownerId = payload.owner || lead.owner || reqUser?.employee?._id || reqUser?.employee || null;
  const isProtected = ownerId ? await isEmployeeSuperAdmin(ownerId) : false;

  // 1. Account (reuse existing Client if specified or exact duplicate matched)
  let account = null;
  if (payload.existingAccountId) {
    account = await Client.findOne({ _id: payload.existingAccountId, isDeleted: false });
  }
  if (!account) {
    const dupAccounts = await findAccountDuplicates({
      companyName: payload.companyName || lead.company || lead.name,
      email: lead.email,
      phone: lead.phone,
    });
    if (dupAccounts.length > 0 && payload.reuseDuplicateAccount !== false) {
      account = await Client.findById(dupAccounts[0]._id);
    }
  }
  if (!account) {
    account = await Client.create({
      name: payload.companyName || lead.company || lead.name,
      companyName: payload.companyName || lead.company || lead.name,
      contactPerson: lead.name,
      email: lead.email,
      phone: lead.phone,
      address: lead.location,
      status: 'prospect',
      owner: ownerId,
      isProtected,
      createdBy: reqUser._id,
    });
  }

  // 2. Contact
  let contact = null;
  if (lead.email || lead.phone) {
    const contactMatch = [];
    if (lead.email) contactMatch.push({ email: lead.email.toLowerCase() });
    if (lead.phone) contactMatch.push({ phone: lead.phone });
    contact = await CrmContact.findOne({
      account: account._id,
      isDeleted: false,
      $or: contactMatch,
    });
  }
  if (!contact) {
    contact = await CrmContact.create({
      name: lead.name,
      role: lead.designation,
      email: lead.email,
      phone: lead.phone,
      isDecisionMaker: true,
      account: account._id,
      owner: ownerId,
      isProtected,
      createdBy: reqUser._id,
    });
  }

  // 3. Deal
  const pipelineName = payload.pipeline || settings.pipelines[0]?.name || 'Projects';
  const pipelineObj = settings.pipelines.find((p) => p.name === pipelineName) || settings.pipelines[0];
  const initialStage = payload.stage || pipelineObj?.stages?.[0]?.name || 'New';
  const stageMeta = pipelineObj?.stages?.find((s) => s.name === initialStage);
  const probability = payload.probability ?? stageMeta?.probability ?? 10;

  const dealNo = await generateDealNo();
  const serviceLines = Array.isArray(payload.serviceLines) && payload.serviceLines.length > 0
    ? payload.serviceLines
    : (lead.serviceInterest || []).map((svc) => ({
        service: svc,
        description: `${svc} inquiry`,
        amountPaise: 0,
      }));
  const computedValue =
    payload.valuePaise !== undefined
      ? payload.valuePaise
      : serviceLines.reduce((acc, s) => acc + (s.amountPaise || 0), 0) || lead.budgetMaxPaise || 0;

  const deal = await CrmDeal.create({
    dealNo,
    title: payload.dealTitle || `${lead.company || lead.name} — ${lead.serviceInterest?.[0] || 'Project'}`,
    account: account._id,
    contact: contact._id,
    owner: ownerId,
    isProtected,
    serviceLines,
    valuePaise: computedValue,
    currency: 'INR',
    probability,
    expectedCloseDate: payload.expectedCloseDate || null,
    pipeline: pipelineName,
    stage: initialStage,
    stageEnteredAt: new Date(),
    stageHistory: [
      {
        stage: initialStage,
        enteredAt: new Date(),
        changedBy: reqUser._id,
        note: `Converted from lead ${lead.leadNo}`,
      },
    ],
    sourceLead: lead._id,
    createdBy: reqUser._id,
  });

  // 4. Update Lead & preserve history
  lead.status = 'converted';
  lead.convertedTo = {
    account: account._id,
    contact: contact._id,
    deal: deal._id,
    convertedAt: new Date(),
    convertedBy: reqUser._id,
  };
  lead.history.push({
    action: 'converted',
    field: 'status',
    oldValue: lead.status,
    newValue: 'converted',
    note: `Converted to Account (${account.name}), Contact (${contact.name}), Deal (${deal.dealNo})`,
    actor: reqUser._id,
    at: new Date(),
  });
  await lead.save();

  return { lead, account, contact, deal, alreadyConverted: false };
};

export const transitionDealStage = async ({
  deal,
  nextStage,
  reqUser,
  wonReason,
  lostReason,
  createProject = false,
  projectManagerId,
  note,
}) => {
  const settings = await ensureCrmSettings();
  const pipelineObj = settings.pipelines.find((p) => p.name === deal.pipeline) || settings.pipelines[0];
  const stageMeta = pipelineObj?.stages?.find((s) => s.name === nextStage);

  const now = new Date();
  const prevEntered = deal.stageEnteredAt || deal.updatedAt || now;
  const durationMinutes = Math.max(0, Math.round((now.getTime() - new Date(prevEntered).getTime()) / 60000));

  // Close current open stageHistory entry
  if (Array.isArray(deal.stageHistory) && deal.stageHistory.length > 0) {
    const lastEntry = deal.stageHistory[deal.stageHistory.length - 1];
    if (!lastEntry.exitedAt) {
      lastEntry.exitedAt = now;
      lastEntry.durationMinutes = durationMinutes;
    }
  }

  deal.stage = nextStage;
  deal.stageEnteredAt = now;
  if (stageMeta) {
    deal.probability = stageMeta.probability;
  }

  if (nextStage === 'Won' || stageMeta?.isWon) {
    deal.probability = 100;
    deal.wonReason = wonReason;
    // Promote account from prospect to active
    await Client.updateOne({ _id: deal.account, status: 'prospect' }, { $set: { status: 'active' } });

    if (createProject && !deal.linkedProject) {
      const pm = projectManagerId || deal.owner;
      if (pm) {
        const project = await Project.create({
          name: deal.title,
          client: deal.account,
          description: `Auto-created from CRM Deal ${deal.dealNo}. Won reason: ${wonReason}`,
          status: 'planning',
          projectManager: pm,
          budget: {
            amount: deal.valuePaise || 0,
            currency: deal.currency || 'INR',
          },
          tags: ['from-crm', deal.dealNo],
        });
        deal.linkedProject = project._id;
      }
    }
  }

  if (nextStage === 'Lost' || stageMeta?.isLost) {
    deal.probability = 0;
    deal.lostReason = lostReason;
  }

  deal.stageHistory.push({
    stage: nextStage,
    enteredAt: now,
    changedBy: reqUser._id,
    note: note || (wonReason ? `Won: ${wonReason}` : lostReason ? `Lost: ${lostReason}` : undefined),
  });

  await deal.save();
  return deal;
};

export const getOrDispatchFollowUpReminders = async ({ dispatch = false, ownerEmployeeId = null } = {}) => {
  const policy = await AttendancePolicy.findOne({}).lean();
  const automationEnabled = policy?.automationEnabled ?? false;

  const now = new Date();
  const query = {
    isDeleted: false,
    done: false,
    reminderSent: false,
    dueDate: { $lte: now },
  };
  if (ownerEmployeeId) query.owner = ownerEmployeeId;

  const dueActivities = await CrmActivity.find(query)
    .populate('owner', 'firstName lastName')
    .limit(50)
    .lean();

  if (!dispatch) {
    return {
      automationEnabled,
      blocked: !automationEnabled,
      dueCount: dueActivities.length,
      preview: dueActivities,
    };
  }

  if (!automationEnabled) {
    return {
      automationEnabled: false,
      blocked: true,
      message: 'Automation is currently turned OFF in Settings. Reminder dispatch is blocked; preview returned.',
      dueCount: dueActivities.length,
      preview: dueActivities,
    };
  }

  let sent = 0;
  for (const act of dueActivities) {
    if (!act.owner?._id) continue;
    const ownerUser = await User.findOne({ employee: act.owner._id, isDeleted: { $ne: true } })
      .select('_id')
      .lean();
    if (ownerUser?._id) {
      await notifyUser(ownerUser._id, {
        title: `CRM Follow-up Due: ${act.subject}`,
        message: `Scheduled ${act.type} follow-up is due.`,
        link: act.deal ? `/crm/deals/${act.deal}` : act.lead ? `/crm/leads/${act.lead}` : '/crm',
        type: 'crm',
      });
      await CrmActivity.updateOne({ _id: act._id }, { $set: { reminderSent: true } });
      sent += 1;
    }
  }

  return {
    automationEnabled: true,
    blocked: false,
    sent,
    dueCount: dueActivities.length,
  };
};
