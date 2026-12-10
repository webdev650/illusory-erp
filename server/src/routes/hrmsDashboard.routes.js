import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import {
  getStatusSummary,
  getOverviewStats,
  getStrength,
  getNetGrowth,
  getDistribution,
  getLeaveTypes,
  getLateReasons,
  getGrowth,
  getLateAttendance,
  getLateToday,
  getNoLeave,
  getMoodSummary,
  recordMoodCheckin,
  getWarnings,
  createWarning,
  closeWarning,
} from '../controllers/hrmsDashboard.controller.js';

const router = Router();

// Require authenticated session for all endpoints
router.use(requireAuth);

// Analytics endpoints (Scoped inside controller + explicit route-level permission)
router.get('/status-summary', requirePermission('hrms.dashboard.view'), getStatusSummary);
router.get('/overview-stats', requirePermission('hrms.dashboard.view'), getOverviewStats);
router.get('/strength', requirePermission('hrms.dashboard.view'), getStrength);
router.get('/net-growth', requirePermission('hrms.dashboard.view'), getNetGrowth);
router.get('/distribution', requirePermission('hrms.dashboard.view'), getDistribution);
router.get('/leave-types', requirePermission('hrms.dashboard.view'), getLeaveTypes);
router.get('/late-reasons', requirePermission('hrms.dashboard.view'), getLateReasons);
router.get('/growth', requirePermission('hrms.dashboard.view'), getGrowth);
router.get('/late-attendance', requirePermission('hrms.dashboard.view'), getLateAttendance);
router.get('/late-today', requirePermission('hrms.dashboard.view'), getLateToday);
router.get('/no-leave', requirePermission('hrms.dashboard.view'), getNoLeave);
router.get('/mood-summary', requirePermission('hrms.dashboard.view'), getMoodSummary);

// Daily voluntary mood check-in (Any authenticated employee)
router.post('/mood-checkin', recordMoodCheckin);

// Warnings & PIP management
router.get('/warnings', requirePermission(['warning.read', 'hrms.dashboard.view', 'employee.readSelf']), getWarnings);
router.post('/warnings', requirePermission(['warning.create', 'hr.access', 'hrms.dashboard.view']), createWarning);
router.patch('/warnings/:id/close', requirePermission(['warning.create', 'hr.access', 'hrms.dashboard.view']), closeWarning);

export default router;
