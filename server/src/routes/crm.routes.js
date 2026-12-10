import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import { upload } from '../middleware/upload.js';
import {
  getCrmSettings,
  updateCrmSettings,
  listLeads,
  getLeadById,
  createLead,
  updateLead,
  deleteLead,
  assignLead,
  bulkAssignLeads,
  mergeLeads,
  convertLead,
  listAccounts,
  getAccountById,
  createAccount,
  updateAccount,
  deleteAccount,
  listContacts,
  getContactById,
  createContact,
  updateContact,
  deleteContact,
  listDeals,
  getDealById,
  createDeal,
  updateDeal,
  transitionDeal,
  deleteDeal,
  listActivities,
  createActivity,
  updateActivity,
  deleteActivity,
  previewReminders,
  dispatchReminders,
} from '../controllers/crm.controller.js';

const router = Router();

router.use(requireAuth);

// Settings & Reference
router.get('/settings', requirePermission(['crm.view', 'crm.viewTeam', 'crm.viewAll', 'crm.configure']), getCrmSettings);
router.put('/settings', requirePermission('crm.configure'), updateCrmSettings);

// Leads
router.get('/leads', requirePermission(['crm.view', 'crm.viewTeam', 'crm.viewAll']), listLeads);
router.post('/leads/bulk-assign', requirePermission('crm.lead.assign'), bulkAssignLeads);
router.get('/leads/:id', requirePermission(['crm.view', 'crm.viewTeam', 'crm.viewAll']), getLeadById);
router.post('/leads', requirePermission('crm.lead.create'), createLead);
router.put('/leads/:id', requirePermission('crm.lead.update'), updateLead);
router.delete('/leads/:id', requirePermission('crm.lead.delete'), deleteLead);
router.post('/leads/:id/assign', requirePermission('crm.lead.assign'), assignLead);
router.post('/leads/:id/merge', requirePermission('crm.lead.update'), mergeLeads);
router.post('/leads/:id/convert', requirePermission(['crm.lead.update', 'crm.deal.create']), convertLead);

// Accounts (Client model extended)
router.get('/accounts', requirePermission(['crm.view', 'crm.viewTeam', 'crm.viewAll']), listAccounts);
router.get('/accounts/:id', requirePermission(['crm.view', 'crm.viewTeam', 'crm.viewAll']), getAccountById);
router.post('/accounts', requirePermission('crm.account.create'), createAccount);
router.put('/accounts/:id', requirePermission('crm.account.update'), updateAccount);
router.delete('/accounts/:id', requirePermission('crm.account.delete'), deleteAccount);

// Contacts
router.get('/contacts', requirePermission(['crm.view', 'crm.viewTeam', 'crm.viewAll']), listContacts);
router.get('/contacts/:id', requirePermission(['crm.view', 'crm.viewTeam', 'crm.viewAll']), getContactById);
router.post('/contacts', requirePermission('crm.contact.create'), createContact);
router.put('/contacts/:id', requirePermission('crm.contact.update'), updateContact);
router.delete('/contacts/:id', requirePermission('crm.contact.delete'), deleteContact);

// Deals
router.get('/deals', requirePermission(['crm.view', 'crm.viewTeam', 'crm.viewAll']), listDeals);
router.get('/deals/:id', requirePermission(['crm.view', 'crm.viewTeam', 'crm.viewAll']), getDealById);
router.post('/deals', requirePermission('crm.deal.create'), createDeal);
router.put('/deals/:id', requirePermission('crm.deal.update'), updateDeal);
router.post('/deals/:id/transition', requirePermission('crm.deal.update'), transitionDeal);
router.delete('/deals/:id', requirePermission('crm.deal.delete'), deleteDeal);

// Activities & Follow-up Reminders
router.get('/activities', requirePermission(['crm.view', 'crm.viewTeam', 'crm.viewAll']), listActivities);
router.post('/activities', requirePermission('crm.activity.create'), upload.array('attachments', 5), createActivity);
router.put('/activities/:id', requirePermission('crm.activity.update'), updateActivity);
router.delete('/activities/:id', requirePermission('crm.activity.delete'), deleteActivity);
router.get('/reminders/preview', requirePermission(['crm.view', 'crm.viewTeam', 'crm.viewAll']), previewReminders);
router.post('/reminders/dispatch', requirePermission('crm.configure'), dispatchReminders);

export default router;
