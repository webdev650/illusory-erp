import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import { upload } from '../middleware/upload.js';
import {
  listUtilitiesAnnouncements,
  createUtilitiesAnnouncement,
  markAnnouncementRead,
  acknowledgeAnnouncement,
  deleteUtilitiesAnnouncement,
  getUtilitiesUnreadCount,
  listDocumentsAndFolders,
  createLibraryFolder,
  uploadLibraryDocument,
  getSignedDocumentLink,
  downloadDocumentWithSignedToken,
  listCompanyPolicies,
  createCompanyPolicy,
  acknowledgeCompanyPolicy,
  getPolicyAcknowledgementReport,
  sendPolicyPendingReminders,
  getUtilitiesCalendar,
  createCalendarEvent,
  listFaqsAndQuickLinks,
  createFaq,
  createQuickLink,
  getUtilitiesDirectory,
} from '../controllers/utilities.controller.js';

const router = Router();
router.use(requireAuth);

// Unread badges for menu/home
router.get('/unread-count', getUtilitiesUnreadCount);

// Announcements (audience-scoped; read receipts hidden from employees)
router.get('/announcements', listUtilitiesAnnouncements);
router.post(
  '/announcements',
  requirePermission(['announcement.manage', 'announcement.create', 'utility.manage']),
  upload.array('attachments', 5),
  createUtilitiesAnnouncement
);
router.post('/announcements/:id/read', markAnnouncementRead);
router.post('/announcements/:id/acknowledge', acknowledgeAnnouncement);
router.delete(
  '/announcements/:id',
  requirePermission(['announcement.manage', 'announcement.create', 'utility.manage']),
  deleteUtilitiesAnnouncement
);

// Document Library & Short-Lived Signed Links
router.get('/documents', listDocumentsAndFolders);
router.post('/folders', requirePermission(['document.manage', 'utility.manage']), createLibraryFolder);
router.post(
  '/documents',
  requirePermission(['document.manage', 'utility.manage']),
  upload.single('file'),
  uploadLibraryDocument
);
router.post('/documents/:id/signed-url', getSignedDocumentLink);
router.get('/documents/:id/download', downloadDocumentWithSignedToken);

// Policy Hub
router.get('/policies', listCompanyPolicies);
router.post(
  '/policies',
  requirePermission(['policy.manage', 'utility.manage']),
  upload.single('file'),
  createCompanyPolicy
);
router.post('/policies/:id/acknowledge', requirePermission(['policy.acknowledge', 'utilities.view', 'utility.read']), acknowledgeCompanyPolicy);
router.get('/policies/:id/report', requirePermission(['policy.manage', 'utility.manage']), getPolicyAcknowledgementReport);
router.post('/policies/:id/remind', requirePermission(['policy.manage', 'utility.manage']), sendPolicyPendingReminders);

// Calendar & Celebrations (Day/Month only)
router.get('/calendar', getUtilitiesCalendar);
router.post('/calendar/events', requirePermission(['calendar.manage', 'utility.manage', 'holiday.manage']), createCalendarEvent);

// FAQs, Quick Links & Directory (public cards via visibility service)
router.get('/faqs', listFaqsAndQuickLinks);
router.post('/faqs', requirePermission(['faq.manage', 'utility.manage']), createFaq);
router.post('/quick-links', requirePermission(['calendar.manage', 'utility.manage']), createQuickLink);
router.get('/directory', getUtilitiesDirectory);

export default router;
