import { z } from 'zod';
import ProjectConfig from '../models/ProjectConfig.js';
import ProjectWorkflow from '../models/ProjectWorkflow.js';
import TestScenario from '../models/TestScenario.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import ProjectIssue from '../models/ProjectIssue.js';
import ProjectRelease from '../models/ProjectRelease.js';
import Meeting from '../models/Meeting.js';
import ActiveTimer from '../models/ActiveTimer.js';
import TimeEntry from '../models/TimeEntry.js';
import Counter from '../models/Counter.js';
import { logAudit } from '../middleware/audit.js';
import { ensureProjectModuleDefaults } from '../services/projectSeed.service.js';
import {
  resolveProjectScope,
  stripProjectBudget,
  getPermSet,
} from '../services/projectModule.service.js';
import { enforceMinGroupSize } from '../services/visibility.service.js';

const ok = (res, data, message = 'OK', status = 200) =>
  res.status(status).json({ success: true, data, message });

const err = (res, message, status = 400) =>
  res.status(status).json({ success: false, data: null, message });

export const getProjectConfig = async (req, res) => {
  const config = await ensureProjectModuleDefaults();
  const [workflows, testScenarios] = await Promise.all([
    ProjectWorkflow.find({ isActive: true }).sort({ category: 1, name: 1 }).lean(),
    TestScenario.find({ isActive: true }).sort({ order: 1, code: 1 }).lean(),
  ]);
  return ok(res, { config, workflows, testScenarios }, 'Project configuration loaded');
};

export const updateProjectConfig = async (req, res) => {
  const config = await ensureProjectModuleDefaults();
  const allowed = [
    'companies',
    'taskTypes',
    'priorities',
    'labels',
    'issueTypes',
    'issueSeverities',
    'projectCategories',
    'releasePlatforms',
  ];
  for (const field of allowed) {
    if (req.body[field] !== undefined) {
      config[field] = req.body[field];
    }
  }
  config.isSample = false;
  await config.save();
  await logAudit({ req, action: 'UPDATE', entity: 'ProjectConfig', entityId: config._id, changes: req.body });
  return ok(res, config, 'Project configuration updated');
};

// ======================== WORKFLOWS ========================

const workflowSchema = z.object({
  key: z.string().trim().min(2).optional(),
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(1),
  isDefaultForCategory: z.boolean().optional(),
  statuses: z
    .array(
      z.object({
        key: z.string().trim().min(1),
        name: z.string().trim().min(1),
        color: z.string().trim().optional(),
        order: z.number().int(),
        type: z.enum(['open', 'active', 'review', 'blocked', 'done']),
        wipLimit: z.number().int().min(0).optional(),
      })
    )
    .min(2),
  transitions: z
    .array(
      z.object({
        from: z.string().trim().min(1),
        to: z.string().trim().min(1),
        allowedRoles: z.array(z.string().trim()).optional(),
        allowedEmployees: z.array(z.string().trim()).optional(),
      })
    )
    .optional(),
});

export const listWorkflows = async (req, res) => {
  await ensureProjectModuleDefaults();
  const items = await ProjectWorkflow.find({}).sort({ category: 1, name: 1 }).lean();
  return ok(res, items, 'Workflows retrieved');
};

export const createWorkflow = async (req, res) => {
  const parsed = workflowSchema.safeParse(req.body);
  if (!parsed.success) {
    return err(res, parsed.error.issues[0]?.message || 'Invalid workflow payload', 400);
  }
  const data = parsed.data;
  const key = data.key || `${data.category.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`;
  if (data.isDefaultForCategory) {
    await ProjectWorkflow.updateMany({ category: data.category }, { $set: { isDefaultForCategory: false } });
  }
  const wf = await ProjectWorkflow.create({
    ...data,
    key,
    isSample: false,
    createdBy: req.user._id,
  });
  await logAudit({ req, action: 'CREATE', entity: 'ProjectWorkflow', entityId: wf._id, changes: { name: wf.name } });
  return ok(res, wf, 'Workflow created', 201);
};

export const updateWorkflow = async (req, res) => {
  const wf = await ProjectWorkflow.findById(req.params.id);
  if (!wf) return err(res, 'Workflow not found', 404);
  if (req.body.isDefaultForCategory) {
    await ProjectWorkflow.updateMany(
      { category: req.body.category || wf.category, _id: { $ne: wf._id } },
      { $set: { isDefaultForCategory: false } }
    );
  }
  Object.assign(wf, req.body, { isSample: false });
  await wf.save();
  await logAudit({ req, action: 'UPDATE', entity: 'ProjectWorkflow', entityId: wf._id, changes: req.body });
  return ok(res, wf, 'Workflow updated');
};

export const deleteWorkflow = async (req, res) => {
  const wf = await ProjectWorkflow.findById(req.params.id);
  if (!wf) return err(res, 'Workflow not found', 404);
  wf.isActive = false;
  await wf.save();
  await logAudit({ req, action: 'DEACTIVATE', entity: 'ProjectWorkflow', entityId: wf._id });
  return ok(res, { _id: wf._id }, 'Workflow deactivated');
};

// ======================== TEST SCENARIOS ========================

const scenarioSchema = z.object({
  name: z.string().trim().min(2).max(200),
  validationCriteria: z.string().trim().min(2).max(1000),
  expectedBehaviour: z.string().trim().min(2).max(1000),
  category: z.string().trim().optional(),
  isActive: z.boolean().optional(),
  order: z.number().int().optional(),
});

export const listTestScenarios = async (req, res) => {
  await ensureProjectModuleDefaults();
  const filter = {};
  if (req.query.activeOnly === 'true') filter.isActive = true;
  if (req.query.category) filter.category = req.query.category;
  const items = await TestScenario.find(filter).sort({ order: 1, code: 1 }).lean();
  return ok(res, items, 'Test scenarios retrieved');
};

export const createTestScenario = async (req, res) => {
  const parsed = scenarioSchema.safeParse(req.body);
  if (!parsed.success) {
    return err(res, parsed.error.issues[0]?.message || 'Invalid test scenario payload', 400);
  }
  const counter = await Counter.findOneAndUpdate(
    { _id: 'test_scenario' },
    { $inc: { seq: 1 }, $setOnInsert: { prefix: 'TS' } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  const code = `TS-${String(counter.seq + 100).padStart(3, '0')}`;
  const scenario = await TestScenario.create({
    ...parsed.data,
    code,
    isDefault: false,
    isSample: false,
    createdBy: req.user._id,
  });
  await logAudit({ req, action: 'CREATE', entity: 'TestScenario', entityId: scenario._id, changes: { code } });
  return ok(res, scenario, 'Test scenario created', 201);
};

export const updateTestScenario = async (req, res) => {
  const scenario = await TestScenario.findById(req.params.id);
  if (!scenario) return err(res, 'Test scenario not found', 404);
  const allowed = ['name', 'validationCriteria', 'expectedBehaviour', 'category', 'isActive', 'order'];
  for (const k of allowed) {
    if (req.body[k] !== undefined) scenario[k] = req.body[k];
  }
  await scenario.save();
  await logAudit({ req, action: 'UPDATE', entity: 'TestScenario', entityId: scenario._id, changes: req.body });
  return ok(res, scenario, 'Test scenario updated');
};

export const deleteTestScenario = async (req, res) => {
  const scenario = await TestScenario.findById(req.params.id);
  if (!scenario) return err(res, 'Test scenario not found', 404);
  if (scenario.isDefault) {
    return err(
      res,
      'Default test scenarios cannot be deleted. You can deactivate it instead.',
      400
    );
  }
  await TestScenario.deleteOne({ _id: scenario._id });
  await logAudit({ req, action: 'DELETE', entity: 'TestScenario', entityId: scenario._id });
  return ok(res, { _id: scenario._id }, 'Test scenario deleted');
};

// ======================== ROLE-SCOPED PROJECT DASHBOARD ========================

export const getProjectDashboard = async (req, res) => {
  const scope = await resolveProjectScope(req.user);
  const permSet = getPermSet(req.user);
  const empId = scope.viewer.employeeId;

  const projectQuery = { isDeleted: false };
  if (scope.mode !== 'all') {
    projectQuery._id = { $in: scope.allowedProjectIds || [] };
  }
  if (req.query.project) {
    const pid = String(req.query.project);
    if (scope.mode !== 'all' && !(scope.allowedProjectIds || []).some((id) => String(id) === pid)) {
      return err(res, 'Project not found', 404);
    }
    projectQuery._id = pid;
  }

  const projects = await Project.find(projectQuery)
    .populate('client', 'name companyName')
    .populate('projectManager', 'personal.firstName personal.lastName')
    .lean();

  const scopedProjectIds = projects.map((p) => p._id);
  const now = new Date();
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  const taskQuery = { isDeleted: false, project: { $in: scopedProjectIds } };
  const issueQuery = { isDeleted: false, project: { $in: scopedProjectIds } };
  const releaseQuery = { isDeleted: false, project: { $in: scopedProjectIds } };

  const [tasks, issues, releases, activeTimer, meetingsToday] = await Promise.all([
    Task.find(taskQuery)
      .select('title taskCode status priority dueDate assignees project estimatedHours loggedHours updatedAt')
      .populate('assignees', 'personal.firstName personal.lastName')
      .lean(),
    ProjectIssue.find(issueQuery).select('title status severity issueType project createdAt').lean(),
    ProjectRelease.find(releaseQuery)
      .select('version platform qaStatus managerStatus releaseStatus project appliedReleaseDate')
      .lean(),
    empId ? ActiveTimer.findOne({ employee: empId }).populate('task', 'title taskCode').populate('issue', 'title issueCode').lean() : null,
    Meeting.find({
      status: 'scheduled',
      startAt: { $lte: endOfToday },
      endAt: { $gte: new Date(now.setHours(0, 0, 0, 0)) },
      ...(scope.isSuperAdmin ? {} : { $or: [{ organiser: empId }, { 'attendees.employee': empId }] }),
    })
      .select('title startAt endAt locationType project')
      .limit(10)
      .lean(),
  ]);

  // Task status counts
  const tasksByStatus = {};
  let overdueTasks = 0;
  let dueTodayTasks = 0;
  let blockedTasks = 0;
  for (const t of tasks) {
    tasksByStatus[t.status] = (tasksByStatus[t.status] || 0) + 1;
    const isDone = ['done', 'published'].includes(t.status);
    if (!isDone && t.dueDate) {
      const d = new Date(t.dueDate);
      if (d < now) overdueTasks += 1;
      else if (d <= endOfToday) dueTodayTasks += 1;
    }
    if (['on_hold', 'blocked'].includes(t.status)) blockedTasks += 1;
  }

  // Issues by severity
  const issuesBySeverity = {};
  for (const i of issues) {
    issuesBySeverity[i.severity] = (issuesBySeverity[i.severity] || 0) + 1;
  }

  // Releases pipeline
  const releasesPendingApproval = releases.filter(
    (r) => r.managerStatus === 'pending' && r.releaseStatus !== 'cancelled'
  ).length;

  // Workload by assignee (enforce min group size >= 3 for manager/non-SA aggregates when needed)
  const workloadMap = new Map();
  for (const t of tasks) {
    if (['done', 'published'].includes(t.status)) continue;
    for (const a of t.assignees || []) {
      const id = String(a._id || a);
      const label = a.personal ? `${a.personal.firstName} ${a.personal.lastName}` : id;
      const cur = workloadMap.get(id) || { employeeId: id, name: label, openTasks: 0, count: 0 };
      cur.openTasks += 1;
      cur.count += 1;
      workloadMap.set(id, cur);
    }
  }
  let workload = Array.from(workloadMap.values());
  if (!scope.isSuperAdmin && workload.length > 0 && workload.length < 3) {
    // Hide small-group breakdown if < 3 people to protect individual privacy in aggregate widgets
    workload = [];
  } else if (!scope.isSuperAdmin) {
    workload = await enforceMinGroupSize(workload, 'count');
  }

  // Project health summary (strip budgets unless project.viewBudget)
  const canViewBudget = scope.isSuperAdmin || permSet.has('*') || permSet.has('project.viewBudget');
  const projectSummaries = projects.map((p) => {
    const clean = stripProjectBudget(p, req.user);
    const pTasks = tasks.filter((t) => String(t.project) === String(p._id));
    const doneCount = pTasks.filter((t) => ['done', 'published'].includes(t.status)).length;
    const overdueCount = pTasks.filter(
      (t) => !['done', 'published'].includes(t.status) && t.dueDate && new Date(t.dueDate) < now
    ).length;
    return {
      ...clean,
      taskCount: pTasks.length,
      doneCount,
      overdueCount,
      health: overdueCount > 2 ? 'at_risk' : p.status === 'on_hold' ? 'late' : 'on_track',
    };
  });

  // Logged hours this week
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  weekStart.setHours(0, 0, 0, 0);
  const myWeeklyMinutes = empId
    ? (
        await TimeEntry.aggregate([
          { $match: { employee: empId, startTime: { $gte: weekStart } } },
          { $group: { _id: null, total: { $sum: '$durationMinutes' } } },
        ])
      )[0]?.total || 0
    : 0;

  return ok(
    res,
    {
      roleScope: scope.isSuperAdmin ? 'super_admin' : scope.isHR ? 'hr' : permSet.has('project.viewTeam') ? 'manager' : 'employee',
      canViewBudget,
      counts: {
        projects: projects.length,
        tasks: tasks.length,
        overdueTasks,
        dueTodayTasks,
        blockedTasks,
        issues: issues.length,
        releases: releases.length,
        releasesPendingApproval,
        meetingsToday: meetingsToday.length,
      },
      tasksByStatus,
      issuesBySeverity,
      workload,
      myWeeklyHours: Math.round((myWeeklyMinutes / 60) * 10) / 10,
      activeTimer,
      meetingsToday,
      projects: projectSummaries,
    },
    'Project dashboard loaded'
  );
};
