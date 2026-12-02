import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import { upload } from '../middleware/upload.js';
import {
  createTicket,
  listMyTickets,
  listTicketQueue,
  getTicketById,
  replyTicket,
  reopenTicket,
  rateTicket,
  updateTicketByAgent,
  mergeDuplicateTickets,
  bulkCloseTickets,
  getSupportReports,
  fetchSupportSettings,
  updateSupportSettingsHandler,
  runSlaEscalationCheck,
  listKnowledgeArticles,
  createKnowledgeArticle,
  voteKnowledgeArticle,
} from '../controllers/support.controller.js';

const router = Router();
router.use(requireAuth);

// Rate-limit ticket creation per authenticated user / IP (prevents ticket spam)
const ticketCreateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 25,
  keyGenerator: (req) => (req.user?._id ? String(req.user._id) : ipKeyGenerator(req.ip || '127.0.0.1')),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many support tickets created in a short window. Please wait a few minutes before creating another ticket.',
  },
});

// Settings & SLA
router.get('/settings', fetchSupportSettings);
router.put('/settings', requirePermission(['ticket.configure', 'ticket.manage', 'system.manage']), updateSupportSettingsHandler);
router.post('/sla/check', requirePermission(['ticket.manage', 'ticket.configure', 'system.manage']), runSlaEscalationCheck);

// Knowledge Base
router.get('/kb', listKnowledgeArticles);
router.post('/kb', requirePermission(['kb.manage', 'ticket.manage']), createKnowledgeArticle);
router.post('/kb/:id/vote', voteKnowledgeArticle);

// Reports & Agent Bulk Tools
router.get('/reports', requirePermission(['ticket.viewAll', 'ticket.manage']), getSupportReports);
router.post('/tickets/bulk-close', requirePermission(['ticket.manage']), bulkCloseTickets);

// Employee & Agent Ticket Endpoints
router.post(
  '/tickets',
  ticketCreateLimiter,
  requirePermission(['ticket.create', 'support.readSelf', 'ticket.viewOwn']),
  upload.array('attachments', 5),
  createTicket
);
router.get('/tickets/my', requirePermission(['ticket.viewOwn', 'support.readSelf', 'ticket.create']), listMyTickets);
router.get('/tickets/queue', requirePermission(['ticket.viewAll', 'ticket.manage', 'ticket.viewTeam']), listTicketQueue);
router.get('/tickets/:id', getTicketById);
router.post('/tickets/:id/reply', upload.array('attachments', 5), replyTicket);
router.post('/tickets/:id/reopen', reopenTicket);
router.post('/tickets/:id/rate', rateTicket);
router.patch('/tickets/:id/manage', requirePermission(['ticket.manage', 'ticket.assign']), updateTicketByAgent);
router.post('/tickets/:id/merge', requirePermission(['ticket.manage']), mergeDuplicateTickets);

export default router;
