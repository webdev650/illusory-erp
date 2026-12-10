import Project from '../models/Project.js';
import ProjectWorkflow from '../models/ProjectWorkflow.js';
import { resolveViewer, visibleSubjectIds } from './visibility.service.js';
import { ensureProjectModuleDefaults } from './projectSeed.service.js';

export const getPermSet = (reqUser) => {
  const perms = reqUser?.role?.permissions || reqUser?.permissions || [];
  return new Set(Array.isArray(perms) ? perms : []);
};

export const resolveProjectScope = async (reqUser) => {
  const viewer = await resolveViewer(reqUser);
  const permSet = getPermSet(reqUser);
  const isSuperAdmin = viewer.isSuperAdmin || permSet.has('*');
  const isHR = viewer.isHR;

  if (isSuperAdmin) {
    return { viewer, permSet, isSuperAdmin: true, isHR: false, mode: 'all', allowedProjectIds: null };
  }

  // Admin or HR with viewAll sees non-protected projects
  if (permSet.has('project.viewAll') || (isHR && permSet.has('project.read'))) {
    const scope = await visibleSubjectIds(viewer, 'projects');
    const protectedIds = scope.protectedIds || [];
    const projects = await Project.find({
      isDeleted: false,
      ...(protectedIds.length > 0 ? { projectManager: { $nin: protectedIds } } : {}),
    })
      .select('_id')
      .lean();
    return {
      viewer,
      permSet,
      isSuperAdmin: false,
      isHR,
      mode: 'list',
      allowedProjectIds: projects.map((p) => p._id),
      protectedIds,
    };
  }

  // Manager with project.viewTeam sees projects of self + reporting line
  if (permSet.has('project.viewTeam') || permSet.has('project.read')) {
    const scope = await visibleSubjectIds(viewer, 'projects');
    const teamIds = scope.ids || (viewer.employeeId ? [viewer.employeeId] : []);
    const protectedIds = scope.protectedIds || [];
    const projects = await Project.find({
      isDeleted: false,
      $or: [
        { projectManager: { $in: teamIds } },
        { 'members.employee': { $in: teamIds } },
      ],
      ...(protectedIds.length > 0
        ? {
            $and: [
              {
                $or: [
                  { projectManager: { $nin: protectedIds } },
                  ...(viewer.employeeId ? [{ 'members.employee': viewer.employeeId }] : []),
                ],
              },
            ],
          }
        : {}),
    })
      .select('_id')
      .lean();
    return {
      viewer,
      permSet,
      isSuperAdmin: false,
      isHR: false,
      mode: 'list',
      allowedProjectIds: projects.map((p) => p._id),
      teamIds: teamIds.map(String),
      protectedIds,
    };
  }

  // Employee / Sales: ONLY projects they belong to (member or PM)
  const empId = viewer.employeeId;
  if (!empId) {
    return { viewer, permSet, isSuperAdmin: false, isHR: false, mode: 'none', allowedProjectIds: [] };
  }

  const projects = await Project.find({
    isDeleted: false,
    $or: [{ projectManager: empId }, { 'members.employee': empId }],
  })
    .select('_id')
    .lean();

  return {
    viewer,
    permSet,
    isSuperAdmin: false,
    isHR: false,
    mode: 'list',
    allowedProjectIds: projects.map((p) => p._id),
  };
};

export const canAccessProjectById = async (reqUser, projectId) => {
  if (!projectId) return { allowed: false, status: 404 };
  const scope = await resolveProjectScope(reqUser);
  if (scope.mode === 'all') return { allowed: true, scope };
  const pid = String(projectId._id || projectId);
  const found = (scope.allowedProjectIds || []).some((id) => String(id) === pid);
  return { allowed: found, status: found ? 200 : 404, scope };
};

export const stripProjectBudget = (projectDoc, reqUser) => {
  const obj = typeof projectDoc.toObject === 'function' ? projectDoc.toObject() : { ...projectDoc };
  const permSet = getPermSet(reqUser);
  const roleKey = reqUser?.role?.key || reqUser?.roleKey;
  if (roleKey !== 'super_admin' && !permSet.has('*') && !permSet.has('project.viewBudget')) {
    obj.budgetHidden = true;
    obj.budget = null;
    if (Array.isArray(obj.members)) {
      obj.members = obj.members.map((m) => ({ ...m, billingRatePerHour: null }));
    }
  }
  return obj;
};

export const getEffectiveProjectWorkflow = async (project) => {
  await ensureProjectModuleDefaults();
  if (project?.workflow) {
    const wf = await ProjectWorkflow.findById(project.workflow).lean();
    if (wf && wf.isActive) return wf;
  }
  if (project?.category) {
    const wf = await ProjectWorkflow.findOne({
      category: project.category,
      isDefaultForCategory: true,
      isActive: true,
    }).lean();
    if (wf) return wf;
  }
  return ProjectWorkflow.findOne({ key: 'development-default' }).lean();
};

export const validateWorkflowTransition = async ({
  project,
  fromStatus,
  toStatus,
  reqUser,
  targetCount = 0,
}) => {
  const workflow = await getEffectiveProjectWorkflow(project);
  if (!workflow) return { allowed: true, workflow: null };

  const targetMeta = workflow.statuses.find((s) => s.key === toStatus);
  if (!targetMeta) {
    return { allowed: false, reason: `Status "${toStatus}" is not defined in this project's workflow` };
  }

  if (targetMeta.wipLimit > 0 && fromStatus !== toStatus && targetCount >= targetMeta.wipLimit) {
    return {
      allowed: false,
      reason: `WIP limit (${targetMeta.wipLimit}) reached for column "${targetMeta.name}"`,
    };
  }

  // Free mode allows any status move within the workflow
  if (project?.mode !== 'strict') {
    return { allowed: true, workflow, targetMeta };
  }

  if (fromStatus === toStatus) return { allowed: true, workflow, targetMeta };

  const viewer = await resolveViewer(reqUser);
  const permSet = getPermSet(reqUser);
  if (viewer.isSuperAdmin || permSet.has('*')) {
    return { allowed: true, workflow, targetMeta };
  }

  const matchingRule = (workflow.transitions || []).find(
    (t) => (t.from === fromStatus || t.from === '*') && t.to === toStatus
  );

  if (!matchingRule) {
    return {
      allowed: false,
      reason: `Strict workflow blocks moving from "${fromStatus}" to "${toStatus}"`,
    };
  }

  const hasRoleRestriction = Array.isArray(matchingRule.allowedRoles) && matchingRule.allowedRoles.length > 0;
  const hasEmpRestriction =
    Array.isArray(matchingRule.allowedEmployees) && matchingRule.allowedEmployees.length > 0;

  if (hasRoleRestriction || hasEmpRestriction) {
    const roleOk = hasRoleRestriction && matchingRule.allowedRoles.includes(viewer.roleKey);
    const empOk =
      hasEmpRestriction &&
      viewer.employeeId &&
      matchingRule.allowedEmployees.some((id) => String(id) === String(viewer.employeeId));
    if (!roleOk && !empOk) {
      return {
        allowed: false,
        reason: `Your role (${viewer.roleKey}) is not allowed to move tasks to "${targetMeta.name}"`,
      };
    }
  }

  return { allowed: true, workflow, targetMeta };
};
