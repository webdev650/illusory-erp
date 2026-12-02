import Counter from '../models/Counter.js';
import Holiday from '../models/Holiday.js';
import SupportSettings, { DEFAULT_SUPPORT_CATEGORIES } from '../models/SupportSettings.js';
import SupportTicket from '../models/SupportTicket.js';
import AttendancePolicy from '../models/AttendancePolicy.js';
import Employee from '../models/Employee.js';
import User from '../models/User.js';
import Role from '../models/Role.js';
import { notifyUser } from './notification.service.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Generates atomic ticket number in series: IDS/TKT/<yy>/<0001>
 */
export const generateTicketNumber = async () => {
  const istNow = new Date(Date.now() + IST_OFFSET_MS);
  const fullYear = istNow.getUTCFullYear();
  const yy = String(fullYear).slice(-2);
  const counterKey = `support_ticket_${fullYear}`;

  const counter = await Counter.findOneAndUpdate(
    { _id: counterKey },
    {
      $inc: { seq: 1 },
      $setOnInsert: { prefix: `IDS/TKT/${yy}`, year: fullYear },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  const padded = String(counter.seq).padStart(4, '0');
  return `IDS/TKT/${yy}/${padded}`;
};

/**
 * Retrieves or initializes default SupportSettings.
 */
export const getSupportSettings = async () => {
  let settings = await SupportSettings.findOne({ key: 'default' });
  if (!settings) {
    settings = await SupportSettings.create({
      key: 'default',
      categories: DEFAULT_SUPPORT_CATEGORIES,
    });
  }
  return settings;
};

/**
 * Formats an IST date string YYYY-MM-DD from a UTC Date.
 */
const toIstDateStr = (utcDate) => {
  const ist = new Date(utcDate.getTime() + IST_OFFSET_MS);
  return ist.toISOString().slice(0, 10);
};

/**
 * Calculates SLA due Date (UTC) respecting studio working hours (IST) and holidays.
 */
export const calculateSlaDueDate = async ({
  startDate = new Date(),
  priority = 'normal',
  settings = null,
}) => {
  const cfg = settings || (await getSupportSettings());
  const targetHours = Number(cfg.slaHours?.[priority] || 24);
  const start = new Date(startDate);

  // Gather active holidays within next 60 days
  const horizonEnd = new Date(start.getTime() + 60 * 24 * 60 * 60 * 1000);
  const holidaySet = new Set();
  if (cfg.holidayAware !== false) {
    const holidays = await Holiday.find({
      isActive: { $ne: false },
      date: {
        $gte: new Date(start.getTime() - 24 * 60 * 60 * 1000),
        $lte: horizonEnd,
      },
    })
      .select('date')
      .lean();
    for (const h of holidays) {
      holidaySet.add(toIstDateStr(new Date(h.date)));
    }
  }

  // Non-working hours mode: advance whole hours while optionally skipping Sundays/holidays
  if (!cfg.useWorkingHours) {
    let remainingMs = targetHours * 60 * 60 * 1000;
    let cursor = new Date(start);
    const stepMs = 60 * 60 * 1000;
    let safety = 0;
    while (remainingMs > 0 && safety < 2000) {
      safety += 1;
      const next = new Date(cursor.getTime() + Math.min(stepMs, remainingMs));
      const istMid = new Date(next.getTime() + IST_OFFSET_MS);
      const dayOfWeek = istMid.getUTCDay();
      const dateStr = istMid.toISOString().slice(0, 10);
      if (cfg.holidayAware !== false && (dayOfWeek === 0 || holidaySet.has(dateStr))) {
        cursor = next;
        continue;
      }
      remainingMs -= Math.min(stepMs, remainingMs);
      cursor = next;
    }
    return cursor;
  }

  // Working-hours SLA mode (steps in 15-minute increments across studio hours in IST)
  const startMinOfDay = Math.round((Number(cfg.workStartHour) || 10) * 60);
  const endMinOfDay = Math.round((Number(cfg.workEndHour) || 18.75) * 60);
  let remainingMinutes = Math.round(targetHours * 60);
  let cursorMs = start.getTime();
  let safety = 0;

  while (remainingMinutes > 0 && safety < 8000) {
    safety += 1;
    cursorMs += 15 * 60 * 1000;
    const ist = new Date(cursorMs + IST_OFFSET_MS);
    const dayOfWeek = ist.getUTCDay();
    const dateStr = ist.toISOString().slice(0, 10);
    if (dayOfWeek === 0 || (cfg.holidayAware !== false && holidaySet.has(dateStr))) {
      continue;
    }
    const minOfDay = ist.getUTCHours() * 60 + ist.getUTCMinutes();
    if (minOfDay > startMinOfDay && minOfDay <= endMinOfDay) {
      remainingMinutes -= 15;
    }
  }

  return new Date(cursorMs);
};

/**
 * Evaluates SLA breaches and upcoming reminders.
 * Never dispatches live alerts when AttendancePolicy.automationEnabled is false unless preview=true.
 */
export const evaluateTicketSlaEscalations = async ({ preview = false } = {}) => {
  const policy = await AttendancePolicy.findOne({ isActive: true }).lean();
  const automationEnabled = Boolean(policy?.automationEnabled);
  const now = new Date();
  const soonWindow = new Date(now.getTime() + 2 * 60 * 60 * 1000);

  const openStatuses = ['open', 'in_progress', 'waiting_for_employee', 'reopened'];
  const candidates = await SupportTicket.find({
    status: { $in: openStatuses },
    mergedInto: null,
    $or: [
      { dueAt: { $lte: now }, slaBreached: false },
      { dueAt: { $lte: soonWindow }, escalationSentAt: null },
    ],
  })
    .populate('assignee', 'personal.firstName personal.lastName')
    .select('ticketNo subject priority team status dueAt slaBreached escalationSentAt assignee isSuperAdminTicket')
    .lean();

  if (!automationEnabled && !preview) {
    return {
      executed: false,
      automationEnabled: false,
      preview: false,
      blockedReason: 'Automation is OFF (automationEnabled: false). Use preview mode to inspect.',
      candidateCount: candidates.length,
      candidates: [],
    };
  }

  if (preview) {
    return {
      executed: false,
      automationEnabled,
      preview: true,
      candidateCount: candidates.length,
      candidates: candidates.map((c) => ({
        _id: c._id,
        ticketNo: c.ticketNo,
        subject: c.subject,
        priority: c.priority,
        team: c.team,
        dueAt: c.dueAt,
        wouldBreach: new Date(c.dueAt) <= now,
      })),
    };
  }

  // Live execution when automationEnabled === true
  let updatedCount = 0;
  const superAdminRole = await Role.findOne({ key: 'super_admin' }).select('_id').lean();
  const superAdmins = superAdminRole
    ? await User.find({ role: superAdminRole._id, isActive: true }).select('_id').lean()
    : [];

  for (const t of candidates) {
    const breached = new Date(t.dueAt) <= now;
    await SupportTicket.findByIdAndUpdate(t._id, {
      $set: {
        slaBreached: breached || t.slaBreached,
        escalationSentAt: now,
      },
    });
    updatedCount += 1;

    // Notify assignee or team leads; Super Admin tickets alert Super Admins only
    if (t.isSuperAdminTicket) {
      for (const sa of superAdmins) {
        await notifyUser({
          userId: sa._id,
          title: `SLA ${breached ? 'Breach' : 'Reminder'}: ${t.ticketNo}`,
          message: t.subject,
          link: `/support?ticket=${t._id}`,
          type: 'ticket',
        });
      }
    } else if (t.assignee?._id) {
      const assigneeUser = await User.findOne({ employee: t.assignee._id, isActive: true }).select('_id').lean();
      if (assigneeUser) {
        await notifyUser({
          userId: assigneeUser._id,
          title: `SLA ${breached ? 'Breach' : 'Reminder'}: ${t.ticketNo}`,
          message: t.subject,
          link: `/support?ticket=${t._id}`,
          type: 'ticket',
        });
      }
    }
  }

  return {
    executed: true,
    automationEnabled: true,
    preview: false,
    updatedCount,
    candidateCount: candidates.length,
  };
};

/**
 * Determines ticket routing team and auto-assignee from SupportSettings & protected/Super Admin rules.
 */
export const resolveTicketRouting = async ({ category, requesterUser, requesterEmployee, aboutEmployeeId }) => {
  const settings = await getSupportSettings();
  const catRule = settings.categories.find(
    (c) => c.name.toLowerCase() === String(category || '').toLowerCase()
  );

  // Check if requester or aboutEmployee is a Super Admin or isProtected
  const requesterRoleKey = requesterUser?.role?.key || '';
  let isAboutProtected = false;
  if (aboutEmployeeId) {
    const aboutEmp = await Employee.findById(aboutEmployeeId).select('isProtected').lean();
    const aboutUser = await User.findOne({ employee: aboutEmployeeId }).populate('role', 'key').lean();
    isAboutProtected = Boolean(aboutEmp?.isProtected) || aboutUser?.role?.key === 'super_admin';
  }

  const isSuperAdminTicket =
    requesterRoleKey === 'super_admin' ||
    Boolean(requesterEmployee?.isProtected) ||
    isAboutProtected;

  if (isSuperAdminTicket) {
    return {
      team: 'super_admin',
      assignee: null,
      isConfidential: true,
      isSuperAdminTicket: true,
      settings,
    };
  }

  const defaultTeam = catRule?.defaultTeam || 'hr';
  const isConfidential = Boolean(catRule?.isConfidentialDefault);
  const autoAssignee = catRule?.autoAssigneeEmployee || null;

  return {
    team: defaultTeam,
    assignee: autoAssignee,
    isConfidential,
    isSuperAdminTicket: false,
    settings,
  };
};

export default {
  generateTicketNumber,
  getSupportSettings,
  calculateSlaDueDate,
  evaluateTicketSlaEscalations,
  resolveTicketRouting,
};
