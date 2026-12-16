import { Notification } from '../models/Notification.js';
import { NotificationPreference } from '../models/NotificationPreference.js';
import {
  NOTIFICATION_EVENTS,
  MANDATORY_CATEGORIES,
  renderEventTitle,
} from './notificationRegistry.js';

// Map<userId, Set<{ res, sessionId }>>
const sseClients = new Map();

export const addSseClient = (userId, sessionId, res) => {
  const key = String(userId);
  if (!sseClients.has(key)) sseClients.set(key, new Set());
  const entry = { res, sessionId: sessionId ? String(sessionId) : null };
  sseClients.get(key).add(entry);
  return entry;
};

export const removeSseClient = (userId, entry) => {
  const key = String(userId);
  const set = sseClients.get(key);
  if (!set) return;
  set.delete(entry);
  if (set.size === 0) sseClients.delete(key);
};

export const closeSessionStreams = (sessionId) => {
  if (!sessionId) return;
  const target = String(sessionId);
  for (const [uid, set] of sseClients.entries()) {
    for (const entry of set) {
      if (entry.sessionId === target) {
        try {
          entry.res.write('event: session_ended\ndata: {}\n\n');
          entry.res.end();
        } catch {
          // ignore closed stream
        }
        set.delete(entry);
      }
    }
    if (set.size === 0) sseClients.delete(uid);
  }
};

export const pushToUserSse = (userId, eventName, payload) => {
  const set = sseClients.get(String(userId));
  if (!set) return 0;
  let sent = 0;
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const entry of set) {
    try {
      entry.res.write(frame);
      sent++;
    } catch {
      set.delete(entry);
    }
  }
  return sent;
};

export const emitRealtimeNotification = async ({
  eventKey,
  actorId,
  recipientId,
  vars = {},
  link = null,
}) => {
  if (!recipientId) return null;
  if (actorId && String(actorId) === String(recipientId)) {
    return null; // Never notify the actor about their own action
  }

  const def = NOTIFICATION_EVENTS[eventKey] || {
    module: 'general',
    category: 'tasks',
    priority: 'normal',
    sound: 'normal',
    link: '/',
    groupKey: eventKey,
  };

  const pref = await NotificationPreference.findOne({ user: recipientId }).lean();
  const isMandatory = MANDATORY_CATEGORIES.has(def.category);
  if (!isMandatory && pref?.categories && pref.categories[def.category] === false) {
    return null;
  }

  const title = renderEventTitle(eventKey, vars);
  const targetLink = link || def.link.replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ''));

  // Group similar events within 60 seconds
  const sixtySecAgo = new Date(Date.now() - 60 * 1000);
  const recent = await Notification.findOne({
    user: recipientId,
    type: eventKey,
    createdAt: { $gte: sixtySecAgo },
    isRead: false,
  }).sort({ createdAt: -1 });

  let doc;
  if (recent) {
    recent.title = title;
    recent.link = targetLink;
    await recent.save();
    doc = recent;
  } else {
    doc = await Notification.create({
      user: recipientId,
      sender: actorId || null,
      type: eventKey,
      title,
      message: vars.message || '',
      link: targetLink,
      priority: def.priority,
      isRead: false,
    });
  }

  const now = new Date();
  const isMuted = pref?.mutedUntil && new Date(pref.mutedUntil) > now;
  const playSound =
    !recent &&
    !isMuted &&
    pref?.soundEnabled !== false &&
    (def.priority === 'high' ? pref?.soundHigh !== false : pref?.soundNormal !== false);

  pushToUserSse(recipientId, 'notification', {
    _id: doc._id,
    type: doc.type,
    title: doc.title,
    link: doc.link,
    priority: def.priority,
    sound: playSound ? def.sound : 'none',
    createdAt: doc.createdAt,
  });

  return doc;
};
