import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import {
  listReleases,
  getReleaseById,
  createRelease,
  updateReleaseQa,
  approveOrRejectRelease,
  updateReleaseStatus,
} from '../controllers/release.controller.js';

const router = Router();
router.use(requireAuth);

router.get('/', requirePermission('release.read'), listReleases);
router.get('/:id', requirePermission('release.read'), getReleaseById);
router.post('/', requirePermission('release.create'), createRelease);
router.put('/:id/qa', requirePermission('release.qa'), updateReleaseQa);
router.post('/:id/approve', requirePermission('release.approve'), approveOrRejectRelease);
router.patch('/:id/status', requirePermission(['release.approve', 'project.update']), updateReleaseStatus);

export default router;
