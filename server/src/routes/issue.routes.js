import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import {
  listIssues,
  getIssueById,
  createIssue,
  updateIssue,
  deleteIssue,
  addIssueComment,
  startIssueTimer,
  stopIssueTimer,
} from '../controllers/issue.controller.js';

const router = Router();
router.use(requireAuth);

router.get('/', requirePermission('issue.read'), listIssues);
router.get('/:id', requirePermission('issue.read'), getIssueById);
router.post('/', requirePermission('issue.create'), createIssue);
router.put('/:id', requirePermission('issue.update'), updateIssue);
router.delete('/:id', requirePermission('issue.delete'), deleteIssue);
router.post('/:id/comments', requirePermission('issue.update'), addIssueComment);
router.post('/:id/timer/start', requirePermission('issue.timer'), startIssueTimer);
router.post('/:id/timer/stop', requirePermission('issue.timer'), stopIssueTimer);

export default router;
