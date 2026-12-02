import { z } from 'zod';
import mongoose from 'mongoose';
import Meeting from '../models/Meeting.js';
import MeetingRoom from '../models/MeetingRoom.js';
import Task from '../models/Task.js';
import Project from '../models/Project.js';
import Employee from '../models/Employee.js';
import User from '../models/User.js';
import AttendancePolicy from '../models/AttendancePolicy.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { logAudit } from '../middleware/audit.js';
import { createApprovalRequest } from '../services/approval.service.js';
import { notifyUser } from '../services/notification.service.js';
import { getNextSequence } from '../services/counter.service.js';
import { resolveViewer } from '../services/visibility.service.js';
import {
  detectRoomClash,
  expandRecurringOccurrences,
  createSeriesId,
  computeFreeSlots,
} from '../services/meeting.service.js';
import { sanitizeRichText, sanitizePlainText } from '../utils/sanitize.js';

const buildViewerContext = async (req) => resolveViewer(req);

const isParticipantOrSuperAdmin = (meeting, viewer) => {
  if (viewer.isSuperAdmin) return true;
  const empIdStr = viewer.employeeId ? String(viewer.employeeId) : '';
  if (!empIdStr) return false;
  if (String(meeting.organiser?._id || meeting.organiser) === empIdStr) return true;
  return (meeting.attendees || []).some(
    (a) => String(a.employee?._id || a.employee) === empIdStr
  );
};

const meetingInvolvesProtectedUser = async (meeting) => {
  const empIds = [
    meeting.organiser?._id || meeting.organiser,
    ...(meeting.attendees || []).map((a) => a.employee?._id || a.employee),
  ].filter(Boolean);
  if (!empIds.length) return false;
  const protectedEmp = await Employee.exists({ _id: { $in: empIds }, isProtected: true });
  return Boolean(protectedEmp);
};

// ===================== ROOMS =====================

export const listMeetingRooms = async (req, res, next) => {
  try {
    const rooms = await MeetingRoom.find({ isActive: true })
      .populate('approverEmployee', 'employeeId personal.firstName personal.lastName')
      .sort({ name: 1 })
      .lean();
    return sendSuccess(res, rooms);
  } catch (err) {
    next(err);
  }
};

export const createMeetingRoom = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!viewer.isSuperAdmin && viewer.roleKey !== 'hr' && viewer.roleKey !== 'admin' && !viewer.permissions?.includes('room.manage')) {
      return sendError(res, 'Insufficient permission to manage rooms', 403);
    }

    const schema = z.object({
      name: z.string().min(2).max(100),
      code: z.string().min(2).max(20),
      capacity: z.number().int().min(1).default(6),
      location: z.string().optional().default('Studio Floor'),
      amenities: z.array(z.string()).optional().default([]),
      requiresApproval: z.boolean().optional().default(false),
      approverEmployee: z.string().optional().nullable(),
    });

    const parsed = schema.safeParse({
      ...req.body,
      capacity: Number(req.body.capacity || 6),
    });
    if (!parsed.success) return sendError(res, parsed.error.issues[0]?.message || 'Invalid room details', 400);

    const room = await MeetingRoom.create({
      ...parsed.data,
      name: sanitizePlainText(parsed.data.name),
      code: sanitizePlainText(parsed.data.code).toUpperCase(),
      createdBy: req.user._id,
    });
    return sendSuccess(res, room, 'Meeting room created', 201);
  } catch (err) {
    next(err);
  }
};

// ===================== MEETINGS =====================

export const createMeeting = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const employeeId = viewer.employeeId;
    if (!employeeId) return sendError(res, 'Employee profile required to create meetings', 400);

    const schema = z.object({
      title: z.string().min(2).max(200),
      startAt: z.string(),
      endAt: z.string(),
      locationType: z.enum(['room', 'online', 'hybrid']).default('online'),
      room: z.string().optional().nullable(),
      meetingLink: z.string().optional().default(''),
      project: z.string().optional().nullable(),
      agenda: z.string().optional().default(''),
      attendeeIds: z.array(z.string()).optional().default([]),
      guests: z.array(z.object({ name: z.string().min(1), email: z.string().email() })).optional().default([]),
      externalInviteEnabled: z.boolean().optional().default(false),
      recurrence: z
        .object({
          frequency: z.enum(['none', 'daily', 'weekly', 'monthly']).default('none'),
          interval: z.number().int().min(1).default(1),
          count: z.number().int().min(1).max(30).default(1),
          until: z.string().optional().nullable(),
        })
        .optional()
        .default({ frequency: 'none', interval: 1, count: 1 }),
      reminderMinutesBefore: z.number().int().min(0).default(15),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, parsed.error.issues[0]?.message || 'Invalid meeting payload', 400);

    const data = parsed.data;
    const s0 = new Date(data.startAt);
    const e0 = new Date(data.endAt);
    if (Number.isNaN(s0.getTime()) || Number.isNaN(e0.getTime()) || e0 <= s0) {
      return sendError(res, 'Meeting end time must be after start time', 400);
    }

    let roomDoc = null;
    if (data.room && (data.locationType === 'room' || data.locationType === 'hybrid')) {
      roomDoc = await MeetingRoom.findById(data.room).lean();
      if (!roomDoc || !roomDoc.isActive) return sendError(res, 'Selected meeting room not found', 404);
    }

    const occurrences = expandRecurringOccurrences({
      startAt: s0,
      endAt: e0,
      recurrence: data.recurrence,
    });

    // Check room clash across ALL occurrences atomically before saving any record
    if (roomDoc) {
      for (const occ of occurrences) {
        const clash = await detectRoomClash({
          roomId: roomDoc._id,
          startAt: occ.startAt,
          endAt: occ.endAt,
        });
        if (clash) {
          return sendError(
            res,
            `Room "${roomDoc.name}" is already booked for ${occ.startAt.toISOString()} - ${occ.endAt.toISOString()}`,
            409
          );
        }
      }
    }

    const seriesId = occurrences.length > 1 ? createSeriesId() : null;
    const uniqueAttendeeIds = [...new Set((data.attendeeIds || []).filter((id) => String(id) !== String(employeeId)))];
    const attendeesPayload = uniqueAttendeeIds.map((empId) => ({
      employee: empId,
      status: 'pending',
    }));

    const attachments = (req.files || []).map((f) => ({
      url: f.path || f.secure_url || '',
      publicId: f.filename || f.public_id || '',
      fileName: f.originalname || 'attachment',
      mimeType: f.mimetype || '',
      bytes: f.size || 0,
    }));

    const needsRoomApproval = Boolean(roomDoc?.requiresApproval);
    const roomBookingStatus = roomDoc
      ? needsRoomApproval
        ? 'pending_approval'
        : 'confirmed'
      : 'none';

    const createdMeetings = [];
    for (const occ of occurrences) {
      const m = await Meeting.create({
        title: sanitizePlainText(data.title),
        organiser: employeeId,
        organiserUser: req.user._id,
        attendees: attendeesPayload,
        guests: (data.guests || []).map((g) => ({
          name: sanitizePlainText(g.name),
          email: String(g.email).trim().toLowerCase(),
        })),
        externalInviteEnabled: Boolean(data.externalInviteEnabled),
        startAt: occ.startAt,
        endAt: occ.endAt,
        recurrence: {
          frequency: data.recurrence?.frequency || 'none',
          interval: data.recurrence?.interval || 1,
          count: data.recurrence?.count || 1,
          until: data.recurrence?.until ? new Date(data.recurrence.until) : null,
          seriesId,
        },
        locationType: data.locationType,
        room: roomDoc ? roomDoc._id : null,
        roomBookingStatus,
        meetingLink: data.meetingLink || '',
        project: data.project || null,
        agenda: sanitizeRichText(data.agenda || ''),
        attachments,
        reminderMinutesBefore: data.reminderMinutesBefore,
      });

      if (needsRoomApproval && roomDoc) {
        const approval = await createApprovalRequest({
          type: 'meeting_room',
          referenceModel: 'Meeting',
          referenceId: m._id,
          requestedByEmployeeId: employeeId,
          title: `Room Booking: ${roomDoc.name} (${sanitizePlainText(data.title)})`,
          metadata: {
            roomName: roomDoc.name,
            startAt: occ.startAt,
            endAt: occ.endAt,
          },
        });
        m.roomApprovalRequest = approval._id;
        await m.save();
      }

      createdMeetings.push(m);
    }

    // Notify invited internal employees (first occurrence / series summary)
    if (uniqueAttendeeIds.length) {
      const attendeeUsers = await User.find({ employee: { $in: uniqueAttendeeIds }, isActive: true })
        .select('_id')
        .lean();
      for (const u of attendeeUsers) {
        await notifyUser({
          userId: u._id,
          title: `Meeting Invite: ${sanitizePlainText(data.title)}`,
          message:
            createdMeetings.length > 1
              ? `Recurring (${createdMeetings.length}x) meeting scheduled`
              : `Scheduled meeting invitation`,
          link: `/meetings`,
          type: 'meeting',
        });
      }
    }

    await logAudit({
      req,
      action: 'CREATE_MEETING',
      entity: 'Meeting',
      entityId: createdMeetings[0]._id,
      changes: { title: data.title, count: createdMeetings.length, room: roomDoc?.name || null },
    });

    return sendSuccess(
      res,
      createdMeetings.length === 1 ? createdMeetings[0] : { seriesId, count: createdMeetings.length, meetings: createdMeetings },
      createdMeetings.length > 1 ? `Created ${createdMeetings.length} recurring meetings` : 'Meeting scheduled',
      201
    );
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/meetings/my?from=&to=&status=&project=
export const listMyMeetings = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const { from, to, status, project } = req.query;

    const query = {};
    if (!viewer.isSuperAdmin || req.query.scope !== 'all') {
      if (!viewer.employeeId) return sendSuccess(res, []);
      query.$or = [
        { organiser: viewer.employeeId },
        { 'attendees.employee': viewer.employeeId },
      ];
    }

    if (from || to) {
      query.startAt = {};
      if (from) query.startAt.$gte = new Date(from);
      if (to) query.startAt.$lte = new Date(to);
    }
    if (status) query.status = status;
    if (project) query.project = project;

    const meetings = await Meeting.find(query)
      .populate('organiser', 'employeeId personal.firstName personal.lastName employment.designation')
      .populate('attendees.employee', 'employeeId personal.firstName personal.lastName employment.designation')
      .populate('room', 'name code capacity location')
      .populate('project', 'projectCode name')
      .populate('actionItems.assignee', 'employeeId personal.firstName personal.lastName')
      .populate('actionItems.linkedTask', 'taskCode title status')
      .sort({ startAt: 1 })
      .limit(200)
      .lean();

    return sendSuccess(res, meetings);
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/meetings/free-slots?employeeIds=a,b&date=YYYY-MM-DD
export const getFreeSlots = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const { employeeIds = '', date } = req.query;
    const dateStr = date || new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const requestedIds = String(employeeIds)
      .split(',')
      .map((s) => s.trim())
      .filter((id) => mongoose.Types.ObjectId.isValid(id));

    if (viewer.employeeId && !requestedIds.includes(String(viewer.employeeId))) {
      requestedIds.push(String(viewer.employeeId));
    }

    const result = await computeFreeSlots({ employeeIds: requestedIds, dateStr });
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/meetings/:id
export const getMeetingById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return sendError(res, 'Meeting not found', 404);

    const viewer = await buildViewerContext(req);
    const meeting = await Meeting.findById(id)
      .populate('organiser', 'employeeId personal.firstName personal.lastName employment.designation isProtected')
      .populate('attendees.employee', 'employeeId personal.firstName personal.lastName employment.designation isProtected')
      .populate('room', 'name code capacity location')
      .populate('project', 'projectCode name')
      .populate('actionItems.assignee', 'employeeId personal.firstName personal.lastName')
      .populate('actionItems.linkedTask', 'taskCode title status')
      .lean();

    if (!meeting) return sendError(res, 'Meeting not found', 404);

    if (!isParticipantOrSuperAdmin(meeting, viewer)) {
      const involvesProtected = await meetingInvolvesProtectedUser(meeting);
      if (involvesProtected) return sendError(res, 'Meeting not found', 404);
      return sendError(res, 'Access denied to meeting details', 403);
    }

    return sendSuccess(res, meeting);
  } catch (err) {
    next(err);
  }
};

// PATCH /api/v1/meetings/:id/respond
export const respondToMeeting = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!viewer.employeeId) return sendError(res, 'Employee profile required', 400);

    const { status, proposedStart, proposedEnd, note = '' } = req.body;
    if (!['accepted', 'declined', 'proposed'].includes(status)) {
      return sendError(res, 'Status must be accepted, declined, or proposed', 400);
    }

    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return sendError(res, 'Meeting not found', 404);

    const att = (meeting.attendees || []).find(
      (a) => String(a.employee) === String(viewer.employeeId)
    );
    if (!att) return sendError(res, 'You are not invited to this meeting', 403);

    att.status = status;
    att.note = sanitizePlainText(note);
    att.respondedAt = new Date();
    if (status === 'proposed' && proposedStart && proposedEnd) {
      att.proposedStart = new Date(proposedStart);
      att.proposedEnd = new Date(proposedEnd);
    }
    await meeting.save();

    if (String(meeting.organiserUser) !== String(req.user._id)) {
      await notifyUser({
        userId: meeting.organiserUser,
        title: `Meeting RSVP (${status}): ${meeting.title}`,
        message: note ? sanitizePlainText(note) : `An attendee responded: ${status}`,
        link: '/meetings',
        type: 'meeting',
      });
    }

    return sendSuccess(res, meeting, `Response recorded: ${status}`);
  } catch (err) {
    next(err);
  }
};

// PATCH /api/v1/meetings/:id/minutes
export const updateMeetingMinutesAndActions = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return sendError(res, 'Meeting not found', 404);

    if (!isParticipantOrSuperAdmin(meeting, viewer)) {
      const involvesProtected = await meetingInvolvesProtectedUser(meeting);
      return sendError(res, involvesProtected ? 'Meeting not found' : 'Forbidden', involvesProtected ? 404 : 403);
    }

    const { minutes, actionItems, status } = req.body;
    if (minutes !== undefined) meeting.minutes = sanitizeRichText(minutes);
    if (Array.isArray(actionItems)) {
      meeting.actionItems = actionItems.map((item) => ({
        _id: item._id || undefined,
        title: sanitizePlainText(item.title),
        assignee: item.assignee || null,
        dueDate: item.dueDate ? new Date(item.dueDate) : null,
        completed: Boolean(item.completed),
        linkedTask: item.linkedTask || null,
      }));
    }
    if (status && ['scheduled', 'cancelled', 'completed'].includes(status)) {
      if (String(meeting.organiser) === String(viewer.employeeId) || viewer.isSuperAdmin) {
        meeting.status = status;
      }
    }

    await meeting.save();
    return sendSuccess(res, meeting, 'Meeting notes updated');
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/meetings/:id/action-items/:itemId/create-task
export const createTaskFromActionItem = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return sendError(res, 'Meeting not found', 404);

    if (!isParticipantOrSuperAdmin(meeting, viewer)) {
      return sendError(res, 'Access denied to this meeting', 403);
    }

    const item = meeting.actionItems.id(req.params.itemId);
    if (!item) return sendError(res, 'Action item not found', 404);
    if (item.linkedTask) {
      const existingTask = await Task.findById(item.linkedTask).lean();
      return sendSuccess(res, existingTask, 'Task already linked');
    }

    const projectId = req.body?.projectId || meeting.project;
    if (!projectId) {
      return sendError(res, 'Please select or link a project before creating a task from an action item', 400);
    }

    const proj = await Project.findById(projectId).select('_id name').lean();
    if (!proj) return sendError(res, 'Linked project not found', 404);

    let taskCode = await getNextSequence('task', { prefix: 'TSK' });
    while (await Task.exists({ taskCode })) {
      taskCode = await getNextSequence('task', { prefix: 'TSK' });
    }
    const reporter = viewer.employeeId || meeting.organiser;
    const assignees = item.assignee ? [item.assignee] : [reporter];

    const task = await Task.create({
      taskCode,
      title: item.title,
      description: `Created from meeting "${meeting.title}"`,
      project: proj._id,
      assignees,
      reporter,
      status: 'todo',
      priority: 'medium',
      type: 'task',
      dueDate: item.dueDate || undefined,
    });

    item.linkedTask = task._id;
    await meeting.save();

    return sendSuccess(res, { task, actionItem: item }, `Task ${taskCode} created from action item`, 201);
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/meetings/reminders/check (blocked when automationEnabled OFF unless preview=true)
export const runMeetingReminderCheck = async (req, res, next) => {
  try {
    const preview = req.query.preview === 'true' || req.body?.preview === true;
    const attPolicy = await AttendancePolicy.findOne({ isActive: true }).lean();
    const automationEnabled = Boolean(attPolicy?.automationEnabled);

    const now = new Date();
    const horizon = new Date(now.getTime() + 60 * 60 * 1000);
    const dueMeetings = await Meeting.find({
      status: 'scheduled',
      reminderDispatchedAt: null,
      startAt: { $gte: now, $lte: horizon },
    })
      .select('title startAt organiserUser attendees reminderMinutesBefore')
      .lean();

    if (!automationEnabled && !preview) {
      return sendSuccess(
        res,
        {
          executed: false,
          automationEnabled: false,
          candidateCount: dueMeetings.length,
          blockedReason: 'Automation is OFF (automationEnabled: false). Reminders blocked.',
        },
        'Automation is OFF — meeting reminders blocked'
      );
    }

    if (preview) {
      return sendSuccess(res, { executed: false, preview: true, automationEnabled, candidateCount: dueMeetings.length });
    }

    let sent = 0;
    for (const m of dueMeetings) {
      await notifyUser({
        userId: m.organiserUser,
        title: `Upcoming Meeting: ${m.title}`,
        message: 'Starts soon',
        link: '/meetings',
        type: 'meeting',
      });
      await Meeting.findByIdAndUpdate(m._id, { $set: { reminderDispatchedAt: now } });
      sent += 1;
    }

    return sendSuccess(res, { executed: true, sent });
  } catch (err) {
    next(err);
  }
};

export default {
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
};
