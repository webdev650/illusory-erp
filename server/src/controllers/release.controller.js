import { z } from 'zod';
import ProjectRelease from '../models/ProjectRelease.js';
import TestScenario from '../models/TestScenario.js';
import { ApprovalRequest } from '../models/ApprovalRequest.js';
import { logAudit } from '../middleware/audit.js';
import { resolveProjectScope, canAccessProjectById } from '../services/projectModule.service.js';

const ok = (res, data, message = 'OK', status = 200) =>
  res.status(status).json({ success: true, data, message });
const err = (res, message, status = 400) =>
  res.status(status).json({ success: false, data: null, message });

const createReleaseSchema = z.object({
  project: z.string().trim().min(1),
  version: z.string().trim().regex(/^\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?$/, 'Semantic version required (e.g. 1.2.0)'),
  platform: z.enum(['web', 'android', 'ios', 'backend', 'other']).optional(),
  releaseType: z.enum(['major', 'minor', 'patch', 'hotfix']).optional(),
  description: z.string().trim().optional(),
  releaseNotes: z.string().trim().optional(),
  appliedReleaseDate: z.string().optional(),
  company: z.string().trim().optional(),
  linkedTasks: z.array(z.string().trim()).optional(),
  linkedIssues: z.array(z.string().trim()).optional(),
  scenarioIds: z.array(z.string().trim()).optional(),
  includeDefaultScenarios: z.boolean().optional(),
});

export const listReleases = async (req, res) => {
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
  if (req.query.releaseStatus) query.releaseStatus = req.query.releaseStatus;
  if (req.query.qaStatus) query.qaStatus = req.query.qaStatus;
  if (req.query.managerStatus) query.managerStatus = req.query.managerStatus;
  if (req.query.platform) query.platform = req.query.platform;
  if (req.query.company) query.company = req.query.company;
  if (req.query.version) query.version = new RegExp(String(req.query.version), 'i');
  if (req.query.from || req.query.to) {
    query.appliedReleaseDate = {};
    if (req.query.from) query.appliedReleaseDate.$gte = new Date(req.query.from);
    if (req.query.to) query.appliedReleaseDate.$lte = new Date(req.query.to);
  }

  const [items, total] = await Promise.all([
    ProjectRelease.find(query)
      .populate('project', 'name projectCode')
      .populate('addedBy', 'personal.firstName personal.lastName')
      .populate('linkedTasks', 'taskCode title status')
      .populate('linkedIssues', 'issueCode title status')
      .sort({ appliedReleaseDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ProjectRelease.countDocuments(query),
  ]);

  return ok(res, { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }, 'Releases retrieved');
};

export const getReleaseById = async (req, res) => {
  const release = await ProjectRelease.findOne({ _id: req.params.id, isDeleted: false })
    .populate('project', 'name projectCode projectManager')
    .populate('addedBy', 'personal.firstName personal.lastName')
    .populate('linkedTasks', 'taskCode title status')
    .populate('linkedIssues', 'issueCode title status');
  if (!release) return err(res, 'Release not found', 404);
  const access = await canAccessProjectById(req.user, release.project?._id || release.project);
  if (!access.allowed) return err(res, 'Release not found', 404);
  return ok(res, release, 'Release retrieved');
};

export const createRelease = async (req, res) => {
  const parsed = createReleaseSchema.safeParse(req.body);
  if (!parsed.success) return err(res, parsed.error.issues[0]?.message || 'Invalid release payload', 400);

  const data = parsed.data;
  const access = await canAccessProjectById(req.user, data.project);
  if (!access.allowed) return err(res, 'Project not found', 404);

  const empId = req.user?.employee?._id || req.user?.employee;
  if (!empId) return err(res, 'Employee profile required', 400);

  const existingDup = await ProjectRelease.findOne({
    project: data.project,
    platform: data.platform || 'web',
    version: data.version,
    isDeleted: false,
  });
  if (existingDup) {
    return err(res, `Release version ${data.version} already exists for this project and platform`, 409);
  }

  let scenarios = [];
  if (Array.isArray(data.scenarioIds) && data.scenarioIds.length > 0) {
    scenarios = await TestScenario.find({ _id: { $in: data.scenarioIds }, isActive: true }).sort({ order: 1 }).lean();
  } else if (data.includeDefaultScenarios !== false) {
    scenarios = await TestScenario.find({ isDefault: true, isActive: true }).sort({ order: 1 }).lean();
  }

  const checklist = scenarios.map((s) => ({
    scenario: s._id,
    title: s.name,
    expectedBehaviour: s.expectedBehaviour,
    status: 'pending',
  }));

  const release = await ProjectRelease.create({
    ...data,
    platform: data.platform || 'web',
    appliedReleaseDate: data.appliedReleaseDate ? new Date(data.appliedReleaseDate) : new Date(),
    addedBy: empId,
    addedByUser: req.user._id,
    checklist,
    history: [{ action: 'created', note: `Release ${data.version} created`, actor: req.user._id, at: new Date() }],
  });

  // Link into central Approval Engine
  const approval = await ApprovalRequest.create({
    type: 'release',
    referenceModel: 'ProjectRelease',
    referenceId: release._id,
    requestedBy: empId,
    requestedByUser: req.user._id,
    title: `Release ${release.version} (${release.platform})`,
    summary: release.description || `Release approval for version ${release.version}`,
    steps: [
      { order: 1, title: 'QA Verification', approverRole: 'project_manager', status: 'pending' },
      { order: 2, title: 'Manager Release Approval', approverRole: 'project_manager', status: 'pending' },
    ],
  });
  release.approvalRequest = approval._id;
  await release.save();

  await logAudit({ req, action: 'CREATE', entity: 'ProjectRelease', entityId: release._id, changes: { version: release.version } });
  return ok(res, release, 'Release created', 201);
};

export const updateReleaseQa = async (req, res) => {
  const release = await ProjectRelease.findOne({ _id: req.params.id, isDeleted: false });
  if (!release) return err(res, 'Release not found', 404);
  const access = await canAccessProjectById(req.user, release.project);
  if (!access.allowed) return err(res, 'Release not found', 404);

  const { qaStatus, checklistUpdates } = req.body;
  if (Array.isArray(checklistUpdates)) {
    for (const upd of checklistUpdates) {
      const item = release.checklist.id(upd._id);
      if (item) {
        if (upd.status) item.status = upd.status;
        if (upd.note !== undefined) item.note = upd.note;
        item.checkedBy = req.user._id;
        item.checkedAt = new Date();
      }
    }
  }
  if (qaStatus) {
    release.qaStatus = qaStatus;
    release.qaUpdatedBy = req.user._id;
    release.qaUpdatedAt = new Date();
    release.history.push({ action: `qa_${qaStatus}`, actor: req.user._id, at: new Date() });
  }
  await release.save();

  if (release.approvalRequest && qaStatus) {
    await ApprovalRequest.updateOne(
      { _id: release.approvalRequest, 'steps.order': 1 },
      {
        $set: {
          'steps.$.status': qaStatus === 'passed' ? 'approved' : qaStatus === 'failed' ? 'rejected' : 'pending',
          'steps.$.actedBy': req.user._id,
          'steps.$.actedAt': new Date(),
        },
      }
    );
  }

  await logAudit({ req, action: 'QA_UPDATE', entity: 'ProjectRelease', entityId: release._id, changes: { qaStatus } });
  return ok(res, release, 'Release QA updated');
};

export const approveOrRejectRelease = async (req, res) => {
  const release = await ProjectRelease.findOne({ _id: req.params.id, isDeleted: false });
  if (!release) return err(res, 'Release not found', 404);
  const access = await canAccessProjectById(req.user, release.project);
  if (!access.allowed) return err(res, 'Release not found', 404);

  // Nobody approves their own release!
  if (String(release.addedByUser) === String(req.user._id)) {
    return err(res, 'Self-approval is not allowed. Another manager or Super Admin must approve this release.', 403);
  }

  const { decision, note } = req.body;
  if (!['approved', 'rejected'].includes(decision)) {
    return err(res, 'Decision must be approved or rejected', 400);
  }
  if (decision === 'approved' && release.qaStatus !== 'passed') {
    return err(res, 'QA status must be passed before manager approval', 400);
  }

  release.managerStatus = decision;
  release.managerActedBy = req.user._id;
  release.managerActedAt = new Date();
  release.managerNote = note || '';
  if (decision === 'approved' && release.releaseStatus === 'planned') {
    release.releaseStatus = 'ready';
  }
  release.history.push({ action: `manager_${decision}`, note: note || '', actor: req.user._id, at: new Date() });
  await release.save();

  if (release.approvalRequest) {
    await ApprovalRequest.updateOne(
      { _id: release.approvalRequest, 'steps.order': 2 },
      {
        $set: {
          status: decision,
          'steps.$.status': decision,
          'steps.$.actedBy': req.user._id,
          'steps.$.actedAt': new Date(),
          'steps.$.comment': note || '',
        },
      }
    );
  }

  await logAudit({ req, action: `MANAGER_${decision.toUpperCase()}`, entity: 'ProjectRelease', entityId: release._id, changes: { note } });
  return ok(res, release, `Release ${decision}`);
};

export const updateReleaseStatus = async (req, res) => {
  const release = await ProjectRelease.findOne({ _id: req.params.id, isDeleted: false });
  if (!release) return err(res, 'Release not found', 404);
  const access = await canAccessProjectById(req.user, release.project);
  if (!access.allowed) return err(res, 'Release not found', 404);

  const { releaseStatus } = req.body;
  if (releaseStatus === 'released' && (release.qaStatus !== 'passed' || release.managerStatus !== 'approved')) {
    return err(res, 'Release requires both QA passed and Manager approval before marking released', 400);
  }
  release.releaseStatus = releaseStatus;
  release.history.push({ action: `status_${releaseStatus}`, actor: req.user._id, at: new Date() });
  await release.save();
  await logAudit({ req, action: 'STATUS_CHANGE', entity: 'ProjectRelease', entityId: release._id, changes: { releaseStatus } });
  return ok(res, release, `Release status updated to ${releaseStatus}`);
};
