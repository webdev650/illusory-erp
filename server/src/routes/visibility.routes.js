import { Router } from 'express';
import { requireAuth, requireRealSuperAdmin } from '../middleware/auth.js';
import {
  getMyVisibilitySummary,
  acknowledgeVisibilityNotice,
  fetchVisibilitySettings,
  updateVisibilitySettings,
  getScopedAuditLogs,
} from '../controllers/visibility.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/me', getMyVisibilitySummary);
router.post('/acknowledge-notice', acknowledgeVisibilityNotice);
router.get('/settings', fetchVisibilitySettings);
router.put('/settings', requireRealSuperAdmin, updateVisibilitySettings);
router.get('/audit-logs', getScopedAuditLogs);

export default router;
