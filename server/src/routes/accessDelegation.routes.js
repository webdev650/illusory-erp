import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  listGrants,
  createGrant,
  revokeGrant,
  getMyActiveGrants,
  grantorImBack,
  getWhileAwayReport,
  getEffectiveAccessForUser,
} from '../controllers/accessDelegation.controller.js';

const router = Router();
router.use(requireAuth);

router.get('/my', getMyActiveGrants);
router.post('/im-back', grantorImBack);
router.get('/while-away-report', getWhileAwayReport);
router.get('/effective-access/:userId', getEffectiveAccessForUser);

router.get('/', listGrants);
router.post('/', createGrant);
router.post('/:id/revoke', revokeGrant);

export default router;
