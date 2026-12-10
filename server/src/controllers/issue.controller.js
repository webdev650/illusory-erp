import { z } from 'zod';
import ProjectIssue from '../models/ProjectIssue.js';
import ActiveTimer from '../models/ActiveTimer.js';
import TimeEntry from '../models/TimeEntry.js';
import { logAudit } from '../middleware/audit.js';
import { resolveProjectScope, canAccessProjectById } from '../services/projectModule.service.js';

const ok = (res, data, message = 'OK', status = 200) =>
  res.status(status).json({ success: true, data, message });
const err = (res, message, status = 400) =>
  res.status(status).json({ success: false, data: null, message });

const createIssueSchema = z.object({
  title: z.string().trim().min(2).max(250),
  description: z.string().trim().optional(),
  project: z.string().trim().min(1),
  issueType: z.enum(['bug', 'defect', 'client_feedback', 'risk']).optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  status: z.enum(['open', 'in_progress', 'in_review', 'resolved', 'closed', 'reopened']).optional(),
  owners: z.array(z.string().trim()).optional(),
  assignees: z.array(z.string().trim()).optional(),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  linkedTask: z.string().trim().optional(),
});

export const listIssues = async (req, res) => {
  const scope = await resolveProjectScope(req.user);
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const query = { isDeleted: false };
  if (scope.mode !== 'all') {
    query.project = { $in: scope.allowedProjectIds || [] };
  }
  if (req.query.project) {
    const access = await canAccessProjectById(req.user, req.query.project);
    if (!access.allowed) return err(res, 'Project not found', 404);
    query.project = req.query.project;
  }
  if (req.query.status) query.status = req.query.status;
  if (req.query.issueType) query.issueType = req.query.issueType;
  if (req.query.severity) query.severity = req.query.severity;
  if (req.query.priority) query.priority = req.query.priority;
  if (req.query.owner) query.owners = req.query.owner;
  if (req.query.startDate) query.startDate = { $gte: new Date(req.query.startDate) };
  if (req.query.dueDate) query.dueDate = { $lte: new Date(req.query.dueDate) };
  if (req.query.search) {
    const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = [{ title: rx }, { issueCode: rx }, { description: rx }];
  }

  if (req.query.hasRunningTimer === 'yes' || req.query.hasRunningTimer === 'no') {
    const runningTimers = await ActiveTimer.find({ issue: { $ne: null } }).select('issue').lean();
    const runningIssueIds = runningTimers.map((t) => t.issue);
    query._id = req.query.hasRunningTimer === 'yes' ? { $in: runningIssueIds } : { $nin: runningIssueIds };
  }

  const [items, total, activeTimers] = await Promise.all([
    ProjectIssue.find(query)
      .populate('project', 'name projectCode projectSeries')
      .populate('owners', 'personal.firstName personal.lastName employeeId')
      .populate('assignees', 'personal.firstName personal.lastName employeeId')
      .populate('reporter', 'personal.firstName personal.lastName')
      .populate('linkedTask', 'taskCode title status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ProjectIssue.countDocuments(query),
    ActiveTimer.find({ issue: { $ne: null } }).select('issue employee startedAt').lean(),
  ]);

  const timerByIssue = new Map();
  for (const t of activeTimers) {
    timerByIssue.set(String(t.issue), t);
  }
  const enriched = items.map((item) => ({
    ...item,
    activeTimer: timerByIssue.get(String(item._id)) || null,
  }));

  return ok(res, { items: enriched, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }, 'Issues retrieved');
};

export const getIssueById = async (req, res) => {
  const issue = await ProjectIssue.findOne({ _id: req.params.id, isDeleted: false })
    .populate('project', 'name projectCode')
    .populate('owners', 'personal.firstName personal.lastName employeeId')
    .populate('assignees', 'personal.firstName personal.lastName employeeId')
    .populate('reporter', 'personal.firstName personal.lastName')
    .populate('linkedTask', 'taskCode title status')
    .populate('comments.author', 'email');
  if (!issue) return err(res, 'Issue not found', 404);
  const access = await canAccessProjectById(req.user, issue.project?._id || issue.project);
  if (!access.allowed) return err(res, 'Issue not found', 404);
  return ok(res, issue, 'Issue retrieved');
};

export const createIssue = async (req, res) => {
  const parsed = createIssueSchema.safeParse(req.body);
  if (!parsed.success) return err(res, parsed.error.issues[0]?.message || 'Invalid issue payload', 400);

  const data = parsed.data;
  const access = await canAccessProjectById(req.user, data.project);
  if (!access.allowed) return err(res, 'Project not found', 404);

  const empId = req.user?.employee?._id || req.user?.employee;
  if (!empId) return err(res, 'Employee profile required', 400);

  const issue = await ProjectIssue.create({
    ...data,
    owners: data.owners?.length ? data.owners : [empId],
    reporter: empId,
    startDate: data.startDate ? new Date(data.startDate) : undefined,
    dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
    history: [{ action: 'created', actor: req.user._id, at: new Date() }],
  });

  await logAudit({ req, action: 'CREATE', entity: 'ProjectIssue', entityId: issue._id, changes: { issueCode: issue.issueCode } });
  return ok(res, issue, 'Issue created', 201);
};

export const updateIssue = async (req, res) => {
  const issue = await ProjectIssue.findOne({ _id: req.params.id, isDeleted: false });
  if (!issue) return err(res, 'Issue not found', 404);
  const access = await canAccessProjectById(req.user, issue.project);
  if (!access.allowed) return err(res, 'Issue not found', 404);

  const fields = ['title', 'description', 'issueType', 'severity', 'priority', 'status', 'owners', 'assignees', 'startDate', 'dueDate', 'linkedTask'];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      if (issue[f] !== req.body[f]) {
        issue.history.push({ action: 'updated', field: f, oldValue: issue[f], newValue: req.body[f], actor: req.user._id, at: new Date() });
        issue[f] = req.body[f];
      }
    }
  }
  await issue.save();
  await logAudit({ req, action: 'UPDATE', entity: 'ProjectIssue', entityId: issue._id, changes: req.body });
  return ok(res, issue, 'Issue updated');
};

export const deleteIssue = async (req, res) => {
  const issue = await ProjectIssue.findOne({ _id: req.params.id, isDeleted: false });
  if (!issue) return err(res, 'Issue not found', 404);
  const access = await canAccessProjectById(req.user, issue.project);
  if (!access.allowed) return err(res, 'Issue not found', 404);
  issue.isDeleted = true;
  await issue.save();
  await logAudit({ req, action: 'DELETE', entity: 'ProjectIssue', entityId: issue._id });
  return ok(res, { _id: issue._id }, 'Issue deleted');
};

export const addIssueComment = async (req, res) => {
  const text = String(req.body.text || '').trim();
  if (!text) return err(res, 'Comment text is required', 400);
  const issue = await ProjectIssue.findOne({ _id: req.params.id, isDeleted: false });
  if (!issue) return err(res, 'Issue not found', 404);
  const access = await canAccessProjectById(req.user, issue.project);
  if (!access.allowed) return err(res, 'Issue not found', 404);
  issue.comments.push({ author: req.user._id, text, createdAt: new Date() });
  await issue.save();
  return ok(res, issue, 'Comment added');
};

export const startIssueTimer = async (req, res) => {
  const issue = await ProjectIssue.findOne({ _id: req.params.id, isDeleted: false });
  if (!issue) return err(res, 'Issue not found', 404);
  const access = await canAccessProjectById(req.user, issue.project);
  if (!access.allowed) return err(res, 'Issue not found', 404);
  const empId = req.user?.employee?._id || req.user?.employee;
  if (!empId) return err(res, 'Employee profile required', 400);

  const existing = await ActiveTimer.findOne({ employee: empId });
  if (existing) {
    return err(res, 'You already have a running timer. Stop it before starting a new one.', 409);
  }
  const timer = await ActiveTimer.create({
    employee: empId,
    project: issue.project,
    issue: issue._id,
    description: `${issue.issueCode}: ${issue.title}`,
    startedAt: new Date(),
  });
  return ok(res, timer, 'Issue timer started', 201);
};

export const stopIssueTimer = async (req, res) => {
  const empId = req.user?.employee?._id || req.user?.employee;
  if (!empId) return err(res, 'Employee profile required', 400);
  const timer = await ActiveTimer.findOne({ employee: empId, issue: req.params.id });
  if (!timer) return err(res, 'No running timer found for this issue', 404);

  const endTime = new Date();
  const durationMinutes = Math.max(5, Math.round((endTime.getTime() - new Date(timer.startedAt).getTime()) / 60000));
  const entry = await TimeEntry.create({
    employee: empId,
    date: endTime,
    project: timer.project,
    description: timer.description || 'Issue work',
    startTime: timer.startedAt,
    endTime,
    durationMinutes,
    source: 'timer',
  });
  await ProjectIssue.updateOne({ _id: req.params.id }, { $inc: { loggedMinutes: durationMinutes } });
  await ActiveTimer.deleteOne({ _id: timer._id });
  return ok(res, { entry, durationMinutes }, 'Issue timer stopped and logged');
};
