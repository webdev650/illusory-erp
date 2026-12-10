import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import {
  listTestScenarios,
  createTestScenario,
  updateTestScenario,
  deleteTestScenario,
} from '../controllers/projectConfig.controller.js';

const router = Router();
router.use(requireAuth);

router.get('/', requirePermission('testscenario.read'), listTestScenarios);
router.post('/', requirePermission('testscenario.manage'), createTestScenario);
router.put('/:id', requirePermission('testscenario.manage'), updateTestScenario);
router.delete('/:id', requirePermission('testscenario.manage'), deleteTestScenario);

export default router;
