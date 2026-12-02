import Meeting from '../models/Meeting.js';
import Holiday from '../models/Holiday.js';
import LeaveRequest from '../models/LeaveRequest.js';
import Attendance from '../models/Attendance.js';
import Employee from '../models/Employee.js';
import crypto from 'crypto';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Checks whether a meeting room has any overlapping non-cancelled booking.
 */
export const detectRoomClash = async ({ roomId, startAt, endAt, excludeMeetingId = null }) => {
  if (!roomId) return null;
  const query = {
    room: roomId,
    status: { $ne: 'cancelled' },
    roomBookingStatus: { $in: ['confirmed', 'pending_approval'] },
    startAt: { $lt: new Date(endAt) },
    endAt: { $gt: new Date(startAt) },
  };
  if (excludeMeetingId) {
    query._id = { $ne: excludeMeetingId };
  }
  const existing = await Meeting.findOne(query).select('_id title startAt endAt roomBookingStatus').lean();
  return existing;
};

/**
 * Expands recurrence schedule into UTC { startAt, endAt } windows.
 */
export const expandRecurringOccurrences = ({ startAt, endAt, recurrence = {} }) => {
  const s0 = new Date(startAt);
  const e0 = new Date(endAt);
  const durationMs = e0.getTime() - s0.getTime();
  const freq = recurrence?.frequency || 'none';
  if (freq === 'none' || !freq) {
    return [{ startAt: s0, endAt: e0 }];
  }

  const maxCount = Math.min(30, Math.max(1, Number(recurrence.count || 1)));
  const interval = Math.max(1, Number(recurrence.interval || 1));
  const until = recurrence.until ? new Date(recurrence.until) : null;
  const occurrences = [];

  for (let i = 0; i < maxCount; i += 1) {
    let occStart;
    if (freq === 'daily') {
      occStart = new Date(s0.getTime() + i * interval * 24 * 60 * 60 * 1000);
    } else if (freq === 'weekly') {
      occStart = new Date(s0.getTime() + i * interval * 7 * 24 * 60 * 60 * 1000);
    } else if (freq === 'monthly') {
      const shifted = new Date(s0.getTime());
      shifted.setUTCMonth(shifted.getUTCMonth() + i * interval);
      occStart = shifted;
    } else {
      occStart = new Date(s0.getTime());
    }

    if (until && occStart > until) break;
    occurrences.push({
      startAt: occStart,
      endAt: new Date(occStart.getTime() + durationMs),
    });
  }

  return occurrences;
};

/**
 * Generates a unique series ID for recurring meetings.
 */
export const createSeriesId = () => `SER-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

/**
 * Merges overlapping { startAt, endAt } busy intervals.
 */
const mergeBusyIntervals = (intervals) => {
  if (!intervals.length) return [];
  const sorted = [...intervals].sort((a, b) => new Date(a.startAt) - new Date(b.startAt));
  const merged = [{ startAt: new Date(sorted[0].startAt), endAt: new Date(sorted[0].endAt), status: 'busy' }];

  for (let i = 1; i < sorted.length; i += 1) {
    const currStart = new Date(sorted[i].startAt);
    const currEnd = new Date(sorted[i].endAt);
    const last = merged[merged.length - 1];
    if (currStart <= last.endAt) {
      if (currEnd > last.endAt) last.endAt = currEnd;
    } else {
      merged.push({ startAt: currStart, endAt: currEnd, status: 'busy' });
    }
  }
  return merged;
};

/**
 * Free-slot finder across attendees on an IST date (YYYY-MM-DD).
 * Uses attendance status/breaks, approved leave, holidays, and scheduled meetings as busy time.
 * PRIVACY RULE: Never exposes leave reasons, leave types, attendance notes, or non-participant meeting titles — ONLY 'busy'.
 */
export const computeFreeSlots = async ({ employeeIds = [], dateStr }) => {
  // Compute IST day start & end in UTC
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const istMidnightUtc = new Date(Date.UTC(y, m - 1, d, 0, 0, 0) - IST_OFFSET_MS);
  const istEndUtc = new Date(istMidnightUtc.getTime() + 24 * 60 * 60 * 1000 - 1);

  // Studio working window in UTC for that IST day: 10:00 IST to 18:45 IST
  const workStartUtc = new Date(istMidnightUtc.getTime() + 10 * 60 * 60 * 1000);
  const workEndUtc = new Date(istMidnightUtc.getTime() + (18 * 60 + 45) * 60 * 1000);

  const uniqueIds = [...new Set(employeeIds.map((id) => String(id)).filter(Boolean))];
  if (!uniqueIds.length) {
    return { date: dateStr, isStudioHoliday: false, busyByEmployee: {}, commonFreeSlots: [] };
  }

  // 1. Check Studio Holiday / Sunday
  const istCheckDate = new Date(Date.UTC(y, m - 1, d));
  const isSunday = istCheckDate.getUTCDay() === 0;
  const holiday = await Holiday.findOne({
    isActive: { $ne: false },
    date: { $gte: istMidnightUtc, $lte: istEndUtc },
  })
    .select('_id')
    .lean();

  const isStudioHoliday = isSunday || Boolean(holiday);

  // 2. Approved leaves for employees covering this IST date
  const approvedLeaves = await LeaveRequest.find({
    employee: { $in: uniqueIds },
    status: 'approved',
    fromDate: { $lte: istEndUtc },
    toDate: { $gte: istMidnightUtc },
  })
    .select('employee')
    .lean();
  const onLeaveSet = new Set(approvedLeaves.map((l) => String(l.employee)));

  // 3. Attendance records on that date (check active breaks or absent/on_leave status; never return notes)
  const attStartWindow = new Date(istMidnightUtc.getTime() - 12 * 60 * 60 * 1000);
  const attEndWindow = new Date(istEndUtc.getTime() + 12 * 60 * 60 * 1000);
  const attendanceRecords = await Attendance.find({
    employee: { $in: uniqueIds },
    date: { $gte: attStartWindow, $lte: attEndWindow },
  })
    .select('employee date status breaks')
    .lean();
  const attByEmp = new Map();
  for (const rec of attendanceRecords) {
    const recIst = new Date(new Date(rec.date).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
    if (recIst === dateStr) {
      attByEmp.set(String(rec.employee), rec);
    }
  }

  // 4. Existing scheduled meetings (organiser or attendees not declined)
  const meetings = await Meeting.find({
    status: 'scheduled',
    startAt: { $lt: istEndUtc },
    endAt: { $gt: istMidnightUtc },
    $or: [
      { organiser: { $in: uniqueIds } },
      { attendees: { $elemMatch: { employee: { $in: uniqueIds }, status: { $ne: 'declined' } } } },
    ],
  })
    .select('organiser attendees.employee attendees.status startAt endAt')
    .lean();

  const busyByEmployee = {};
  const allBusy = [];

  for (const empId of uniqueIds) {
    const list = [];

    if (isStudioHoliday || onLeaveSet.has(empId)) {
      list.push({ startAt: workStartUtc, endAt: workEndUtc, status: 'busy' });
    } else {
      const att = attByEmp.get(empId);
      if (att) {
        if (['on_leave', 'absent', 'leave'].includes(att.status)) {
          list.push({ startAt: workStartUtc, endAt: workEndUtc, status: 'busy' });
        }
        for (const brk of att.breaks || []) {
          if (brk.breakIn && brk.breakOut) {
            list.push({ startAt: new Date(brk.breakIn), endAt: new Date(brk.breakOut), status: 'busy' });
          } else if (brk.breakIn && !brk.breakOut) {
            list.push({
              startAt: new Date(brk.breakIn),
              endAt: new Date(new Date(brk.breakIn).getTime() + 30 * 60 * 1000),
              status: 'busy',
            });
          }
        }
      }

      for (const mt of meetings) {
        const isOrg = String(mt.organiser) === empId;
        const isAtt = (mt.attendees || []).some(
          (a) => String(a.employee) === empId && a.status !== 'declined'
        );
        if (isOrg || isAtt) {
          list.push({ startAt: new Date(mt.startAt), endAt: new Date(mt.endAt), status: 'busy' });
        }
      }
    }

    const merged = mergeBusyIntervals(list);
    busyByEmployee[empId] = merged;
    allBusy.push(...merged);
  }

  // Compute common 30-min free slots within 10:00 - 18:45 IST
  const combinedBusy = mergeBusyIntervals(allBusy);
  const commonFreeSlots = [];
  let cursor = new Date(workStartUtc);
  const slotMs = 30 * 60 * 1000;

  while (cursor.getTime() + slotMs <= workEndUtc.getTime()) {
    const slotEnd = new Date(cursor.getTime() + slotMs);
    const overlaps = combinedBusy.some((b) => cursor < b.endAt && slotEnd > b.startAt);
    if (!overlaps) {
      const last = commonFreeSlots[commonFreeSlots.length - 1];
      if (last && last.endAt.getTime() === cursor.getTime()) {
        last.endAt = slotEnd;
      } else {
        commonFreeSlots.push({ startAt: new Date(cursor), endAt: slotEnd });
      }
    }
    cursor = slotEnd;
  }

  return {
    date: dateStr,
    isStudioHoliday,
    workWindow: { startAt: workStartUtc, endAt: workEndUtc },
    busyByEmployee,
    commonFreeSlots,
  };
};

export default {
  detectRoomClash,
  expandRecurringOccurrences,
  createSeriesId,
  computeFreeSlots,
};
