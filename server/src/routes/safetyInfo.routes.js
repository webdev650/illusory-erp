import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { sensitiveActionLimiter } from '../middleware/rateLimiter.js';
import {
  getMySafetyInfo,
  upsertMySafetyInfo,
  deleteMySafetyInfo,
  getMySafetyAccessLogs,
  revealSafetyInfo,
  getEmergencyCard,
} from '../controllers/safetyInfo.controller.js';

const router = Router();
router.use(requireAuth);

router.get('/my', getMySafetyInfo);
router.put('/my', upsertMySafetyInfo);
router.delete('/my', deleteMySafetyInfo);
router.get('/my/access-logs', getMySafetyAccessLogs);

router.post('/:employeeId/reveal', sensitiveActionLimiter, revealSafetyInfo);
router.get('/:employeeId/emergency-card', sensitiveActionLimiter, getEmergencyCard);

export default router;
