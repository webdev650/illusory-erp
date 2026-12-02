import { Router } from 'express';
import { requireAuth, requireRealSuperAdmin } from '../middleware/auth.js';
import {
  getLiveActivityBoard,
  getEmployeeLiveActivity,
  startViewAs,
  stopViewAs,
  getAccessLogs,
} from '../controllers/visibility.controller.js';

const router = Router();

router.use(requireAuth);
router.use(requireRealSuperAdmin);

router.get('/live-activity', getLiveActivityBoard);
router.get('/employees/:id/activity', getEmployeeLiveActivity);
router.post('/view-as/start', startViewAs);
router.post('/view-as/stop', stopViewAs);
router.get('/access-logs', getAccessLogs);

export default router;
