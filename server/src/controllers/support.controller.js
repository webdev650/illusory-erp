import { z } from 'zod';
import mongoose from 'mongoose';
import SupportTicket from '../models/SupportTicket.js';
import SupportSettings from '../models/SupportSettings.js';
import KnowledgeArticle from '../models/KnowledgeArticle.js';
import Employee from '../models/Employee.js';
import User from '../models/User.js';
import Role from '../models/Role.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { logAudit } from '../middleware/audit.js';
import { notifyUser } from '../services/notification.service.js';
import { resolveViewer, visibleSubjectIds } from '../services/visibility.service.js';
import {
  generateTicketNumber,
  getSupportSettings,
  calculateSlaDueDate,
  evaluateTicketSlaEscalations,
  resolveTicketRouting,
} from '../services/support.service.js';
import { sanitizeRichText, sanitizePlainText } from '../utils/sanitize.js';

const createTicketSchema = z.object({
  category: z.string().min(2).max(100),
  subject: z.string().min(3).max(200),
  description: z.string().min(5).max(8000),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
  aboutEmployee: z.string().optional().nullable(),
});

const replySchema = z.object({
  body: z.string().min(1).max(8000),
  isInternal: z.boolean().optional().default(false),
});

const rateSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(600).optional().default(''),
});

const extractUploadedAttachments = (files = []) =>
  (files || []).map((f) => ({
    url: f.path || f.secure_url || '',
    publicId: f.filename || f.public_id || '',
    fileName: f.originalname || 'attachment',
    mimeType: f.mimetype || '',
    bytes: f.size || 0,
    resourceType: f.mimetype === 'application/pdf' ? 'raw' : 'image',
  }));

const buildViewerContext = async (req) => resolveViewer(req);

const hasAgentRoleOrPerm = (viewer, perms = []) => {
  if (viewer.isSuperAdmin || viewer.roleKey === 'admin') return true;
  if (viewer.roleKey === 'hr' || viewer.roleKey === 'it_admin') return true;
  return perms.some((p) => viewer.permissions?.includes(p));
};

const stripInternalNotesForEmployee = (ticketObj, allowInternal) => {
  if (!ticketObj) return ticketObj;
  const copy = typeof ticketObj.toObject === 'function' ? ticketObj.toObject() : { ...ticketObj };
  if (!allowInternal && Array.isArray(copy.messages)) {
    copy.messages = copy.messages.filter((m) => !m.isInternal);
  }
  return copy;
};

const getAuthorizedAgentAccess = (viewer, ticket) => {
  const viewerEmpId = viewer.employeeId ? String(viewer.employeeId) : '';
  const isRequester = Boolean(viewerEmpId && String(ticket.requester?._id || ticket.requester) === viewerEmpId);

  if (ticket.isSuperAdminTicket) {
    if (!viewer.isSuperAdmin) return { allowed: false, statusCode: 404, allowInternal: false };
    return { allowed: true, isAgent: true, allowInternal: true, isRequester };
  }

  const isSuper = viewer.isSuperAdmin || viewer.roleKey === 'admin';
  const isHr = viewer.roleKey === 'hr';
  const isIt = viewer.roleKey === 'it_admin' || viewer.permissions?.includes('ticket.manage');

  if (ticket.isConfidential) {
    if (isSuper || isHr) return { allowed: true, isAgent: true, allowInternal: true, isRequester };
    if (isRequester) return { allowed: true, isAgent: false, allowInternal: false, isRequester: true };
    return { allowed: false, statusCode: 403, allowInternal: false };
  }

  if (isSuper || isHr) return { allowed: true, isAgent: true, allowInternal: true, isRequester };
  if (isIt && (ticket.team === 'it_admin' || String(ticket.assignee?._id || ticket.assignee || '') === viewerEmpId || viewer.permissions?.includes('ticket.viewAll'))) {
    return { allowed: true, isAgent: true, allowInternal: true, isRequester };
  }
  if (isRequester) {
    return { allowed: true, isAgent: false, allowInternal: false, isRequester: true };
  }
  return { allowed: false, statusCode: 403, allowInternal: false };
};

// POST /api/v1/support/tickets
export const createTicket = async (req, res, next) => {
  try {
    const parsed = createTicketSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, parsed.error.issues[0]?.message || 'Invalid ticket details', 400);
    }

    const viewer = await buildViewerContext(req);
    const employeeId = req.user.employee?._id || req.user.employee;
    if (!employeeId) return sendError(res, 'Employee profile required to raise a ticket', 400);

    const requesterEmployee = await Employee.findById(employeeId).lean();
    if (!requesterEmployee) return sendError(res, 'Employee record not found', 404);

    const { category, subject, description, priority, aboutEmployee } = parsed.data;
    const settings = await getSupportSettings();
    const validCat = settings.categories.find(
      (c) => c.isActive !== false && c.name.toLowerCase() === category.toLowerCase()
    );
    const resolvedCategory = validCat ? validCat.name : sanitizePlainText(category);

    const routing = await resolveTicketRouting({
      category: resolvedCategory,
      requesterUser: req.user,
      requesterEmployee,
      aboutEmployeeId: aboutEmployee || null,
    });

    const ticketNo = await generateTicketNumber();
    const dueAt = await calculateSlaDueDate({
      startDate: new Date(),
      priority,
      settings: routing.settings,
    });

    const attachments = extractUploadedAttachments(req.files);

    const ticket = await SupportTicket.create({
      ticketNo,
      requester: employeeId,
      requesterUser: req.user._id,
      category: resolvedCategory,
      subject: sanitizePlainText(subject),
      description: sanitizeRichText(description),
      priority,
      attachments,
      status: 'open',
      team: routing.team,
      assignee: routing.assignee,
      dueAt,
      isConfidential: routing.isConfidential,
      isSuperAdminTicket: routing.isSuperAdminTicket,
      aboutEmployee: aboutEmployee || null,
      history: [
        {
          action: 'CREATED',
          actorUser: req.user._id,
          actorName: `${requesterEmployee.personal?.firstName || ''} ${requesterEmployee.personal?.lastName || ''}`.trim() || req.user.email,
          toValue: 'open',
          note: `Routed to team: ${routing.team}`,
        },
      ],
    });

    // Dispatch scoped notifications (Super Admin tickets notify Super Admin ONLY; non-SA notify routed team/assignee)
    if (routing.isSuperAdminTicket) {
      const saRole = await Role.findOne({ key: 'super_admin' }).select('_id').lean();
      if (saRole) {
        const saUsers = await User.find({ role: saRole._id, isActive: true, _id: { $ne: req.user._id } }).select('_id').lean();
        for (const u of saUsers) {
          await notifyUser({
            userId: u._id,
            title: `Super Admin Ticket: ${ticketNo}`,
            message: sanitizePlainText(subject),
            link: `/support?ticket=${ticket._id}`,
            type: 'ticket',
          });
        }
      }
    } else if (routing.assignee) {
      const assigneeUser = await User.findOne({ employee: routing.assignee, isActive: true }).select('_id').lean();
      if (assigneeUser && String(assigneeUser._id) !== String(req.user._id)) {
        await notifyUser({
          userId: assigneeUser._id,
          title: `New Support Ticket: ${ticketNo}`,
          message: sanitizePlainText(subject),
          link: `/support?ticket=${ticket._id}`,
          type: 'ticket',
        });
      }
    } else {
      const targetRoleKey = routing.team === 'it_admin' ? 'it_admin' : 'hr';
      const targetRole = await Role.findOne({ key: targetRoleKey }).select('_id').lean();
      if (targetRole) {
        const teamUsers = await User.find({ role: targetRole._id, isActive: true, _id: { $ne: req.user._id } }).select('_id').lean();
        for (const u of teamUsers) {
          await notifyUser({
            userId: u._id,
            title: `New ${resolvedCategory} Ticket: ${ticketNo}`,
            message: routing.isConfidential ? 'Confidential HR ticket submitted' : sanitizePlainText(subject),
            link: `/support?ticket=${ticket._id}`,
            type: 'ticket',
          });
        }
      }
    }

    await logAudit({
      req,
      action: 'CREATE_SUPPORT_TICKET',
      entity: 'SupportTicket',
      entityId: ticket._id,
      changes: { ticketNo, category: resolvedCategory, priority, team: routing.team, isConfidential: routing.isConfidential },
    });

    const populated = await SupportTicket.findById(ticket._id)
      .populate('requester', 'employeeId personal.firstName personal.lastName employment.designation')
      .populate('assignee', 'employeeId personal.firstName personal.lastName employment.designation');

    return sendSuccess(res, stripInternalNotesForEmployee(populated, viewer.isSuperAdmin), `Ticket ${ticketNo} created`, 201);
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/support/tickets/my
export const listMyTickets = async (req, res, next) => {
  try {
    const employeeId = req.user.employee?._id || req.user.employee;
    if (!employeeId) return sendError(res, 'Employee profile required', 400);

    const { status, category, priority, search, page = 1, limit = 20 } = req.query;
    const query = { requester: employeeId, mergedInto: null };
    if (status) query.status = status;
    if (category) query.category = category;
    if (priority) query.priority = priority;
    if (search) {
      const rx = { $regex: String(search).trim(), $options: 'i' };
      query.$or = [{ ticketNo: rx }, { subject: rx }, { category: rx }];
    }

    const p = Math.max(1, Number(page));
    const l = Math.min(50, Math.max(1, Number(limit)));

    const [rows, total] = await Promise.all([
      SupportTicket.find(query)
        .populate('assignee', 'employeeId personal.firstName personal.lastName employment.designation')
        .sort({ createdAt: -1 })
        .skip((p - 1) * l)
        .limit(l)
        .lean(),
      SupportTicket.countDocuments(query),
    ]);

    const viewer = await buildViewerContext(req);
    const items = rows.map((r) => stripInternalNotesForEmployee(r, viewer.isSuperAdmin));

    return sendSuccess(res, {
      tickets: items,
      pagination: { page: p, limit: l, total, pages: Math.ceil(total / l) || 1 },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/support/tickets/queue
export const listTicketQueue = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const canQueue = hasAgentRoleOrPerm(viewer, ['ticket.viewAll', 'ticket.manage', 'ticket.viewTeam']);
    if (!canQueue) return sendError(res, 'Insufficient permission to access support queue', 403);

    const { status, category, priority, team, search, page = 1, limit = 25 } = req.query;
    const query = { mergedInto: null };

    if (!viewer.isSuperAdmin && viewer.roleKey !== 'admin') {
      query.isSuperAdminTicket = false;
      if (viewer.roleKey === 'hr') {
        // HR sees HR & general non-Super-Admin tickets (and any HR team tickets)
      } else if (viewer.roleKey === 'it_admin' || viewer.permissions?.includes('ticket.viewAll')) {
        query.isConfidential = false;
        if (viewer.roleKey === 'it_admin') {
          query.$or = [{ team: 'it_admin' }, { assignee: viewer.employeeId }];
        }
      } else if (viewer.permissions?.includes('ticket.viewTeam')) {
        const teamRes = await visibleSubjectIds(req, 'requests');
        query.isConfidential = false;
        if (teamRes.mode === 'subset' && teamRes.ids?.length) {
          query.requester = { $in: teamRes.ids };
        } else if (teamRes.mode !== 'all') {
          query.requester = viewer.employeeId;
        }
      }
    }

    if (status) query.status = status;
    if (category) query.category = category;
    if (priority) query.priority = priority;
    if (team) query.team = team;
    if (search) {
      const rx = { $regex: String(search).trim(), $options: 'i' };
      const searchCond = [{ ticketNo: rx }, { subject: rx }, { category: rx }];
      if (query.$or) {
        query.$and = [{ $or: query.$or }, { $or: searchCond }];
        delete query.$or;
      } else {
        query.$or = searchCond;
      }
    }

    const p = Math.max(1, Number(page));
    const l = Math.min(100, Math.max(1, Number(limit)));

    const [rows, total] = await Promise.all([
      SupportTicket.find(query)
        .populate('requester', 'employeeId personal.firstName personal.lastName employment.designation')
        .populate('assignee', 'employeeId personal.firstName personal.lastName employment.designation')
        .sort({ status: 1, dueAt: 1, createdAt: -1 })
        .skip((p - 1) * l)
        .limit(l)
        .lean(),
      SupportTicket.countDocuments(query),
    ]);

    return sendSuccess(res, {
      tickets: rows,
      pagination: { page: p, limit: l, total, pages: Math.ceil(total / l) || 1 },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/support/tickets/:id
export const getTicketById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Ticket not found', 404);
    }

    const viewer = await buildViewerContext(req);
    const ticket = await SupportTicket.findById(id)
      .populate('requester', 'employeeId personal.firstName personal.lastName employment.designation')
      .populate('assignee', 'employeeId personal.firstName personal.lastName employment.designation')
      .populate('mergedInto', 'ticketNo subject status');

    if (!ticket) return sendError(res, 'Ticket not found', 404);

    const access = getAuthorizedAgentAccess(viewer, ticket);
    if (!access.allowed) {
      return sendError(res, access.statusCode === 404 ? 'Ticket not found' : 'Access denied', access.statusCode);
    }

    // Employees (including requester if non-agent) NEVER receive internal notes
    const allowInternal = access.isAgent && !access.isRequester ? true : viewer.isSuperAdmin || (access.isAgent && hasAgentRoleOrPerm(viewer, ['ticket.manage']));
    return sendSuccess(res, stripInternalNotesForEmployee(ticket, allowInternal));
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/support/tickets/:id/reply
export const replyTicket = async (req, res, next) => {
  try {
    const { id } = req.params;
    const isInternalFlag = req.body.isInternal === true || req.body.isInternal === 'true';
    const parsed = replySchema.safeParse({ body: req.body.body, isInternal: isInternalFlag });
    if (!parsed.success) {
      return sendError(res, parsed.error.issues[0]?.message || 'Reply body required', 400);
    }

    const viewer = await buildViewerContext(req);
    const ticket = await SupportTicket.findById(id);
    if (!ticket) return sendError(res, 'Ticket not found', 404);

    const access = getAuthorizedAgentAccess(viewer, ticket);
    if (!access.allowed) {
      return sendError(res, access.statusCode === 404 ? 'Ticket not found' : 'Access denied', access.statusCode);
    }

    if (parsed.data.isInternal && !access.isAgent) {
      return sendError(res, 'Only support agents can post internal notes', 403);
    }

    const actorEmp = viewer.employeeId ? await Employee.findById(viewer.employeeId).select('personal').lean() : null;
    const actorName = actorEmp ? `${actorEmp.personal?.firstName || ''} ${actorEmp.personal?.lastName || ''}`.trim() : req.user.email;
    const attachments = extractUploadedAttachments(req.files);

    ticket.messages.push({
      authorUser: req.user._id,
      authorEmployee: viewer.employeeId || null,
      authorName: actorName,
      authorRole: access.isAgent && !access.isRequester ? viewer.roleKey : 'employee',
      body: sanitizeRichText(parsed.data.body),
      attachments,
      isInternal: parsed.data.isInternal,
    });

    if (access.isAgent && !access.isRequester) {
      if (!ticket.firstResponseAt && !parsed.data.isInternal) {
        ticket.firstResponseAt = new Date();
      }
      if (ticket.status === 'open' || ticket.status === 'reopened') {
        ticket.status = parsed.data.isInternal ? ticket.status : 'waiting_for_employee';
      }
    } else if (ticket.status === 'waiting_for_employee') {
      ticket.status = 'in_progress';
    }

    ticket.history.push({
      action: parsed.data.isInternal ? 'INTERNAL_NOTE' : 'REPLY',
      actorUser: req.user._id,
      actorName,
      note: parsed.data.isInternal ? 'Added internal note' : 'Added reply',
    });

    await ticket.save();

    // Notify counterparty for public replies (never reveal internal notes or protected tickets)
    if (!parsed.data.isInternal) {
      if (access.isAgent && !access.isRequester && String(ticket.requesterUser) !== String(req.user._id)) {
        await notifyUser({
          userId: ticket.requesterUser,
          title: `Reply on ${ticket.ticketNo}`,
          message: sanitizePlainText(parsed.data.body).slice(0, 120),
          link: `/support?ticket=${ticket._id}`,
          type: 'ticket',
        });
      } else if (ticket.assignee) {
        const assigneeUser = await User.findOne({ employee: ticket.assignee, isActive: true }).select('_id').lean();
        if (assigneeUser && String(assigneeUser._id) !== String(req.user._id)) {
          await notifyUser({
            userId: assigneeUser._id,
            title: `Employee replied on ${ticket.ticketNo}`,
            message: sanitizePlainText(parsed.data.body).slice(0, 120),
            link: `/support?ticket=${ticket._id}`,
            type: 'ticket',
          });
        }
      }
    }

    const allowInternal = access.isAgent && (!access.isRequester || viewer.isSuperAdmin);
    return sendSuccess(res, stripInternalNotesForEmployee(ticket, allowInternal), 'Reply added');
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/support/tickets/:id/reopen
export const reopenTicket = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return sendError(res, 'Ticket not found', 404);

    const access = getAuthorizedAgentAccess(viewer, ticket);
    if (!access.allowed) {
      return sendError(res, access.statusCode === 404 ? 'Ticket not found' : 'Access denied', access.statusCode);
    }

    if (!['resolved', 'closed'].includes(ticket.status)) {
      return sendError(res, 'Only resolved or closed tickets can be reopened', 400);
    }

    const settings = await getSupportSettings();
    const refDate = ticket.resolvedAt || ticket.closedAt || ticket.updatedAt;
    const daysElapsed = (Date.now() - new Date(refDate).getTime()) / (1000 * 60 * 60 * 24);
    if (daysElapsed > settings.reopenWindowDays) {
      return sendError(res, `Tickets can only be reopened within ${settings.reopenWindowDays} days of resolution`, 400);
    }

    ticket.status = 'reopened';
    ticket.history.push({
      action: 'REOPENED',
      actorUser: req.user._id,
      actorName: req.user.email,
      toValue: 'reopened',
      note: sanitizePlainText(req.body?.reason || 'Reopened by requester'),
    });
    await ticket.save();

    return sendSuccess(res, stripInternalNotesForEmployee(ticket, access.isAgent && !access.isRequester), 'Ticket reopened');
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/support/tickets/:id/rate
export const rateTicket = async (req, res, next) => {
  try {
    const parsed = rateSchema.safeParse({
      rating: Number(req.body.rating),
      comment: req.body.comment || '',
    });
    if (!parsed.success) return sendError(res, 'Rating must be between 1 and 5', 400);

    const viewer = await buildViewerContext(req);
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return sendError(res, 'Ticket not found', 404);

    const isRequester = String(ticket.requester) === String(viewer.employeeId || '');
    if (!isRequester && !viewer.isSuperAdmin) {
      return sendError(res, 'Only the requester can submit satisfaction rating', 403);
    }
    if (!['resolved', 'closed'].includes(ticket.status)) {
      return sendError(res, 'You can rate a ticket only after it is resolved or closed', 400);
    }

    ticket.satisfaction = {
      rating: parsed.data.rating,
      comment: sanitizePlainText(parsed.data.comment),
      ratedAt: new Date(),
    };
    ticket.history.push({
      action: 'RATED',
      actorUser: req.user._id,
      actorName: req.user.email,
      toValue: String(parsed.data.rating),
      note: 'Submitted satisfaction rating',
    });
    await ticket.save();

    return sendSuccess(res, stripInternalNotesForEmployee(ticket, viewer.isSuperAdmin), 'Thank you for your feedback');
  } catch (err) {
    next(err);
  }
};

// PATCH /api/v1/support/tickets/:id/manage (assign, change status)
export const updateTicketByAgent = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!hasAgentRoleOrPerm(viewer, ['ticket.manage', 'ticket.assign'])) {
      return sendError(res, 'Only support agents can manage tickets', 403);
    }

    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return sendError(res, 'Ticket not found', 404);
    const access = getAuthorizedAgentAccess(viewer, ticket);
    if (!access.allowed || !access.isAgent) {
      return sendError(res, access.statusCode === 404 ? 'Ticket not found' : 'Access denied', access.statusCode || 403);
    }

    const { status, assignee, team, priority, note } = req.body;
    if (status && ['open', 'in_progress', 'waiting_for_employee', 'resolved', 'closed', 'reopened'].includes(status)) {
      const prevStatus = ticket.status;
      ticket.status = status;
      if (status === 'resolved' && !ticket.resolvedAt) ticket.resolvedAt = new Date();
      if (status === 'closed' && !ticket.closedAt) ticket.closedAt = new Date();
      ticket.history.push({
        action: 'STATUS_CHANGE',
        actorUser: req.user._id,
        actorName: req.user.email,
        fromValue: prevStatus,
        toValue: status,
        note: sanitizePlainText(note || ''),
      });
    }

    if (assignee !== undefined) {
      ticket.assignee = assignee || null;
      ticket.history.push({
        action: 'ASSIGNED',
        actorUser: req.user._id,
        actorName: req.user.email,
        toValue: String(assignee || 'unassigned'),
      });
    }

    if (team && ['hr', 'it_admin', 'super_admin'].includes(team)) {
      if (team === 'super_admin' || ticket.isSuperAdminTicket) {
        if (!viewer.isSuperAdmin) return sendError(res, 'Only Super Admin can route to super_admin', 403);
      }
      ticket.team = team;
    }

    if (priority && ['low', 'normal', 'high', 'urgent'].includes(priority)) {
      ticket.priority = priority;
    }

    await ticket.save();

    if (status === 'resolved' && String(ticket.requesterUser) !== String(req.user._id)) {
      await notifyUser({
        userId: ticket.requesterUser,
        title: `Ticket Resolved: ${ticket.ticketNo}`,
        message: `${ticket.subject} — Please rate your experience or reopen within 7 days if needed.`,
        link: `/support?ticket=${ticket._id}`,
        type: 'ticket',
      });
    }

    return sendSuccess(res, ticket, 'Ticket updated');
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/support/tickets/:id/merge
export const mergeDuplicateTickets = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!hasAgentRoleOrPerm(viewer, ['ticket.manage'])) return sendError(res, 'Forbidden', 403);

    const { targetTicketId } = req.body;
    const [source, target] = await Promise.all([
      SupportTicket.findById(req.params.id),
      SupportTicket.findById(targetTicketId),
    ]);
    if (!source || !target) return sendError(res, 'Ticket not found', 404);
    if ((source.isSuperAdminTicket || target.isSuperAdminTicket) && !viewer.isSuperAdmin) {
      return sendError(res, 'Ticket not found', 404);
    }

    source.mergedInto = target._id;
    source.status = 'closed';
    source.closedAt = new Date();
    source.history.push({
      action: 'MERGED',
      actorUser: req.user._id,
      actorName: req.user.email,
      toValue: target.ticketNo,
    });
    await source.save();

    target.history.push({
      action: 'MERGED_FROM',
      actorUser: req.user._id,
      actorName: req.user.email,
      fromValue: source.ticketNo,
    });
    await target.save();

    return sendSuccess(res, { source, target }, `Merged ${source.ticketNo} into ${target.ticketNo}`);
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/support/tickets/bulk-close
export const bulkCloseTickets = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!hasAgentRoleOrPerm(viewer, ['ticket.manage'])) return sendError(res, 'Forbidden', 403);

    const { ticketIds = [], note = 'Bulk closed by agent' } = req.body;
    const filter = { _id: { $in: ticketIds } };
    if (!viewer.isSuperAdmin) filter.isSuperAdminTicket = false;

    const result = await SupportTicket.updateMany(filter, {
      $set: { status: 'closed', closedAt: new Date() },
      $push: {
        history: {
          action: 'BULK_CLOSED',
          actorUser: req.user._id,
          actorName: req.user.email,
          toValue: 'closed',
          note: sanitizePlainText(note),
          at: new Date(),
        },
      },
    });

    return sendSuccess(res, { closedCount: result.modifiedCount }, `Closed ${result.modifiedCount} tickets`);
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/support/reports
export const getSupportReports = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!hasAgentRoleOrPerm(viewer, ['ticket.viewAll', 'ticket.manage'])) {
      return sendError(res, 'Forbidden', 403);
    }

    const baseMatch = { mergedInto: null };
    if (!viewer.isSuperAdmin) {
      baseMatch.isSuperAdminTicket = false;
      if (viewer.roleKey !== 'hr') baseMatch.isConfidential = false;
    }

    const [byCategory, totalOpen, slaBreaches, resolvedList, ratedList] = await Promise.all([
      SupportTicket.aggregate([
        { $match: { ...baseMatch, status: { $in: ['open', 'in_progress', 'waiting_for_employee', 'reopened'] } } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      SupportTicket.countDocuments({ ...baseMatch, status: { $in: ['open', 'in_progress', 'waiting_for_employee', 'reopened'] } }),
      SupportTicket.countDocuments({ ...baseMatch, $or: [{ slaBreached: true }, { status: { $in: ['open', 'in_progress', 'reopened'] }, dueAt: { $lt: new Date() } }] }),
      SupportTicket.find({ ...baseMatch, resolvedAt: { $ne: null } }).select('createdAt resolvedAt').lean(),
      SupportTicket.find({ ...baseMatch, 'satisfaction.rating': { $ne: null } }).select('satisfaction.rating').lean(),
    ]);

    const avgResolutionHours = resolvedList.length
      ? Number(
          (
            resolvedList.reduce((acc, r) => acc + (new Date(r.resolvedAt) - new Date(r.createdAt)) / 3600000, 0) /
            resolvedList.length
          ).toFixed(1)
        )
      : 0;

    const avgSatisfaction = ratedList.length
      ? Number((ratedList.reduce((acc, r) => acc + r.satisfaction.rating, 0) / ratedList.length).toFixed(2))
      : null;

    return sendSuccess(res, {
      totalOpen,
      slaBreaches,
      avgResolutionHours,
      avgSatisfaction,
      satisfactionResponses: ratedList.length,
      openByCategory: byCategory.map((b) => ({ category: b._id, count: b.count })),
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/support/settings
export const fetchSupportSettings = async (req, res, next) => {
  try {
    const settings = await getSupportSettings();
    return sendSuccess(res, settings);
  } catch (err) {
    next(err);
  }
};

// PUT /api/v1/support/settings
export const updateSupportSettingsHandler = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!viewer.isSuperAdmin && !viewer.permissions?.includes('ticket.configure') && viewer.roleKey !== 'hr') {
      return sendError(res, 'Insufficient permissions to configure support settings', 403);
    }

    const { categories, slaHours, useWorkingHours, workStartHour, workEndHour, holidayAware, reopenWindowDays, cannedReplies } = req.body;
    const settings = await getSupportSettings();
    if (Array.isArray(categories)) settings.categories = categories;
    if (slaHours) settings.slaHours = { ...settings.slaHours, ...slaHours };
    if (typeof useWorkingHours === 'boolean') settings.useWorkingHours = useWorkingHours;
    if (workStartHour !== undefined) settings.workStartHour = Number(workStartHour);
    if (workEndHour !== undefined) settings.workEndHour = Number(workEndHour);
    if (typeof holidayAware === 'boolean') settings.holidayAware = holidayAware;
    if (reopenWindowDays !== undefined) settings.reopenWindowDays = Number(reopenWindowDays);
    if (Array.isArray(cannedReplies)) settings.cannedReplies = cannedReplies;
    settings.updatedBy = req.user._id;
    await settings.save();

    return sendSuccess(res, settings, 'Support settings updated');
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/support/sla/check
export const runSlaEscalationCheck = async (req, res, next) => {
  try {
    const preview = req.query.preview === 'true' || req.body?.preview === true;
    const result = await evaluateTicketSlaEscalations({ preview });
    return sendSuccess(res, result, result.blockedReason || 'SLA escalation evaluation complete');
  } catch (err) {
    next(err);
  }
};

// Knowledge Base endpoints
export const listKnowledgeArticles = async (req, res, next) => {
  try {
    const { q, category, page = 1, limit = 20 } = req.query;
    const query = { isPublished: true };
    if (category) query.category = category;
    if (q) {
      const rx = { $regex: String(q).trim(), $options: 'i' };
      query.$or = [{ title: rx }, { summary: rx }, { body: rx }, { tags: rx }];
    }

    const p = Math.max(1, Number(page));
    const l = Math.min(50, Math.max(1, Number(limit)));

    const [articles, total] = await Promise.all([
      KnowledgeArticle.find(query).sort({ helpfulCount: -1, createdAt: -1 }).skip((p - 1) * l).limit(l).lean(),
      KnowledgeArticle.countDocuments(query),
    ]);

    return sendSuccess(res, { articles, pagination: { page: p, limit: l, total } });
  } catch (err) {
    next(err);
  }
};

export const createKnowledgeArticle = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!viewer.isSuperAdmin && !viewer.permissions?.includes('kb.manage') && viewer.roleKey !== 'hr' && viewer.roleKey !== 'it_admin') {
      return sendError(res, 'Forbidden', 403);
    }

    const { title, category, summary, body, tags = [] } = req.body;
    if (!title || !body) return sendError(res, 'Title and body are required', 400);
    const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)}-${Date.now().toString().slice(-4)}`;

    const article = await KnowledgeArticle.create({
      title: sanitizePlainText(title),
      slug,
      category: sanitizePlainText(category || 'General'),
      summary: sanitizePlainText(summary || ''),
      body: sanitizeRichText(body),
      tags: Array.isArray(tags) ? tags.map(sanitizePlainText) : [],
      createdBy: req.user._id,
    });

    return sendSuccess(res, article, 'Knowledge article created', 201);
  } catch (err) {
    next(err);
  }
};

export const voteKnowledgeArticle = async (req, res, next) => {
  try {
    const { helpful } = req.body;
    const inc = helpful ? { helpfulCount: 1 } : { notHelpfulCount: 1 };
    const article = await KnowledgeArticle.findByIdAndUpdate(req.params.id, { $inc: inc }, { new: true });
    if (!article) return sendError(res, 'Article not found', 404);
    return sendSuccess(res, article, 'Feedback recorded');
  } catch (err) {
    next(err);
  }
};

export default {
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
};
