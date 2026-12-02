import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import { upload } from '../middleware/upload.js';
import {
  listMeetingRooms,
  createMeetingRoom,
  createMeeting,
  listMyMeetings,
  getFreeSlots,
  getMeetingById,
  respondToMeeting,
  updateMeetingMinutesAndActions,
  createTaskFromActionItem,
  runMeetingReminderCheck,
} from '../controllers/meeting.controller.js';

const router = Router();
router.use(requireAuth);

// Meeting Rooms
router.get('/rooms', listMeetingRooms);
router.post('/rooms', requirePermission(['room.manage', 'hr.access', 'system.manage']), createMeetingRoom);

// Free-Slot Finder (Busy blocks only — never reveals reasons)
router.get('/free-slots', getFreeSlots);

// Reminders check (Respects automationEnabled safety switch)
router.post('/reminders/check', runMeetingReminderCheck);

// Meetings CRUD & Actions
router.get('/my', requirePermission(['meeting.viewOwn', 'meeting.viewAll', 'meeting.create']), listMyMeetings);
router.post('/', requirePermission(['meeting.create', 'room.book']), upload.array('attachments', 5), createMeeting);
router.get('/:id', getMeetingById);
router.patch('/:id/respond', respondToMeeting);
router.patch('/:id/minutes', updateMeetingMinutesAndActions);
router.post('/:id/action-items/:itemId/create-task', createTaskFromActionItem);

export default router;
