import { Notification } from '../models/Notification.js';
import { NotificationPreference } from '../models/NotificationPreference.js';
import { MANDATORY_CATEGORIES } from '../services/notificationRegistry.js';
import { addSseClient, removeSseClient } from '../services/realtimeNotification.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const listNotifications = async (req, res, next) => {
  try {
    const { limit = 20, page = 1 } = req.query;
    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find({ user: req.user._id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit, 10)),
      Notification.countDocuments({ user: req.user._id }),
      Notification.countDocuments({ user: req.user._id, isRead: false }),
    ]);

    return sendSuccess(res, {
      notifications,
      total,
      unreadCount,
    });
  } catch (err) {
    next(err);
  }
};

export const getUnreadCount = async (req, res, next) => {
  try {
    const unreadCount = await Notification.countDocuments({
      user: req.user._id,
      isRead: false,
    });
    return sendSuccess(res, { unreadCount });
  } catch (err) {
    next(err);
  }
};

export const markAsRead = async (req, res, next) => {
  try {
    const { id } = req.params;
    await Notification.findOneAndUpdate(
      { _id: id, user: req.user._id },
      { $set: { isRead: true } }
    );
    return sendSuccess(res, null, 'Notification marked as read');
  } catch (err) {
    next(err);
  }
};

export const markAllAsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      { user: req.user._id, isRead: false },
      { $set: { isRead: true } }
    );
    return sendSuccess(res, null, 'All notifications marked as read');
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/notifications/stream (SSE)
export const streamNotifications = async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const entry = addSseClient(req.user._id, req.sessionId, res);
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const hb = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(hb);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(hb);
    removeSseClient(req.user._id, entry);
  });
};

// GET /api/v1/notifications/preferences
export const getNotificationPreferences = async (req, res, next) => {
  try {
    let pref = await NotificationPreference.findOne({ user: req.user._id }).lean();
    if (!pref) {
      pref = (await NotificationPreference.create({ user: req.user._id })).toObject();
    }
    return sendSuccess(res, pref, 'Notification preferences retrieved');
  } catch (err) {
    next(err);
  }
};

// PUT /api/v1/notifications/preferences
export const updateNotificationPreferences = async (req, res, next) => {
  try {
    const body = req.body || {};
    const update = {};
    if (typeof body.soundEnabled === 'boolean') update.soundEnabled = body.soundEnabled;
    if (typeof body.volume === 'number') update.volume = Math.max(0, Math.min(1, body.volume));
    if (typeof body.soundNormal === 'boolean') update.soundNormal = body.soundNormal;
    if (typeof body.soundHigh === 'boolean') update.soundHigh = body.soundHigh;
    if (body.mutedUntil !== undefined) update.mutedUntil = body.mutedUntil ? new Date(body.mutedUntil) : null;
    if (body.dnd) update.dnd = body.dnd;
    if (body.categories && typeof body.categories === 'object') {
      for (const [k, v] of Object.entries(body.categories)) {
        // Mandatory categories cannot be switched off
        update[`categories.${k}`] = MANDATORY_CATEGORIES.has(k) ? true : Boolean(v);
      }
    }
    if (typeof body.pushEnabled === 'boolean') update.pushEnabled = body.pushEnabled;

    const pref = await NotificationPreference.findOneAndUpdate(
      { user: req.user._id },
      { $set: update },
      { upsert: true, new: true }
    ).lean();
    return sendSuccess(res, pref, 'Notification preferences updated');
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/notifications/sent-by-me
export const getSentByMeNotifications = async (req, res, next) => {
  try {
    const items = await Notification.find({ sender: req.user._id })
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, items, 'Sent notifications retrieved');
  } catch (err) {
    next(err);
  }
};

