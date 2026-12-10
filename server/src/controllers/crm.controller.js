import { z } from 'zod';
import CrmLead from '../models/CrmLead.js';
import CrmContact from '../models/CrmContact.js';
import CrmDeal from '../models/CrmDeal.js';
import CrmActivity from '../models/CrmActivity.js';
import CrmSettings from '../models/CrmSettings.js';
import Client from '../models/Client.js';
import Meeting from '../models/Meeting.js';
import { encrypt, mask } from '../utils/crypto.js';
import { logAudit } from '../middleware/audit.js';
import {
  generateLeadNo,
  generateDealNo,
  ensureCrmSettings,
  isEmployeeSuperAdmin,
  buildCrmVisibilityFilter,
  canAccessCrmRecord,
  sanitizeDealForViewer,
  computeLeadScore,
  findLeadDuplicates,
  findAccountDuplicates,
  resolveLeadOwner,
  notifyLeadOwner,
  convertLeadToAccountContactDeal,
  transitionDealStage,
  getOrDispatchFollowUpReminders,
} from '../services/crm.service.js';

const sendSuccess = (res, data, message = 'OK', status = 200) =>
  res.status(status).json({ success: true, data, message });

const sendError = (res, message, status = 400, data = null) =>
  res.status(status).json({ success: false, data, message });

const parsePagination = (query) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  return { page, limit, skip: (page - 1) * limit };
};

const getViewerEmpId = (req) => req.user?.employee?._id || req.user?.employee || null;

const logNonOwnerViewIfNeeded = async (req, entity, record) => {
  const viewerEmpId = getViewerEmpId(req);
  const ownerId = record.owner ? String(record.owner._id || record.owner) : null;
  if (ownerId && (!viewerEmpId || String(viewerEmpId) !== ownerId)) {
    await logAudit({
      req,
      action: 'VIEW_NON_OWNER',
      entity,
      entityId: record._id,
      changes: { owner: ownerId, viewedByEmployee: viewerEmpId },
    });
  }
};

// ======================== ZOD SCHEMAS ========================

const serviceInterestEnum = z.enum([
  'branding',
  'UI/UX',
  'website',
  'app',
  'marketing',
  'video',
  'other',
]);

const createLeadSchema = z.object({
  name: z.string().trim().min(1, 'Lead name is required').max(150),
  company: z.string().trim().max(200).optional(),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional(),
  designation: z.string().trim().max(120).optional(),
  source: z.string().trim().optional(),
  campaign: z.string().trim().optional(),
  utm: z
    .object({
      source: z.string().trim().optional(),
      medium: z.string().trim().optional(),
      campaign: z.string().trim().optional(),
      term: z.string().trim().optional(),
      content: z.string().trim().optional(),
    })
    .optional(),
  serviceInterest: z.array(serviceInterestEnum).optional(),
  budgetMinPaise: z.number().int().min(0).optional(),
  budgetMaxPaise: z.number().int().min(0).optional(),
  timeline: z.string().trim().optional(),
  location: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  owner: z.string().trim().optional(),
  tags: z.array(z.string().trim()).optional(),
  createdFrom: z.enum(['manual', 'website', 'import', 'referral']).optional(),
  consent: z
    .object({
      given: z.boolean(),
      source: z.string().trim().optional(),
      note: z.string().trim().optional(),
    })
    .optional(),
  allowDuplicate: z.boolean().optional(),
});

const updateLeadSchema = createLeadSchema.partial().extend({
  status: z
    .enum(['new', 'contacted', 'qualified', 'nurturing', 'unqualified', 'converted', 'lost'])
    .optional(),
  lostReason: z.string().trim().optional(),
  score: z.number().int().min(0).max(100).optional(),
  sharedWith: z.array(z.string().trim()).optional(),
});

const assignLeadSchema = z.object({
  owner: z.string().trim().min(1, 'New owner is required'),
  reason: z.string().trim().min(3, 'Reason is required for reassignment'),
});

const bulkAssignSchema = z.object({
  leadIds: z.array(z.string().trim().min(1)).min(1),
  owner: z.string().trim().min(1, 'New owner is required'),
  reason: z.string().trim().min(3, 'Reason is required for bulk reassignment'),
});

const convertLeadSchema = z.object({
  companyName: z.string().trim().optional(),
  existingAccountId: z.string().trim().optional(),
  reuseDuplicateAccount: z.boolean().optional(),
  dealTitle: z.string().trim().optional(),
  pipeline: z.string().trim().optional(),
  stage: z.string().trim().optional(),
  valuePaise: z.number().int().min(0).optional(),
  probability: z.number().int().min(0).max(100).optional(),
  expectedCloseDate: z.string().datetime().optional().or(z.string().trim().optional()),
  owner: z.string().trim().optional(),
  serviceLines: z
    .array(
      z.object({
        service: z.string().trim().min(1),
        description: z.string().trim().optional(),
        amountPaise: z.number().int().min(0).default(0),
      })
    )
    .optional(),
});

const accountSchema = z.object({
  name: z.string().trim().min(1, 'Account name is required').max(150),
  companyName: z.string().trim().max(200).optional(),
  contactPerson: z.string().trim().max(120).optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  phone: z.string().trim().optional(),
  website: z.string().trim().optional(),
  industry: z.string().trim().optional(),
  size: z.string().trim().optional(),
  gstin: z.string().trim().optional(),
  gstNumber: z.string().trim().optional(),
  pan: z.string().trim().optional(),
  address: z.string().trim().optional(),
  state: z.string().trim().optional(),
  billingAddress: z
    .object({
      line1: z.string().trim().optional(),
      line2: z.string().trim().optional(),
      city: z.string().trim().optional(),
      state: z.string().trim().optional(),
      pincode: z.string().trim().optional(),
      country: z.string().trim().optional(),
    })
    .optional(),
  shippingAddress: z
    .object({
      line1: z.string().trim().optional(),
      line2: z.string().trim().optional(),
      city: z.string().trim().optional(),
      state: z.string().trim().optional(),
      pincode: z.string().trim().optional(),
      country: z.string().trim().optional(),
    })
    .optional(),
  status: z.enum(['prospect', 'active', 'past', 'inactive']).optional(),
  healthNotes: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  owner: z.string().trim().optional(),
  sharedWith: z.array(z.string().trim()).optional(),
  tags: z.array(z.string().trim()).optional(),
  allowDuplicate: z.boolean().optional(),
});

const contactSchema = z.object({
  name: z.string().trim().min(1, 'Contact name is required').max(150),
  role: z.string().trim().max(120).optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  phone: z.string().trim().optional(),
  whatsapp: z.string().trim().optional(),
  isDecisionMaker: z.boolean().optional(),
  preferredChannel: z.enum(['email', 'phone', 'whatsapp', 'meeting']).optional(),
  birthday: z.string().optional(),
  account: z.string().trim().min(1, 'Account ID is required'),
  owner: z.string().trim().optional(),
  sharedWith: z.array(z.string().trim()).optional(),
  notes: z.string().trim().optional(),
});

const dealSchema = z.object({
  title: z.string().trim().min(1, 'Deal title is required').max(200),
  account: z.string().trim().min(1, 'Account ID is required'),
  contact: z.string().trim().optional(),
  owner: z.string().trim().optional(),
  sharedWith: z.array(z.string().trim()).optional(),
  serviceLines: z
    .array(
      z.object({
        service: z.string().trim().min(1),
        description: z.string().trim().optional(),
        amountPaise: z.number().int().min(0).default(0),
      })
    )
    .optional(),
  valuePaise: z.number().int().min(0).optional(),
  probability: z.number().int().min(0).max(100).optional(),
  expectedCloseDate: z.string().optional(),
  pipeline: z.string().trim().optional(),
  stage: z.string().trim().optional(),
  nextStep: z.string().trim().optional(),
  competitors: z.array(z.string().trim()).optional(),
});

const transitionDealSchema = z.object({
  stage: z.string().trim().min(1, 'Target stage is required'),
  wonReason: z.string().trim().optional(),
  lostReason: z.string().trim().optional(),
  createProject: z.boolean().optional(),
  projectManagerId: z.string().trim().optional(),
  note: z.string().trim().optional(),
});

const activitySchema = z.object({
  type: z.enum(['call', 'meeting', 'email', 'WhatsApp', 'note', 'task', 'site visit']),
  subject: z.string().trim().min(1, 'Subject is required').max(200),
  notes: z.string().trim().optional(),
  outcome: z.string().trim().optional(),
  activityAt: z.string().optional(),
  durationMinutes: z.number().int().min(0).optional(),
  dueDate: z.string().optional(),
  lead: z.string().trim().optional(),
  contact: z.string().trim().optional(),
  account: z.string().trim().optional(),
  deal: z.string().trim().optional(),
  done: z.boolean().optional(),
  createMeeting: z.boolean().optional(),
  meetingLocationType: z.enum(['room', 'online', 'hybrid']).optional(),
  meetingLink: z.string().trim().optional(),
});

// ======================== SETTINGS ========================

export const getCrmSettings = async (req, res) => {
  const settings = await ensureCrmSettings();
  return sendSuccess(res, settings, 'CRM settings loaded');
};

export const updateCrmSettings = async (req, res) => {
  const settings = await ensureCrmSettings();
  const allowedFields = [
    'pipelines',
    'leadSources',
    'serviceCatalogue',
    'scoringRules',
    'assignmentRules',
    'roundRobinPool',
    'salesCanSeeTeamTotals',
    'lostReasons',
  ];
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      settings[field] = req.body[field];
    }
  }
  await settings.save();
  await logAudit({ req, action: 'UPDATE', entity: 'CrmSettings', entityId: settings._id, changes: req.body });
  return sendSuccess(res, settings, 'CRM settings updated');
};

// ======================== LEADS ========================

export const listLeads = async (req, res) => {
  const { filter } = await buildCrmVisibilityFilter(req.user);
  const { page, limit, skip } = parsePagination(req.query);

  if (req.query.status) filter.status = req.query.status;
  if (req.query.source) filter.source = req.query.source;
  if (req.query.owner) filter.owner = req.query.owner;
  if (req.query.search) {
    const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ name: rx }, { company: rx }, { email: rx }, { leadNo: rx }] },
    ];
  }

  const [items, total] = await Promise.all([
    CrmLead.find(filter)
      .populate('owner', 'firstName lastName employeeId')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    CrmLead.countDocuments(filter),
  ]);

  return sendSuccess(
    res,
    { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
    'Leads retrieved'
  );
};

export const getLeadById = async (req, res) => {
  const lead = await CrmLead.findById(req.params.id)
    .populate('owner', 'firstName lastName employeeId')
    .populate('convertedTo.account', 'name companyName status')
    .populate('convertedTo.contact', 'name email phone')
    .populate('convertedTo.deal', 'dealNo title stage valuePaise');

  const access = await canAccessCrmRecord(req.user, lead);
  if (!access.allowed) {
    return sendError(res, 'Lead not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }
  await logNonOwnerViewIfNeeded(req, 'CrmLead', lead);
  return sendSuccess(res, lead, 'Lead retrieved');
};

export const createLead = async (req, res) => {
  const parsed = createLeadSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid lead payload', 400);
  }
  const data = parsed.data;
  const settings = await ensureCrmSettings();

  const duplicates = await findLeadDuplicates({
    email: data.email,
    phone: data.phone,
    company: data.company,
  });

  if (duplicates.length > 0 && !data.allowDuplicate) {
    return sendError(
      res,
      'Possible duplicate lead detected. Pass allowDuplicate: true or merge instead.',
      409,
      { duplicates }
    );
  }

  const fallbackEmpId = getViewerEmpId(req);
  const ownerId = await resolveLeadOwner({
    leadData: data,
    settings,
    explicitOwnerId: data.owner,
    fallbackEmployeeId: fallbackEmpId,
  });
  const isProtected = ownerId ? await isEmployeeSuperAdmin(ownerId) : false;
  const leadNo = await generateLeadNo();
  const score = computeLeadScore(data, settings);

  const lead = await CrmLead.create({
    ...data,
    email: data.email || undefined,
    leadNo,
    owner: ownerId,
    isProtected,
    score,
    duplicateOf: duplicates[0]?._id || null,
    consent: data.consent
      ? { ...data.consent, recordedAt: new Date() }
      : undefined,
    createdBy: req.user._id,
    history: [
      {
        action: 'created',
        note: `Lead ${leadNo} created (${data.createdFrom || 'manual'})`,
        actor: req.user._id,
        at: new Date(),
      },
    ],
  });

  if (ownerId) {
    await notifyLeadOwner(ownerId, lead);
  }

  await logAudit({ req, action: 'CREATE', entity: 'CrmLead', entityId: lead._id, changes: { leadNo } });
  return sendSuccess(res, { lead, duplicates }, 'Lead created', 201);
};

export const updateLead = async (req, res) => {
  const parsed = updateLeadSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid update payload', 400);
  }
  const lead = await CrmLead.findById(req.params.id);
  const access = await canAccessCrmRecord(req.user, lead);
  if (!access.allowed) {
    return sendError(res, 'Lead not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }

  const updates = parsed.data;
  if (updates.status === 'lost' && !updates.lostReason && !lead.lostReason) {
    return sendError(res, 'Lost reason is required when marking a lead as lost', 400);
  }

  if (updates.owner && String(updates.owner) !== String(lead.owner)) {
    return sendError(res, 'Use the assign endpoint with a mandatory reason to change owner', 400);
  }

  for (const [key, val] of Object.entries(updates)) {
    if (key === 'allowDuplicate' || key === 'owner') continue;
    if (lead[key] !== val) {
      lead.history.push({
        action: 'updated',
        field: key,
        oldValue: lead[key],
        newValue: val,
        actor: req.user._id,
        at: new Date(),
      });
      lead[key] = val === '' && key === 'email' ? undefined : val;
    }
  }

  if (updates.score === undefined) {
    const settings = await ensureCrmSettings();
    lead.score = computeLeadScore(lead, settings);
  }

  await lead.save();
  await logAudit({ req, action: 'UPDATE', entity: 'CrmLead', entityId: lead._id, changes: updates });
  return sendSuccess(res, lead, 'Lead updated');
};

export const deleteLead = async (req, res) => {
  const lead = await CrmLead.findById(req.params.id);
  const access = await canAccessCrmRecord(req.user, lead);
  if (!access.allowed) {
    return sendError(res, 'Lead not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }
  lead.isDeleted = true;
  lead.history.push({ action: 'deleted', actor: req.user._id, at: new Date() });
  await lead.save();
  await logAudit({ req, action: 'DELETE', entity: 'CrmLead', entityId: lead._id, changes: { isDeleted: true } });
  return sendSuccess(res, { _id: lead._id }, 'Lead soft-deleted');
};

export const assignLead = async (req, res) => {
  const parsed = assignLeadSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Owner and reason are required', 400);
  }
  const lead = await CrmLead.findById(req.params.id);
  const access = await canAccessCrmRecord(req.user, lead);
  if (!access.allowed) {
    return sendError(res, 'Lead not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }

  const prevOwner = lead.owner;
  lead.owner = parsed.data.owner;
  lead.isProtected = await isEmployeeSuperAdmin(parsed.data.owner);
  lead.history.push({
    action: 'reassigned',
    field: 'owner',
    oldValue: prevOwner,
    newValue: parsed.data.owner,
    note: parsed.data.reason,
    actor: req.user._id,
    at: new Date(),
  });
  await lead.save();
  await notifyLeadOwner(parsed.data.owner, lead, 'Lead Reassigned');
  await logAudit({
    req,
    action: 'ASSIGN',
    entity: 'CrmLead',
    entityId: lead._id,
    changes: { from: prevOwner, to: parsed.data.owner, reason: parsed.data.reason },
  });
  return sendSuccess(res, lead, 'Lead reassigned');
};

export const bulkAssignLeads = async (req, res) => {
  const parsed = bulkAssignSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid bulk assign payload', 400);
  }
  const { leadIds, owner, reason } = parsed.data;
  const isProtected = await isEmployeeSuperAdmin(owner);
  const { filter } = await buildCrmVisibilityFilter(req.user);

  const leads = await CrmLead.find({ ...filter, _id: { $in: leadIds } });
  let updatedCount = 0;
  for (const lead of leads) {
    const prevOwner = lead.owner;
    lead.owner = owner;
    lead.isProtected = isProtected;
    lead.history.push({
      action: 'bulk_reassigned',
      field: 'owner',
      oldValue: prevOwner,
      newValue: owner,
      note: reason,
      actor: req.user._id,
      at: new Date(),
    });
    await lead.save();
    await logAudit({
      req,
      action: 'BULK_ASSIGN',
      entity: 'CrmLead',
      entityId: lead._id,
      changes: { from: prevOwner, to: owner, reason },
    });
    updatedCount += 1;
  }

  return sendSuccess(res, { updatedCount }, `Reassigned ${updatedCount} leads`);
};

export const mergeLeads = async (req, res) => {
  const { sourceLeadId } = req.body;
  if (!sourceLeadId) return sendError(res, 'sourceLeadId is required', 400);

  const [target, source] = await Promise.all([
    CrmLead.findById(req.params.id),
    CrmLead.findById(sourceLeadId),
  ]);

  const accessTarget = await canAccessCrmRecord(req.user, target);
  const accessSource = await canAccessCrmRecord(req.user, source);
  if (!accessTarget.allowed || !accessSource.allowed) {
    return sendError(res, 'Lead not found or inaccessible', 404);
  }
  if (String(target._id) === String(source._id)) {
    return sendError(res, 'Cannot merge a lead into itself', 400);
  }

  target.email = target.email || source.email;
  target.phone = target.phone || source.phone;
  target.company = target.company || source.company;
  target.designation = target.designation || source.designation;
  target.serviceInterest = Array.from(new Set([...(target.serviceInterest || []), ...(source.serviceInterest || [])]));
  target.tags = Array.from(new Set([...(target.tags || []), ...(source.tags || [])]));
  if (source.notes) target.notes = target.notes ? `${target.notes}\n[Merged ${source.leadNo}]: ${source.notes}` : source.notes;
  target.history.push(...source.history, {
    action: 'merged',
    note: `Merged duplicate lead ${source.leadNo} into ${target.leadNo}`,
    actor: req.user._id,
    at: new Date(),
  });
  await target.save();

  await CrmActivity.updateMany({ lead: source._id }, { $set: { lead: target._id } });
  source.isDeleted = true;
  source.duplicateOf = target._id;
  await source.save();

  await logAudit({
    req,
    action: 'MERGE',
    entity: 'CrmLead',
    entityId: target._id,
    changes: { mergedFrom: source._id, sourceLeadNo: source.leadNo },
  });

  return sendSuccess(res, target, 'Leads merged successfully');
};

export const convertLead = async (req, res) => {
  const parsed = convertLeadSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid conversion payload', 400);
  }
  const lead = await CrmLead.findById(req.params.id);
  const access = await canAccessCrmRecord(req.user, lead);
  if (!access.allowed) {
    return sendError(res, 'Lead not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }

  const result = await convertLeadToAccountContactDeal({
    lead,
    payload: parsed.data,
    reqUser: req.user,
  });

  if (!result.alreadyConverted) {
    await logAudit({
      req,
      action: 'CONVERT',
      entity: 'CrmLead',
      entityId: lead._id,
      changes: {
        account: result.account._id,
        contact: result.contact._id,
        deal: result.deal._id,
      },
    });
  }

  return sendSuccess(
    res,
    {
      lead: result.lead,
      account: result.account,
      contact: result.contact,
      deal: sanitizeDealForViewer(result.deal, req.user),
      alreadyConverted: result.alreadyConverted,
    },
    result.alreadyConverted ? 'Lead was already converted' : 'Lead converted to Account, Contact, and Deal'
  );
};

// ======================== ACCOUNTS (Client) ========================

export const listAccounts = async (req, res) => {
  const { filter } = await buildCrmVisibilityFilter(req.user);
  const { page, limit, skip } = parsePagination(req.query);
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) {
    const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ name: rx }, { companyName: rx }, { email: rx }, { gstin: rx }] },
    ];
  }

  const [items, total] = await Promise.all([
    Client.find(filter).populate('owner', 'firstName lastName').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Client.countDocuments(filter),
  ]);

  return sendSuccess(
    res,
    { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
    'Accounts retrieved'
  );
};

export const getAccountById = async (req, res) => {
  const account = await Client.findById(req.params.id).populate('owner', 'firstName lastName');
  const access = await canAccessCrmRecord(req.user, account);
  if (!access.allowed) {
    return sendError(res, 'Account not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }
  await logNonOwnerViewIfNeeded(req, 'Client', account);
  return sendSuccess(res, account, 'Account retrieved');
};

export const createAccount = async (req, res) => {
  const parsed = accountSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid account payload', 400);
  }
  const data = parsed.data;
  const duplicates = await findAccountDuplicates({
    companyName: data.companyName || data.name,
    name: data.name,
    email: data.email,
    phone: data.phone,
    gstin: data.gstin || data.gstNumber,
  });
  if (duplicates.length > 0 && !data.allowDuplicate) {
    return sendError(res, 'Duplicate account detected', 409, { duplicates });
  }

  const ownerId = data.owner || getViewerEmpId(req);
  const isProtected = ownerId ? await isEmployeeSuperAdmin(ownerId) : false;
  const gst = (data.gstin || data.gstNumber || '').toUpperCase() || undefined;

  const account = await Client.create({
    ...data,
    email: data.email || undefined,
    gstin: gst,
    gstNumber: gst,
    panEncrypted: data.pan ? encrypt(data.pan.toUpperCase()) : undefined,
    panMasked: data.pan ? mask(data.pan.toUpperCase(), { visibleStart: 5, visibleEnd: 1 }) : undefined,
    owner: ownerId,
    isProtected,
    createdBy: req.user._id,
  });

  await logAudit({ req, action: 'CREATE', entity: 'Client', entityId: account._id, changes: { name: account.name } });
  return sendSuccess(res, account, 'Account created', 201);
};

export const updateAccount = async (req, res) => {
  const parsed = accountSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid account update', 400);
  }
  const account = await Client.findById(req.params.id);
  const access = await canAccessCrmRecord(req.user, account);
  if (!access.allowed) {
    return sendError(res, 'Account not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }

  const updates = parsed.data;
  if (updates.pan) {
    account.panEncrypted = encrypt(updates.pan.toUpperCase());
    account.panMasked = mask(updates.pan.toUpperCase(), { visibleStart: 5, visibleEnd: 1 });
    delete updates.pan;
  }
  if (updates.gstin || updates.gstNumber) {
    const gst = (updates.gstin || updates.gstNumber).toUpperCase();
    account.gstin = gst;
    account.gstNumber = gst;
  }
  if (updates.owner) {
    account.isProtected = await isEmployeeSuperAdmin(updates.owner);
  }
  Object.assign(account, updates);
  await account.save();
  await logAudit({ req, action: 'UPDATE', entity: 'Client', entityId: account._id, changes: updates });
  return sendSuccess(res, account, 'Account updated');
};

export const deleteAccount = async (req, res) => {
  const account = await Client.findById(req.params.id);
  const access = await canAccessCrmRecord(req.user, account);
  if (!access.allowed) {
    return sendError(res, 'Account not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }
  account.isDeleted = true;
  await account.save();
  await logAudit({ req, action: 'DELETE', entity: 'Client', entityId: account._id, changes: { isDeleted: true } });
  return sendSuccess(res, { _id: account._id }, 'Account soft-deleted');
};

// ======================== CONTACTS ========================

export const listContacts = async (req, res) => {
  const { filter } = await buildCrmVisibilityFilter(req.user);
  const { page, limit, skip } = parsePagination(req.query);
  if (req.query.account) filter.account = req.query.account;

  const [items, total] = await Promise.all([
    CrmContact.find(filter)
      .populate('account', 'name companyName')
      .populate('owner', 'firstName lastName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    CrmContact.countDocuments(filter),
  ]);
  return sendSuccess(
    res,
    { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
    'Contacts retrieved'
  );
};

export const getContactById = async (req, res) => {
  const contact = await CrmContact.findById(req.params.id)
    .populate('account', 'name companyName')
    .populate('owner', 'firstName lastName');
  const access = await canAccessCrmRecord(req.user, contact);
  if (!access.allowed) {
    return sendError(res, 'Contact not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }
  return sendSuccess(res, contact, 'Contact retrieved');
};

export const createContact = async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid contact payload', 400);
  }
  const data = parsed.data;
  const ownerId = data.owner || getViewerEmpId(req);
  const isProtected = ownerId ? await isEmployeeSuperAdmin(ownerId) : false;

  const contact = await CrmContact.create({
    ...data,
    email: data.email || undefined,
    birthday: data.birthday ? new Date(data.birthday) : undefined,
    owner: ownerId,
    isProtected,
    createdBy: req.user._id,
  });
  return sendSuccess(res, contact, 'Contact created', 201);
};

export const updateContact = async (req, res) => {
  const parsed = contactSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid contact update', 400);
  }
  const contact = await CrmContact.findById(req.params.id);
  const access = await canAccessCrmRecord(req.user, contact);
  if (!access.allowed) {
    return sendError(res, 'Contact not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }
  Object.assign(contact, parsed.data);
  await contact.save();
  return sendSuccess(res, contact, 'Contact updated');
};

export const deleteContact = async (req, res) => {
  const contact = await CrmContact.findById(req.params.id);
  const access = await canAccessCrmRecord(req.user, contact);
  if (!access.allowed) {
    return sendError(res, 'Contact not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }
  contact.isDeleted = true;
  await contact.save();
  return sendSuccess(res, { _id: contact._id }, 'Contact soft-deleted');
};

// ======================== DEALS ========================

export const listDeals = async (req, res) => {
  const { filter } = await buildCrmVisibilityFilter(req.user);
  const { page, limit, skip } = parsePagination(req.query);
  if (req.query.pipeline) filter.pipeline = req.query.pipeline;
  if (req.query.stage) filter.stage = req.query.stage;
  if (req.query.account) filter.account = req.query.account;

  const [rawItems, total] = await Promise.all([
    CrmDeal.find(filter)
      .populate('account', 'name companyName')
      .populate('contact', 'name email phone')
      .populate('owner', 'firstName lastName')
      .populate('linkedProject', 'projectCode name status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    CrmDeal.countDocuments(filter),
  ]);

  const items = rawItems.map((d) => sanitizeDealForViewer(d, req.user));
  return sendSuccess(
    res,
    { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
    'Deals retrieved'
  );
};

export const getDealById = async (req, res) => {
  const deal = await CrmDeal.findById(req.params.id)
    .populate('account', 'name companyName status')
    .populate('contact', 'name email phone role')
    .populate('owner', 'firstName lastName')
    .populate('linkedProject', 'projectCode name status');
  const access = await canAccessCrmRecord(req.user, deal);
  if (!access.allowed) {
    return sendError(res, 'Deal not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }
  await logNonOwnerViewIfNeeded(req, 'CrmDeal', deal);
  return sendSuccess(res, sanitizeDealForViewer(deal, req.user), 'Deal retrieved');
};

export const createDeal = async (req, res) => {
  const parsed = dealSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid deal payload', 400);
  }
  const data = parsed.data;
  const settings = await ensureCrmSettings();
  const pipelineName = data.pipeline || settings.pipelines[0]?.name || 'Projects';
  const pipelineObj = settings.pipelines.find((p) => p.name === pipelineName) || settings.pipelines[0];
  const initialStage = data.stage || pipelineObj?.stages?.[0]?.name || 'New';
  const stageMeta = pipelineObj?.stages?.find((s) => s.name === initialStage);

  const ownerId = data.owner || getViewerEmpId(req);
  const isProtected = ownerId ? await isEmployeeSuperAdmin(ownerId) : false;
  const dealNo = await generateDealNo();
  const computedValue =
    data.valuePaise !== undefined
      ? data.valuePaise
      : (data.serviceLines || []).reduce((acc, s) => acc + (s.amountPaise || 0), 0);

  const deal = await CrmDeal.create({
    ...data,
    dealNo,
    pipeline: pipelineName,
    stage: initialStage,
    probability: data.probability ?? stageMeta?.probability ?? 10,
    valuePaise: computedValue,
    currency: 'INR',
    expectedCloseDate: data.expectedCloseDate ? new Date(data.expectedCloseDate) : undefined,
    owner: ownerId,
    isProtected,
    stageEnteredAt: new Date(),
    stageHistory: [{ stage: initialStage, enteredAt: new Date(), changedBy: req.user._id }],
    createdBy: req.user._id,
  });

  await logAudit({ req, action: 'CREATE', entity: 'CrmDeal', entityId: deal._id, changes: { dealNo } });
  return sendSuccess(res, sanitizeDealForViewer(deal, req.user), 'Deal created', 201);
};

export const updateDeal = async (req, res) => {
  const parsed = dealSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid deal update', 400);
  }
  const deal = await CrmDeal.findById(req.params.id);
  const access = await canAccessCrmRecord(req.user, deal);
  if (!access.allowed) {
    return sendError(res, 'Deal not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }
  const updates = parsed.data;
  if (updates.owner) {
    deal.isProtected = await isEmployeeSuperAdmin(updates.owner);
  }
  Object.assign(deal, updates);
  await deal.save();
  await logAudit({ req, action: 'UPDATE', entity: 'CrmDeal', entityId: deal._id, changes: updates });
  return sendSuccess(res, sanitizeDealForViewer(deal, req.user), 'Deal updated');
};

export const transitionDeal = async (req, res) => {
  const parsed = transitionDealSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid transition payload', 400);
  }
  const { stage, wonReason, lostReason, createProject, projectManagerId, note } = parsed.data;

  if (stage === 'Won' && !wonReason) {
    return sendError(res, 'wonReason is required to mark a deal as Won', 400);
  }
  if (stage === 'Lost' && !lostReason) {
    return sendError(res, 'lostReason is required to mark a deal as Lost', 400);
  }

  const deal = await CrmDeal.findById(req.params.id);
  const access = await canAccessCrmRecord(req.user, deal);
  if (!access.allowed) {
    return sendError(res, 'Deal not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }

  const updated = await transitionDealStage({
    deal,
    nextStage: stage,
    reqUser: req.user,
    wonReason,
    lostReason,
    createProject,
    projectManagerId,
    note,
  });

  await logAudit({
    req,
    action: 'STAGE_CHANGE',
    entity: 'CrmDeal',
    entityId: deal._id,
    changes: { stage, wonReason, lostReason, linkedProject: updated.linkedProject },
  });

  return sendSuccess(res, sanitizeDealForViewer(updated, req.user), `Deal moved to ${stage}`);
};

export const deleteDeal = async (req, res) => {
  const deal = await CrmDeal.findById(req.params.id);
  const access = await canAccessCrmRecord(req.user, deal);
  if (!access.allowed) {
    return sendError(res, 'Deal not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }
  deal.isDeleted = true;
  await deal.save();
  await logAudit({ req, action: 'DELETE', entity: 'CrmDeal', entityId: deal._id, changes: { isDeleted: true } });
  return sendSuccess(res, { _id: deal._id }, 'Deal soft-deleted');
};

// ======================== ACTIVITIES ========================

export const listActivities = async (req, res) => {
  const { filter } = await buildCrmVisibilityFilter(req.user);
  const { page, limit, skip } = parsePagination(req.query);
  if (req.query.lead) filter.lead = req.query.lead;
  if (req.query.deal) filter.deal = req.query.deal;
  if (req.query.account) filter.account = req.query.account;
  if (req.query.contact) filter.contact = req.query.contact;
  if (req.query.done !== undefined) filter.done = req.query.done === 'true';

  const [items, total] = await Promise.all([
    CrmActivity.find(filter)
      .populate('owner', 'firstName lastName')
      .populate('linkedMeeting', 'title startAt endAt locationType')
      .sort({ activityAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    CrmActivity.countDocuments(filter),
  ]);

  return sendSuccess(
    res,
    { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
    'Activities retrieved'
  );
};

export const createActivity = async (req, res) => {
  const parsed = activitySchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid activity payload', 400);
  }
  const data = parsed.data;
  const ownerId = getViewerEmpId(req);
  const isProtected = ownerId ? await isEmployeeSuperAdmin(ownerId) : false;

  const attachments = (req.files || []).map((f) => ({
    name: f.originalname,
    url: f.path || f.secure_url || '',
    publicId: f.filename || f.public_id || '',
    size: f.size,
    mimeType: f.mimetype,
  }));

  let linkedMeeting = null;
  if (data.type === 'meeting' && data.createMeeting && ownerId) {
    const startAt = data.activityAt ? new Date(data.activityAt) : new Date();
    const duration = data.durationMinutes || 30;
    const endAt = new Date(startAt.getTime() + duration * 60000);
    const meeting = await Meeting.create({
      title: data.subject,
      organiser: ownerId,
      organiserUser: req.user._id,
      attendees: [{ employee: ownerId, response: 'accepted' }],
      startAt,
      endAt,
      locationType: data.meetingLocationType || 'online',
      meetingLink: data.meetingLink || '',
      agenda: data.notes || '',
    });
    linkedMeeting = meeting._id;
  }

  const activity = await CrmActivity.create({
    ...data,
    activityAt: data.activityAt ? new Date(data.activityAt) : new Date(),
    dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
    doneAt: data.done ? new Date() : undefined,
    owner: ownerId,
    isProtected,
    attachments,
    linkedMeeting,
    createdBy: req.user._id,
  });

  return sendSuccess(res, activity, 'Activity logged', 201);
};

export const updateActivity = async (req, res) => {
  const activity = await CrmActivity.findById(req.params.id);
  const access = await canAccessCrmRecord(req.user, activity);
  if (!access.allowed) {
    return sendError(res, 'Activity not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }
  const { done, outcome, notes, subject } = req.body;
  if (done !== undefined) {
    activity.done = Boolean(done);
    activity.doneAt = activity.done ? new Date() : undefined;
  }
  if (outcome !== undefined) activity.outcome = outcome;
  if (notes !== undefined) activity.notes = notes;
  if (subject !== undefined) activity.subject = subject;
  await activity.save();
  return sendSuccess(res, activity, 'Activity updated');
};

export const deleteActivity = async (req, res) => {
  const activity = await CrmActivity.findById(req.params.id);
  const access = await canAccessCrmRecord(req.user, activity);
  if (!access.allowed) {
    return sendError(res, 'Activity not found', access.reason === 'protected' || access.reason === 'not_found' ? 404 : 403);
  }
  activity.isDeleted = true;
  await activity.save();
  return sendSuccess(res, { _id: activity._id }, 'Activity soft-deleted');
};

export const previewReminders = async (req, res) => {
  const ownerEmpId = req.query.mine === 'true' ? getViewerEmpId(req) : null;
  const result = await getOrDispatchFollowUpReminders({ dispatch: false, ownerEmployeeId: ownerEmpId });
  return sendSuccess(res, result, 'Follow-up reminder preview');
};

export const dispatchReminders = async (req, res) => {
  const result = await getOrDispatchFollowUpReminders({ dispatch: true });
  return sendSuccess(res, result, result.blocked ? result.message : 'Reminders dispatched');
};
