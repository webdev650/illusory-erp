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
const dashboardGuard = requirePermission(['hrms.dashboard.view', 'attendance.read', 'leave.approve', 'approval.viewTeam']);
router.get('/status-summary', dashboardGuard, getStatusSummary);
router.get('/overview-stats', dashboardGuard, getOverviewStats);
router.get('/strength', dashboardGuard, getStrength);
router.get('/net-growth', dashboardGuard, getNetGrowth);
router.get('/distribution', dashboardGuard, getDistribution);
router.get('/leave-types', dashboardGuard, getLeaveTypes);
router.get('/late-reasons', dashboardGuard, getLateReasons);
router.get('/growth', dashboardGuard, getGrowth);
router.get('/late-attendance', dashboardGuard, getLateAttendance);
router.get('/late-today', dashboardGuard, getLateToday);
router.get('/no-leave', dashboardGuard, getNoLeave);
router.get('/mood-summary', dashboardGuard, getMoodSummary);

// Daily voluntary mood check-in (Any authenticated employee)
router.post('/mood-checkin', recordMoodCheckin);

// Warnings & PIP management
router.get('/warnings', requirePermission(['warning.read', 'hrms.dashboard.view', 'employee.readSelf']), getWarnings);
router.post('/warnings', requirePermission(['warning.create', 'hr.access', 'hrms.dashboard.view']), createWarning);
router.patch('/warnings/:id/close', requirePermission(['warning.create', 'hr.access', 'hrms.dashboard.view']), closeWarning);

export default router;
