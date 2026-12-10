import { Router } from 'express';
import {
  listDesignations,
  createDesignation,
  updateDesignation,
  deleteDesignation,
} from '../controllers/designation.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';

const router = Router();

router.use(requireAuth);

router.get('/', listDesignations);
router.post('/', requirePermission(['department.manage', 'employee.update']), createDesignation);
router.put('/:id', requirePermission(['department.manage', 'employee.update']), updateDesignation);
router.delete('/:id', requirePermission(['department.manage', 'employee.update']), deleteDesignation);

export default router;
