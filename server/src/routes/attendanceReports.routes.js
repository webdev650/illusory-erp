import { Router } from 'express';
import {
  getMonthlyRegisterReport,
  getLateArrivalsReport,
  getLeaveBalanceReport,
  getRegularizationReport,
  getRemoteWorkReport,
  getOvertimeReport,
  getCompOffCreditsReport,
  getAbsenteeReport,
  getMissingPunchesReport,
} from '../controllers/attendanceReports.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';

const router = Router();

router.use(requireAuth);

// All reports scoped in controller + explicit route-level permission
const reportGuard = requirePermission(['attendance.read', 'report.view', 'hrms.dashboard.view']);
router.get('/monthly-register', reportGuard, getMonthlyRegisterReport);
router.get('/late-arrivals', reportGuard, getLateArrivalsReport);
router.get('/leave-balance', reportGuard, getLeaveBalanceReport);
router.get('/regularization', reportGuard, getRegularizationReport);
router.get('/remote-work', reportGuard, getRemoteWorkReport);
router.get('/overtime', reportGuard, getOvertimeReport);
router.get('/comp-off', reportGuard, getCompOffCreditsReport);
router.get('/absentee', reportGuard, getAbsenteeReport);
router.get('/missing-punches', reportGuard, getMissingPunchesReport);

export default router;
