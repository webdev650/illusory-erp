import { z } from 'zod';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { AuthSettings } from '../models/AuthSettings.js';
import { PasswordResetToken } from '../models/PasswordResetToken.js';
import {
  signToken,
  setAuthCookies,
  clearAuthCookies,
  signReauthToken,
  setReauthCookie,
  hashToken,
} from '../utils/jwt.js';
import jwt from 'jsonwebtoken';
import {
  createSession,
  rotateSession,
  revokeSession,
  revokeAllUserSessions,
  listUserSessions,
} from '../services/session.service.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { logAudit } from '../middleware/audit.js';
import { sendEmail } from '../services/email.service.js';
import { logger } from '../utils/logger.js';

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(10, 'New password must be at least 10 characters long')
    .regex(/[A-Z]/, 'New password must contain at least one uppercase letter (A-Z)')
    .regex(/[a-z]/, 'New password must contain at least one lowercase letter (a-z)')
    .regex(/[0-9]/, 'New password must contain at least one number (0-9)')
    .regex(/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/, 'New password must contain at least one special symbol (!@#$%^&*...)'),
});

const DUMMY_BCRYPT_HASH = '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890abcdefghijklmnopqr';
const ipFailureTracker = new Map();

export const ensureAuthSettings = async () => {
  let settings = await AuthSettings.findOne({ key: 'default' });
  if (!settings) {
    settings = await AuthSettings.create({ key: 'default' });
  }
  return settings;
};

const padAuthTiming = async (startedAt, minMs = 120) => {
  const elapsed = Date.now() - startedAt;
  if (elapsed < minMs) {
    await new Promise((r) => setTimeout(r, minMs - elapsed));
  }
};

const computePasswordExpiryMeta = (user, settings) => {
  const expiryDays = settings?.passwordExpiryDays || 0;
  if (!expiryDays || expiryDays <= 0) {
    return { passwordExpired: false, passwordExpiryWarningDaysLeft: null };
  }
  const anchor = user.passwordChangedAt || user.createdAt || new Date();
  const expiresAt = new Date(new Date(anchor).getTime() + expiryDays * 86400000);
  const msLeft = expiresAt.getTime() - Date.now();
  if (msLeft <= 0) {
    return { passwordExpired: true, passwordExpiryWarningDaysLeft: 0 };
  }
  const daysLeft = Math.ceil(msLeft / 86400000);
  const warnWindow = settings.passwordExpiryWarningDays || 7;
  return {
    passwordExpired: false,
    passwordExpiryWarningDaysLeft: daysLeft <= warnWindow ? daysLeft : null,
  };
};

export const login = async (req, res, next) => {
  const startedAt = Date.now();
  try {
    const { email, password } = loginSchema.parse(req.body);
    const keepMeSignedInInput = req.body?.keepMeSignedIn;
    const settings = await ensureAuthSettings();

    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || req.socket?.remoteAddress || '127.0.0.1';
    const ipEntry = ipFailureTracker.get(ip);
    if (ipEntry && ipEntry.lockUntil > Date.now()) {
      await padAuthTiming(startedAt);
      return sendError(res, 'Too many failed attempts from this network. Please try again after 15 minutes.', 423);
    }

    const user = await User.findOne({ email: email.toLowerCase() })
      .select('+passwordHash')
      .populate('role')
      .populate('employee');

    if (!user || !user.isActive) {
      await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
      const count = (ipEntry?.count || 0) + 1;
      ipFailureTracker.set(ip, {
        count,
        lockUntil: count >= 15 ? Date.now() + 15 * 60 * 1000 : 0,
      });
      await padAuthTiming(startedAt);
      return sendError(res, 'Invalid email or password.', 401);
    }

    // Check account lockout (15 minutes after 5 consecutive failed attempts)
    if (user.lockUntil && user.lockUntil > new Date()) {
      const remainingMinutes = Math.ceil((user.lockUntil - new Date()) / 60000);
      await padAuthTiming(startedAt);
      return sendError(
        res,
        `Account is temporarily locked due to consecutive failed attempts. Please try again after ${remainingMinutes} minute(s).`,
        423
      );
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      const ipCount = (ipEntry?.count || 0) + 1;
      ipFailureTracker.set(ip, {
        count: ipCount,
        lockUntil: ipCount >= 15 ? Date.now() + 15 * 60 * 1000 : 0,
      });
      if (user.failedLoginAttempts >= 5) {
        user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
        await user.save();
        await padAuthTiming(startedAt);
        return sendError(
          res,
          'Account locked for 15 minutes due to 5 consecutive failed login attempts.',
          423
        );
      }
      await user.save();
      await padAuthTiming(startedAt);
      return sendError(res, 'Invalid email or password.', 401);
    }

    ipFailureTracker.delete(ip);
    const persistent =
      keepMeSignedInInput !== undefined ? Boolean(keepMeSignedInInput) : Boolean(settings.keepMeSignedInDefault);

    // Create session in MongoDB and dual tokens
    const { session, rawRefreshToken, accessToken, expiresAt } = await createSession({
      user,
      roleKey: user.role?.key,
      req,
    });

    setAuthCookies(res, {
      accessToken,
      refreshToken: rawRefreshToken,
      refreshExpiresAt: expiresAt,
      persistent,
    });

    const expiryMeta = computePasswordExpiryMeta(user, settings);
    const mustChange = Boolean(user.mustChangePassword) || expiryMeta.passwordExpired;
    if (expiryMeta.passwordExpired && !user.mustChangePassword) {
      user.mustChangePassword = true;
    }

    // Reset failed attempts, update lastLoginAt, record loginHistory
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lastLoginAt = new Date();

    const userAgent = req.headers['user-agent'] || '';
    let device = 'Desktop';
    if (/mobile/i.test(userAgent)) device = 'Mobile';
    else if (/tablet|ipad/i.test(userAgent)) device = 'Tablet';

    user.loginHistory = user.loginHistory || [];
    user.loginHistory.unshift({
      time: new Date(),
      ip,
      device,
      userAgent: userAgent.slice(0, 200),
    });
    if (user.loginHistory.length > 20) {
      user.loginHistory = user.loginHistory.slice(0, 20);
    }

    await user.save();

    await logAudit({
      req: { ...req, user },
      action: 'USER_LOGIN',
      entity: 'User',
      entityId: user._id,
      changes: { email: user.email, sessionId: session._id, persistent },
    });

    const roleKey = user.role?.key || 'employee';
    const idleTimeoutMinutes = settings.idleTimeoutMinutesByRole?.[roleKey] ?? 0;

    return sendSuccess(
      res,
      {
        token: accessToken,
        user: {
          id: user._id,
          email: user.email,
          role: user.role,
          employee: user.employee,
          mustChangePassword: mustChange,
          passwordExpired: expiryMeta.passwordExpired,
          passwordExpiryWarningDaysLeft: expiryMeta.passwordExpiryWarningDaysLeft,
          idleTimeoutMinutes,
          idleWarningMinutes: settings.idleWarningMinutes || 2,
          privacyNoticeAcceptedAt: user.privacyNoticeAcceptedAt || null,
          lastLoginAt: user.lastLoginAt,
        },
      },
      'Login successful'
    );
  } catch (error) {
    next(error);
  }
};

// ======================== FORGOT / RESET PASSWORD ========================

const forgotPasswordEmailLimiter = new Map();

export const forgotPassword = async (req, res, next) => {
  const startedAt = Date.now();
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return sendError(res, 'Please enter a valid official email address', 400);
    }

    // Per-email rate limit: max 5 requests per 15 minutes
    const now = Date.now();
    const entry = forgotPasswordEmailLimiter.get(email) || { count: 0, resetAt: now + 15 * 60 * 1000 };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + 15 * 60 * 1000;
    }
    entry.count += 1;
    forgotPasswordEmailLimiter.set(email, entry);
    if (entry.count > 5) {
      await padAuthTiming(startedAt, 150);
      return sendError(res, 'Too many reset requests for this email. Please wait 15 minutes.', 429);
    }

    const user = await User.findOne({ email, isActive: true }).populate('employee');
    if (user) {
      const otp = String(crypto.randomInt(100000, 999999));
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);
      const otpHash = hashToken(otp);

      // Invalidate any previous unused tokens for this user
      await PasswordResetToken.updateMany(
        { user: user._id, usedAt: null },
        { $set: { usedAt: new Date() } }
      );

      await PasswordResetToken.create({
        user: user._id,
        email: user.email,
        tokenHash,
        otpHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        requestedIp: req.ip || '',
      });

      const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
      const resetLink = `${clientUrl}/reset-password?token=${rawToken}&email=${encodeURIComponent(user.email)}`;

      sendEmail({
        to: user.email,
        subject: 'Illusory ERP — Password Reset Instructions',
        html: `<p>Your 6-digit OTP is <strong>${otp}</strong> (valid for 15 minutes).</p><p>Or click <a href="${resetLink}">Reset Password</a>.</p>`,
        type: 'password_reset',
        isEssential: true,
      }).catch((err) => logger.warn({ err: err.message }, 'Failed to send password_reset email'));

      await logAudit({
        req: { ...req, user },
        action: 'PASSWORD_RESET_REQUESTED',
        entity: 'User',
        entityId: user._id,
        changes: { email: user.email },
      });
    }

    await padAuthTiming(startedAt, 150);
    return sendSuccess(
      res,
      null,
      'If an account exists for this email, password reset instructions have been sent.'
    );
  } catch (error) {
    next(error);
  }
};

const resetPasswordSchema = z.object({
  email: z.string().email().optional(),
  otp: z.string().trim().optional(),
  token: z.string().trim().optional(),
  newPassword: changePasswordSchema.shape.newPassword,
});

export const resetPassword = async (req, res, next) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, parsed.error.issues[0]?.message || 'Invalid reset payload', 400);
    }
    const { email, otp, token, newPassword } = parsed.data;
    if (!otp && !token) {
      return sendError(res, 'OTP or reset token is required', 400);
    }

    let record = null;
    if (token) {
      record = await PasswordResetToken.findOne({
        tokenHash: hashToken(token),
        usedAt: null,
        expiresAt: { $gt: new Date() },
      });
    } else if (email && otp) {
      record = await PasswordResetToken.findOne({
        email: email.toLowerCase(),
        usedAt: null,
        expiresAt: { $gt: new Date() },
      }).sort({ createdAt: -1 });

      if (record) {
        if (record.otpAttempts >= (record.maxOtpAttempts || 5)) {
          return sendError(res, 'Maximum OTP attempts exceeded. Please request a new reset.', 429);
        }
        if (record.otpHash !== hashToken(otp)) {
          record.otpAttempts += 1;
          await record.save();
          return sendError(res, 'Invalid or expired OTP.', 400);
        }
      }
    }

    if (!record) {
      return sendError(res, 'Invalid or expired password reset token/OTP.', 400);
    }

    const user = await User.findById(record.user).select('+passwordHash +passwordHistory').populate('employee');
    if (!user || !user.isActive) {
      return sendError(res, 'Invalid or expired password reset token/OTP.', 400);
    }

    if (
      newPassword.toLowerCase() === user.email.toLowerCase() ||
      newPassword.toLowerCase() === user.email.split('@')[0].toLowerCase()
    ) {
      return sendError(res, 'New password cannot match your official email', 400);
    }

    if (Array.isArray(user.passwordHistory)) {
      for (const h of user.passwordHistory) {
        if (await bcrypt.compare(newPassword, h.passwordHash)) {
          return sendError(res, 'You cannot reuse any of your last 5 passwords.', 400);
        }
      }
    }

    if (user.passwordHash) {
      user.passwordHistory = [{ passwordHash: user.passwordHash, changedAt: new Date() }, ...(user.passwordHistory || [])].slice(0, 5);
    }
    user.passwordHash = await User.hashPassword(newPassword);
    user.mustChangePassword = false;
    user.passwordChangedAt = new Date();
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    record.usedAt = new Date();
    await record.save();

    await revokeAllUserSessions(user._id, 'password_reset');
    clearAuthCookies(res);

    sendEmail({
      to: user.email,
      subject: 'Illusory ERP — Your Password Was Reset',
      html: `<p>Your Illusory ERP password was reset on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST. All active sessions were signed out.</p>`,
      type: 'password_reset',
      isEssential: true,
    }).catch((err) => logger.warn({ err: err.message }, 'Failed to send password_reset confirmation email'));

    await logAudit({
      req: { ...req, user },
      action: 'PASSWORD_RESET_COMPLETED',
      entity: 'User',
      entityId: user._id,
      changes: { email: user.email },
    });

    return sendSuccess(res, null, 'Password reset successful. Please sign in with your new password.');
  } catch (error) {
    next(error);
  }
};

// ======================== AUTH SETTINGS & UNLOCK ========================

export const getAuthSettings = async (req, res, next) => {
  try {
    const settings = await ensureAuthSettings();
    return sendSuccess(res, settings, 'Auth settings loaded');
  } catch (error) {
    next(error);
  }
};

export const updateAuthSettings = async (req, res, next) => {
  try {
    const settings = await ensureAuthSettings();
    const allowed = [
      'keepMeSignedInDefault',
      'persistentSessionDays',
      'forgotPasswordMode',
      'passwordExpiryDays',
      'passwordExpiryWarningDays',
      'idleTimeoutMinutesByRole',
      'idleWarningMinutes',
    ];
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        settings[key] = req.body[key];
      }
    }
    await settings.save();
    await logAudit({ req, action: 'UPDATE', entity: 'AuthSettings', entityId: settings._id, changes: req.body });
    return sendSuccess(res, settings, 'Auth settings updated');
  } catch (error) {
    next(error);
  }
};

export const unlockUserAccount = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return sendError(res, 'User not found', 404);
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    await logAudit({
      req,
      action: 'USER_UNLOCKED',
      entity: 'User',
      entityId: user._id,
      changes: { unlockedBy: req.user?._id, email: user.email },
    });
    return sendSuccess(res, { id: user._id, email: user.email }, 'Account unlocked');
  } catch (error) {
    next(error);
  }
};

export const refreshToken = async (req, res, next) => {
  try {
    const rawRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!rawRefreshToken) {
      return sendError(res, 'No refresh token provided', 401, 'REFRESH_TOKEN_REQUIRED');
    }

    const { newSession, rawRefreshToken: nextRefreshToken, accessToken, expiresAt, user } =
      await rotateSession({ rawRefreshToken, req });

    setAuthCookies(res, {
      accessToken,
      refreshToken: nextRefreshToken,
      refreshExpiresAt: expiresAt,
    });

    return sendSuccess(
      res,
      {
        token: accessToken,
        user: {
          id: user._id,
          email: user.email,
          role: user.role,
          employee: user.employee,
          mustChangePassword: Boolean(user.mustChangePassword),
          privacyNoticeAcceptedAt: user.privacyNoticeAcceptedAt || null,
          lastLoginAt: user.lastLoginAt,
        },
      },
      'Token refreshed successfully'
    );
  } catch (error) {
    clearAuthCookies(res);
    next(error);
  }
};

export const logout = async (req, res, next) => {
  try {
    let sessionId = req.sessionId || null;

    if (!sessionId && req.cookies?.refreshToken) {
      const refreshHash = hashToken(req.cookies.refreshToken);
      const sess = await Session.findOne({ refreshTokenHash: refreshHash, revokedAt: null }).select('_id').lean();
      if (sess) sessionId = sess._id;
    }

    if (!sessionId) {
      const rawToken =
        req.cookies?.accessToken ||
        (req.headers?.authorization?.startsWith('Bearer ') ? req.headers.authorization.split(' ')[1] : null);
      if (rawToken) {
        try {
          const decoded = jwt.verify(rawToken, process.env.JWT_SECRET, { ignoreExpiration: true });
          if (decoded?.sid) sessionId = decoded.sid;
        } catch {
          // Invalid/malformed token still clears cookies cleanly
        }
      }
    }

    if (sessionId) {
      await revokeSession(sessionId, 'user_logout');
    }
    clearAuthCookies(res);
    return sendSuccess(res, null, 'Logged out successfully');
  } catch (error) {
    clearAuthCookies(res);
    next(error);
  }
};

export const logoutAll = async (req, res, next) => {
  try {
    if (req.user?._id) {
      await revokeAllUserSessions(req.user._id, 'user_logout_all');
    }
    clearAuthCookies(res);
    return sendSuccess(res, null, 'Logged out from all devices successfully');
  } catch (error) {
    next(error);
  }
};

// ======================== FORGOT / RESET PASSWORD ========================

const forgotPasswordEmailLimiter = new Map();

export const forgotPassword = async (req, res, next) => {
  const startedAt = Date.now();
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return sendError(res, 'Please enter a valid official email address', 400);
    }

    // Per-email rate limit: max 5 requests per 15 minutes
    const now = Date.now();
    const entry = forgotPasswordEmailLimiter.get(email) || { count: 0, resetAt: now + 15 * 60 * 1000 };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + 15 * 60 * 1000;
    }
    entry.count += 1;
    forgotPasswordEmailLimiter.set(email, entry);
    if (entry.count > 5) {
      await padAuthTiming(startedAt, 150);
      return sendError(res, 'Too many reset requests for this email. Please wait 15 minutes.', 429);
    }

    const user = await User.findOne({ email, isActive: true }).populate('employee');
    if (user) {
      const otp = String(crypto.randomInt(100000, 999999));
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);
      const otpHash = hashToken(otp);

      // Invalidate any previous unused tokens for this user
      await PasswordResetToken.updateMany(
        { user: user._id, usedAt: null },
        { $set: { usedAt: new Date() } }
      );

      await PasswordResetToken.create({
        user: user._id,
        email: user.email,
        tokenHash,
        otpHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        requestedIp: req.ip || '',
      });

      const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
      const resetLink = `${clientUrl}/reset-password?token=${rawToken}&email=${encodeURIComponent(user.email)}`;

      sendEmail({
        to: user.email,
        subject: 'Illusory ERP — Password Reset Instructions',
        html: `<p>Your 6-digit OTP is <strong>${otp}</strong> (valid for 15 minutes).</p><p>Or click <a href="${resetLink}">Reset Password</a>.</p>`,
        type: 'password_reset',
        isEssential: true,
      }).catch((err) => logger.warn({ err: err.message }, 'Failed to send password_reset email'));

      await logAudit({
        req: { ...req, user },
        action: 'PASSWORD_RESET_REQUESTED',
        entity: 'User',
        entityId: user._id,
        changes: { email: user.email },
      });
    }

    await padAuthTiming(startedAt, 150);
    return sendSuccess(
      res,
      null,
      'If an account exists for this email, password reset instructions have been sent.'
    );
  } catch (error) {
    next(error);
  }
};

const resetPasswordSchema = z.object({
  email: z.string().email().optional(),
  otp: z.string().trim().optional(),
  token: z.string().trim().optional(),
  newPassword: changePasswordSchema.shape.newPassword,
});

export const resetPassword = async (req, res, next) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, parsed.error.issues[0]?.message || 'Invalid reset payload', 400);
    }
    const { email, otp, token, newPassword } = parsed.data;
    if (!otp && !token) {
      return sendError(res, 'OTP or reset token is required', 400);
    }

    let record = null;
    if (token) {
      record = await PasswordResetToken.findOne({
        tokenHash: hashToken(token),
        usedAt: null,
        expiresAt: { $gt: new Date() },
      });
    } else if (email && otp) {
      record = await PasswordResetToken.findOne({
        email: email.toLowerCase(),
        usedAt: null,
        expiresAt: { $gt: new Date() },
      }).sort({ createdAt: -1 });

      if (record) {
        if (record.otpAttempts >= (record.maxOtpAttempts || 5)) {
          return sendError(res, 'Maximum OTP attempts exceeded. Please request a new reset.', 429);
        }
        if (record.otpHash !== hashToken(otp)) {
          record.otpAttempts += 1;
          await record.save();
          return sendError(res, 'Invalid or expired OTP.', 400);
        }
      }
    }

    if (!record) {
      return sendError(res, 'Invalid or expired password reset token/OTP.', 400);
    }

    const user = await User.findById(record.user).select('+passwordHash +passwordHistory').populate('employee');
    if (!user || !user.isActive) {
      return sendError(res, 'Invalid or expired password reset token/OTP.', 400);
    }

    if (
      newPassword.toLowerCase() === user.email.toLowerCase() ||
      newPassword.toLowerCase() === user.email.split('@')[0].toLowerCase()
    ) {
      return sendError(res, 'New password cannot match your official email', 400);
    }

    if (Array.isArray(user.passwordHistory)) {
      for (const h of user.passwordHistory) {
        if (await bcrypt.compare(newPassword, h.passwordHash)) {
          return sendError(res, 'You cannot reuse any of your last 5 passwords.', 400);
        }
      }
    }

    if (user.passwordHash) {
      user.passwordHistory = [{ passwordHash: user.passwordHash, changedAt: new Date() }, ...(user.passwordHistory || [])].slice(0, 5);
    }
    user.passwordHash = await User.hashPassword(newPassword);
    user.mustChangePassword = false;
    user.passwordChangedAt = new Date();
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    record.usedAt = new Date();
    await record.save();

    await revokeAllUserSessions(user._id, 'password_reset');
    clearAuthCookies(res);

    sendEmail({
      to: user.email,
      subject: 'Illusory ERP — Your Password Was Reset',
      html: `<p>Your Illusory ERP password was reset on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST. All active sessions were signed out.</p>`,
      type: 'password_reset',
      isEssential: true,
    }).catch((err) => logger.warn({ err: err.message }, 'Failed to send password_reset confirmation email'));

    await logAudit({
      req: { ...req, user },
      action: 'PASSWORD_RESET_COMPLETED',
      entity: 'User',
      entityId: user._id,
      changes: { email: user.email },
    });

    return sendSuccess(res, null, 'Password reset successful. Please sign in with your new password.');
  } catch (error) {
    next(error);
  }
};

// ======================== AUTH SETTINGS & UNLOCK ========================

export const getAuthSettings = async (req, res, next) => {
  try {
    const settings = await ensureAuthSettings();
    return sendSuccess(res, settings, 'Auth settings loaded');
  } catch (error) {
    next(error);
  }
};

export const updateAuthSettings = async (req, res, next) => {
  try {
    const settings = await ensureAuthSettings();
    const allowed = [
      'keepMeSignedInDefault',
      'persistentSessionDays',
      'forgotPasswordMode',
      'passwordExpiryDays',
      'passwordExpiryWarningDays',
      'idleTimeoutMinutesByRole',
      'idleWarningMinutes',
    ];
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        settings[key] = req.body[key];
      }
    }
    await settings.save();
    await logAudit({ req, action: 'UPDATE', entity: 'AuthSettings', entityId: settings._id, changes: req.body });
    return sendSuccess(res, settings, 'Auth settings updated');
  } catch (error) {
    next(error);
  }
};

export const unlockUserAccount = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return sendError(res, 'User not found', 404);
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    await logAudit({
      req,
      action: 'USER_UNLOCKED',
      entity: 'User',
      entityId: user._id,
      changes: { unlockedBy: req.user?._id, email: user.email },
    });
    return sendSuccess(res, { id: user._id, email: user.email }, 'Account unlocked');
  } catch (error) {
    next(error);
  }
};

export const listSessions = async (req, res, next) => {
  try {
    const sessions = await listUserSessions(req.user._id, req.sessionId);
    return sendSuccess(res, sessions, 'Active sessions retrieved');
  } catch (error) {
    next(error);
  }
};

// ======================== FORGOT / RESET PASSWORD ========================

const forgotPasswordEmailLimiter = new Map();

export const forgotPassword = async (req, res, next) => {
  const startedAt = Date.now();
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return sendError(res, 'Please enter a valid official email address', 400);
    }

    // Per-email rate limit: max 5 requests per 15 minutes
    const now = Date.now();
    const entry = forgotPasswordEmailLimiter.get(email) || { count: 0, resetAt: now + 15 * 60 * 1000 };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + 15 * 60 * 1000;
    }
    entry.count += 1;
    forgotPasswordEmailLimiter.set(email, entry);
    if (entry.count > 5) {
      await padAuthTiming(startedAt, 150);
      return sendError(res, 'Too many reset requests for this email. Please wait 15 minutes.', 429);
    }

    const user = await User.findOne({ email, isActive: true }).populate('employee');
    if (user) {
      const otp = String(crypto.randomInt(100000, 999999));
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);
      const otpHash = hashToken(otp);

      // Invalidate any previous unused tokens for this user
      await PasswordResetToken.updateMany(
        { user: user._id, usedAt: null },
        { $set: { usedAt: new Date() } }
      );

      await PasswordResetToken.create({
        user: user._id,
        email: user.email,
        tokenHash,
        otpHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        requestedIp: req.ip || '',
      });

      const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
      const resetLink = `${clientUrl}/reset-password?token=${rawToken}&email=${encodeURIComponent(user.email)}`;

      sendEmail({
        to: user.email,
        subject: 'Illusory ERP — Password Reset Instructions',
        html: `<p>Your 6-digit OTP is <strong>${otp}</strong> (valid for 15 minutes).</p><p>Or click <a href="${resetLink}">Reset Password</a>.</p>`,
        type: 'password_reset',
        isEssential: true,
      }).catch((err) => logger.warn({ err: err.message }, 'Failed to send password_reset email'));

      await logAudit({
        req: { ...req, user },
        action: 'PASSWORD_RESET_REQUESTED',
        entity: 'User',
        entityId: user._id,
        changes: { email: user.email },
      });
    }

    await padAuthTiming(startedAt, 150);
    return sendSuccess(
      res,
      null,
      'If an account exists for this email, password reset instructions have been sent.'
    );
  } catch (error) {
    next(error);
  }
};

const resetPasswordSchema = z.object({
  email: z.string().email().optional(),
  otp: z.string().trim().optional(),
  token: z.string().trim().optional(),
  newPassword: changePasswordSchema.shape.newPassword,
});

export const resetPassword = async (req, res, next) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, parsed.error.issues[0]?.message || 'Invalid reset payload', 400);
    }
    const { email, otp, token, newPassword } = parsed.data;
    if (!otp && !token) {
      return sendError(res, 'OTP or reset token is required', 400);
    }

    let record = null;
    if (token) {
      record = await PasswordResetToken.findOne({
        tokenHash: hashToken(token),
        usedAt: null,
        expiresAt: { $gt: new Date() },
      });
    } else if (email && otp) {
      record = await PasswordResetToken.findOne({
        email: email.toLowerCase(),
        usedAt: null,
        expiresAt: { $gt: new Date() },
      }).sort({ createdAt: -1 });

      if (record) {
        if (record.otpAttempts >= (record.maxOtpAttempts || 5)) {
          return sendError(res, 'Maximum OTP attempts exceeded. Please request a new reset.', 429);
        }
        if (record.otpHash !== hashToken(otp)) {
          record.otpAttempts += 1;
          await record.save();
          return sendError(res, 'Invalid or expired OTP.', 400);
        }
      }
    }

    if (!record) {
      return sendError(res, 'Invalid or expired password reset token/OTP.', 400);
    }

    const user = await User.findById(record.user).select('+passwordHash +passwordHistory').populate('employee');
    if (!user || !user.isActive) {
      return sendError(res, 'Invalid or expired password reset token/OTP.', 400);
    }

    if (
      newPassword.toLowerCase() === user.email.toLowerCase() ||
      newPassword.toLowerCase() === user.email.split('@')[0].toLowerCase()
    ) {
      return sendError(res, 'New password cannot match your official email', 400);
    }

    if (Array.isArray(user.passwordHistory)) {
      for (const h of user.passwordHistory) {
        if (await bcrypt.compare(newPassword, h.passwordHash)) {
          return sendError(res, 'You cannot reuse any of your last 5 passwords.', 400);
        }
      }
    }

    if (user.passwordHash) {
      user.passwordHistory = [{ passwordHash: user.passwordHash, changedAt: new Date() }, ...(user.passwordHistory || [])].slice(0, 5);
    }
    user.passwordHash = await User.hashPassword(newPassword);
    user.mustChangePassword = false;
    user.passwordChangedAt = new Date();
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    record.usedAt = new Date();
    await record.save();

    await revokeAllUserSessions(user._id, 'password_reset');
    clearAuthCookies(res);

    sendEmail({
      to: user.email,
      subject: 'Illusory ERP — Your Password Was Reset',
      html: `<p>Your Illusory ERP password was reset on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST. All active sessions were signed out.</p>`,
      type: 'password_reset',
      isEssential: true,
    }).catch((err) => logger.warn({ err: err.message }, 'Failed to send password_reset confirmation email'));

    await logAudit({
      req: { ...req, user },
      action: 'PASSWORD_RESET_COMPLETED',
      entity: 'User',
      entityId: user._id,
      changes: { email: user.email },
    });

    return sendSuccess(res, null, 'Password reset successful. Please sign in with your new password.');
  } catch (error) {
    next(error);
  }
};

// ======================== AUTH SETTINGS & UNLOCK ========================

export const getAuthSettings = async (req, res, next) => {
  try {
    const settings = await ensureAuthSettings();
    return sendSuccess(res, settings, 'Auth settings loaded');
  } catch (error) {
    next(error);
  }
};

export const updateAuthSettings = async (req, res, next) => {
  try {
    const settings = await ensureAuthSettings();
    const allowed = [
      'keepMeSignedInDefault',
      'persistentSessionDays',
      'forgotPasswordMode',
      'passwordExpiryDays',
      'passwordExpiryWarningDays',
      'idleTimeoutMinutesByRole',
      'idleWarningMinutes',
    ];
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        settings[key] = req.body[key];
      }
    }
    await settings.save();
    await logAudit({ req, action: 'UPDATE', entity: 'AuthSettings', entityId: settings._id, changes: req.body });
    return sendSuccess(res, settings, 'Auth settings updated');
  } catch (error) {
    next(error);
  }
};

export const unlockUserAccount = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return sendError(res, 'User not found', 404);
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    await logAudit({
      req,
      action: 'USER_UNLOCKED',
      entity: 'User',
      entityId: user._id,
      changes: { unlockedBy: req.user?._id, email: user.email },
    });
    return sendSuccess(res, { id: user._id, email: user.email }, 'Account unlocked');
  } catch (error) {
    next(error);
  }
};

export const revokeSessionById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const session = await Session.findById(id);
    if (!session) {
      return sendError(res, 'Session not found', 404);
    }

    // Permission check: own session vs other user's session
    const isOwn = session.user.toString() === req.user._id.toString();
    const canRevokeOthers =
      req.permissions?.includes('session.revokeOthers') ||
      req.permissions?.includes('*') ||
      req.userRole === 'super_admin' ||
      req.userRole === 'hr';

    if (!isOwn && !canRevokeOthers) {
      return sendError(res, 'You do not have permission to revoke this session', 403);
    }

    await revokeSession(id, isOwn ? 'user_revoked' : `revoked_by_${req.user._id}`);

    await logAudit({
      req,
      action: 'SESSION_REVOKED',
      entity: 'Session',
      entityId: id,
      changes: { targetUser: session.user, isOwn },
    });

    return sendSuccess(res, null, 'Session revoked successfully');
  } catch (error) {
    next(error);
  }
};

// ======================== FORGOT / RESET PASSWORD ========================

const forgotPasswordEmailLimiter = new Map();

export const forgotPassword = async (req, res, next) => {
  const startedAt = Date.now();
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return sendError(res, 'Please enter a valid official email address', 400);
    }

    // Per-email rate limit: max 5 requests per 15 minutes
    const now = Date.now();
    const entry = forgotPasswordEmailLimiter.get(email) || { count: 0, resetAt: now + 15 * 60 * 1000 };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + 15 * 60 * 1000;
    }
    entry.count += 1;
    forgotPasswordEmailLimiter.set(email, entry);
    if (entry.count > 5) {
      await padAuthTiming(startedAt, 150);
      return sendError(res, 'Too many reset requests for this email. Please wait 15 minutes.', 429);
    }

    const user = await User.findOne({ email, isActive: true }).populate('employee');
    if (user) {
      const otp = String(crypto.randomInt(100000, 999999));
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);
      const otpHash = hashToken(otp);

      // Invalidate any previous unused tokens for this user
      await PasswordResetToken.updateMany(
        { user: user._id, usedAt: null },
        { $set: { usedAt: new Date() } }
      );

      await PasswordResetToken.create({
        user: user._id,
        email: user.email,
        tokenHash,
        otpHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        requestedIp: req.ip || '',
      });

      const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
      const resetLink = `${clientUrl}/reset-password?token=${rawToken}&email=${encodeURIComponent(user.email)}`;

      sendEmail({
        to: user.email,
        subject: 'Illusory ERP — Password Reset Instructions',
        html: `<p>Your 6-digit OTP is <strong>${otp}</strong> (valid for 15 minutes).</p><p>Or click <a href="${resetLink}">Reset Password</a>.</p>`,
        type: 'password_reset',
        isEssential: true,
      }).catch((err) => logger.warn({ err: err.message }, 'Failed to send password_reset email'));

      await logAudit({
        req: { ...req, user },
        action: 'PASSWORD_RESET_REQUESTED',
        entity: 'User',
        entityId: user._id,
        changes: { email: user.email },
      });
    }

    await padAuthTiming(startedAt, 150);
    return sendSuccess(
      res,
      null,
      'If an account exists for this email, password reset instructions have been sent.'
    );
  } catch (error) {
    next(error);
  }
};

const resetPasswordSchema = z.object({
  email: z.string().email().optional(),
  otp: z.string().trim().optional(),
  token: z.string().trim().optional(),
  newPassword: changePasswordSchema.shape.newPassword,
});

export const resetPassword = async (req, res, next) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, parsed.error.issues[0]?.message || 'Invalid reset payload', 400);
    }
    const { email, otp, token, newPassword } = parsed.data;
    if (!otp && !token) {
      return sendError(res, 'OTP or reset token is required', 400);
    }

    let record = null;
    if (token) {
      record = await PasswordResetToken.findOne({
        tokenHash: hashToken(token),
        usedAt: null,
        expiresAt: { $gt: new Date() },
      });
    } else if (email && otp) {
      record = await PasswordResetToken.findOne({
        email: email.toLowerCase(),
        usedAt: null,
        expiresAt: { $gt: new Date() },
      }).sort({ createdAt: -1 });

      if (record) {
        if (record.otpAttempts >= (record.maxOtpAttempts || 5)) {
          return sendError(res, 'Maximum OTP attempts exceeded. Please request a new reset.', 429);
        }
        if (record.otpHash !== hashToken(otp)) {
          record.otpAttempts += 1;
          await record.save();
          return sendError(res, 'Invalid or expired OTP.', 400);
        }
      }
    }

    if (!record) {
      return sendError(res, 'Invalid or expired password reset token/OTP.', 400);
    }

    const user = await User.findById(record.user).select('+passwordHash +passwordHistory').populate('employee');
    if (!user || !user.isActive) {
      return sendError(res, 'Invalid or expired password reset token/OTP.', 400);
    }

    if (
      newPassword.toLowerCase() === user.email.toLowerCase() ||
      newPassword.toLowerCase() === user.email.split('@')[0].toLowerCase()
    ) {
      return sendError(res, 'New password cannot match your official email', 400);
    }

    if (Array.isArray(user.passwordHistory)) {
      for (const h of user.passwordHistory) {
        if (await bcrypt.compare(newPassword, h.passwordHash)) {
          return sendError(res, 'You cannot reuse any of your last 5 passwords.', 400);
        }
      }
    }

    if (user.passwordHash) {
      user.passwordHistory = [{ passwordHash: user.passwordHash, changedAt: new Date() }, ...(user.passwordHistory || [])].slice(0, 5);
    }
    user.passwordHash = await User.hashPassword(newPassword);
    user.mustChangePassword = false;
    user.passwordChangedAt = new Date();
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    record.usedAt = new Date();
    await record.save();

    await revokeAllUserSessions(user._id, 'password_reset');
    clearAuthCookies(res);

    sendEmail({
      to: user.email,
      subject: 'Illusory ERP — Your Password Was Reset',
      html: `<p>Your Illusory ERP password was reset on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST. All active sessions were signed out.</p>`,
      type: 'password_reset',
      isEssential: true,
    }).catch((err) => logger.warn({ err: err.message }, 'Failed to send password_reset confirmation email'));

    await logAudit({
      req: { ...req, user },
      action: 'PASSWORD_RESET_COMPLETED',
      entity: 'User',
      entityId: user._id,
      changes: { email: user.email },
    });

    return sendSuccess(res, null, 'Password reset successful. Please sign in with your new password.');
  } catch (error) {
    next(error);
  }
};

// ======================== AUTH SETTINGS & UNLOCK ========================

export const getAuthSettings = async (req, res, next) => {
  try {
    const settings = await ensureAuthSettings();
    return sendSuccess(res, settings, 'Auth settings loaded');
  } catch (error) {
    next(error);
  }
};

export const updateAuthSettings = async (req, res, next) => {
  try {
    const settings = await ensureAuthSettings();
    const allowed = [
      'keepMeSignedInDefault',
      'persistentSessionDays',
      'forgotPasswordMode',
      'passwordExpiryDays',
      'passwordExpiryWarningDays',
      'idleTimeoutMinutesByRole',
      'idleWarningMinutes',
    ];
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        settings[key] = req.body[key];
      }
    }
    await settings.save();
    await logAudit({ req, action: 'UPDATE', entity: 'AuthSettings', entityId: settings._id, changes: req.body });
    return sendSuccess(res, settings, 'Auth settings updated');
  } catch (error) {
    next(error);
  }
};

export const unlockUserAccount = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return sendError(res, 'User not found', 404);
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    await logAudit({
      req,
      action: 'USER_UNLOCKED',
      entity: 'User',
      entityId: user._id,
      changes: { unlockedBy: req.user?._id, email: user.email },
    });
    return sendSuccess(res, { id: user._id, email: user.email }, 'Account unlocked');
  } catch (error) {
    next(error);
  }
};

export const reAuthenticate = async (req, res, next) => {
  try {
    const { password } = req.body;
    if (!password) {
      return sendError(res, 'Password is required to re-authenticate', 400);
    }

    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) {
      return sendError(res, 'User not found', 404);
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return sendError(res, 'Invalid password. Please enter your correct current password.', 401);
    }

    // Generate 10-minute re-authentication token
    const reauthToken = signReauthToken({ id: user._id, email: user.email });
    setReauthCookie(res, reauthToken);

    // Also update session reauthExpiresAt if active session
    if (req.sessionId) {
      await Session.findByIdAndUpdate(req.sessionId, {
        reauthExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      });
    }

    return sendSuccess(
      res,
      {
        reauthToken,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
      'Password confirmed. Sensitive actions unlocked for 10 minutes.'
    );
  } catch (error) {
    next(error);
  }
};

// ======================== FORGOT / RESET PASSWORD ========================

const forgotPasswordEmailLimiter = new Map();

export const forgotPassword = async (req, res, next) => {
  const startedAt = Date.now();
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return sendError(res, 'Please enter a valid official email address', 400);
    }

    // Per-email rate limit: max 5 requests per 15 minutes
    const now = Date.now();
    const entry = forgotPasswordEmailLimiter.get(email) || { count: 0, resetAt: now + 15 * 60 * 1000 };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + 15 * 60 * 1000;
    }
    entry.count += 1;
    forgotPasswordEmailLimiter.set(email, entry);
    if (entry.count > 5) {
      await padAuthTiming(startedAt, 150);
      return sendError(res, 'Too many reset requests for this email. Please wait 15 minutes.', 429);
    }

    const user = await User.findOne({ email, isActive: true }).populate('employee');
    if (user) {
      const otp = String(crypto.randomInt(100000, 999999));
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);
      const otpHash = hashToken(otp);

      // Invalidate any previous unused tokens for this user
      await PasswordResetToken.updateMany(
        { user: user._id, usedAt: null },
        { $set: { usedAt: new Date() } }
      );

      await PasswordResetToken.create({
        user: user._id,
        email: user.email,
        tokenHash,
        otpHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        requestedIp: req.ip || '',
      });

      const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
      const resetLink = `${clientUrl}/reset-password?token=${rawToken}&email=${encodeURIComponent(user.email)}`;

      sendEmail({
        to: user.email,
        subject: 'Illusory ERP — Password Reset Instructions',
        html: `<p>Your 6-digit OTP is <strong>${otp}</strong> (valid for 15 minutes).</p><p>Or click <a href="${resetLink}">Reset Password</a>.</p>`,
        type: 'password_reset',
        isEssential: true,
      }).catch((err) => logger.warn({ err: err.message }, 'Failed to send password_reset email'));

      await logAudit({
        req: { ...req, user },
        action: 'PASSWORD_RESET_REQUESTED',
        entity: 'User',
        entityId: user._id,
        changes: { email: user.email },
      });
    }

    await padAuthTiming(startedAt, 150);
    return sendSuccess(
      res,
      null,
      'If an account exists for this email, password reset instructions have been sent.'
    );
  } catch (error) {
    next(error);
  }
};

const resetPasswordSchema = z.object({
  email: z.string().email().optional(),
  otp: z.string().trim().optional(),
  token: z.string().trim().optional(),
  newPassword: changePasswordSchema.shape.newPassword,
});

export const resetPassword = async (req, res, next) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, parsed.error.issues[0]?.message || 'Invalid reset payload', 400);
    }
    const { email, otp, token, newPassword } = parsed.data;
    if (!otp && !token) {
      return sendError(res, 'OTP or reset token is required', 400);
    }

    let record = null;
    if (token) {
      record = await PasswordResetToken.findOne({
        tokenHash: hashToken(token),
        usedAt: null,
        expiresAt: { $gt: new Date() },
      });
    } else if (email && otp) {
      record = await PasswordResetToken.findOne({
        email: email.toLowerCase(),
        usedAt: null,
        expiresAt: { $gt: new Date() },
      }).sort({ createdAt: -1 });

      if (record) {
        if (record.otpAttempts >= (record.maxOtpAttempts || 5)) {
          return sendError(res, 'Maximum OTP attempts exceeded. Please request a new reset.', 429);
        }
        if (record.otpHash !== hashToken(otp)) {
          record.otpAttempts += 1;
          await record.save();
          return sendError(res, 'Invalid or expired OTP.', 400);
        }
      }
    }

    if (!record) {
      return sendError(res, 'Invalid or expired password reset token/OTP.', 400);
    }

    const user = await User.findById(record.user).select('+passwordHash +passwordHistory').populate('employee');
    if (!user || !user.isActive) {
      return sendError(res, 'Invalid or expired password reset token/OTP.', 400);
    }

    if (
      newPassword.toLowerCase() === user.email.toLowerCase() ||
      newPassword.toLowerCase() === user.email.split('@')[0].toLowerCase()
    ) {
      return sendError(res, 'New password cannot match your official email', 400);
    }

    if (Array.isArray(user.passwordHistory)) {
      for (const h of user.passwordHistory) {
        if (await bcrypt.compare(newPassword, h.passwordHash)) {
          return sendError(res, 'You cannot reuse any of your last 5 passwords.', 400);
        }
      }
    }

    if (user.passwordHash) {
      user.passwordHistory = [{ passwordHash: user.passwordHash, changedAt: new Date() }, ...(user.passwordHistory || [])].slice(0, 5);
    }
    user.passwordHash = await User.hashPassword(newPassword);
    user.mustChangePassword = false;
    user.passwordChangedAt = new Date();
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    record.usedAt = new Date();
    await record.save();

    await revokeAllUserSessions(user._id, 'password_reset');
    clearAuthCookies(res);

    sendEmail({
      to: user.email,
      subject: 'Illusory ERP — Your Password Was Reset',
      html: `<p>Your Illusory ERP password was reset on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST. All active sessions were signed out.</p>`,
      type: 'password_reset',
      isEssential: true,
    }).catch((err) => logger.warn({ err: err.message }, 'Failed to send password_reset confirmation email'));

    await logAudit({
      req: { ...req, user },
      action: 'PASSWORD_RESET_COMPLETED',
      entity: 'User',
      entityId: user._id,
      changes: { email: user.email },
    });

    return sendSuccess(res, null, 'Password reset successful. Please sign in with your new password.');
  } catch (error) {
    next(error);
  }
};

// ======================== AUTH SETTINGS & UNLOCK ========================

export const getAuthSettings = async (req, res, next) => {
  try {
    const settings = await ensureAuthSettings();
    return sendSuccess(res, settings, 'Auth settings loaded');
  } catch (error) {
    next(error);
  }
};

export const updateAuthSettings = async (req, res, next) => {
  try {
    const settings = await ensureAuthSettings();
    const allowed = [
      'keepMeSignedInDefault',
      'persistentSessionDays',
      'forgotPasswordMode',
      'passwordExpiryDays',
      'passwordExpiryWarningDays',
      'idleTimeoutMinutesByRole',
      'idleWarningMinutes',
    ];
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        settings[key] = req.body[key];
      }
    }
    await settings.save();
    await logAudit({ req, action: 'UPDATE', entity: 'AuthSettings', entityId: settings._id, changes: req.body });
    return sendSuccess(res, settings, 'Auth settings updated');
  } catch (error) {
    next(error);
  }
};

export const unlockUserAccount = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return sendError(res, 'User not found', 404);
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    await logAudit({
      req,
      action: 'USER_UNLOCKED',
      entity: 'User',
      entityId: user._id,
      changes: { unlockedBy: req.user?._id, email: user.email },
    });
    return sendSuccess(res, { id: user._id, email: user.email }, 'Account unlocked');
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id)
      .populate('role')
      .populate({
        path: 'employee',
        populate: { path: 'employment.department', select: 'name code' },
      });

    if (!user) {
      return sendError(res, 'User not found', 404);
    }

    const settings = await ensureAuthSettings();
    const expiryMeta = computePasswordExpiryMeta(user, settings);
    const roleKey = user.role?.key || 'employee';

    return sendSuccess(res, {
      id: user._id,
      email: user.email,
      role: user.role,
      employee: user.employee,
      mustChangePassword: Boolean(user.mustChangePassword) || expiryMeta.passwordExpired,
      passwordExpired: expiryMeta.passwordExpired,
      passwordExpiryWarningDaysLeft: expiryMeta.passwordExpiryWarningDaysLeft,
      idleTimeoutMinutes: settings.idleTimeoutMinutesByRole?.[roleKey] ?? 0,
      idleWarningMinutes: settings.idleWarningMinutes || 2,
      lastLoginAt: user.lastLoginAt,
      privacyNoticeAcceptedAt: user.privacyNoticeAcceptedAt || null,
      isViewAs: Boolean(req.isViewAs),
      viewAsSessionId: req.viewAsSessionId || null,
      realUser: req.isViewAs && req.realUser ? {
        id: req.realUser._id,
        email: req.realUser.email,
        roleKey: req.realUserRole,
      } : null,
    });
  } catch (error) {
    next(error);
  }
};

// ======================== FORGOT / RESET PASSWORD ========================

const forgotPasswordEmailLimiter = new Map();

export const forgotPassword = async (req, res, next) => {
  const startedAt = Date.now();
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return sendError(res, 'Please enter a valid official email address', 400);
    }

    // Per-email rate limit: max 5 requests per 15 minutes
    const now = Date.now();
    const entry = forgotPasswordEmailLimiter.get(email) || { count: 0, resetAt: now + 15 * 60 * 1000 };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + 15 * 60 * 1000;
    }
    entry.count += 1;
    forgotPasswordEmailLimiter.set(email, entry);
    if (entry.count > 5) {
      await padAuthTiming(startedAt, 150);
      return sendError(res, 'Too many reset requests for this email. Please wait 15 minutes.', 429);
    }

    const user = await User.findOne({ email, isActive: true }).populate('employee');
    if (user) {
      const otp = String(crypto.randomInt(100000, 999999));
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);
      const otpHash = hashToken(otp);

      // Invalidate any previous unused tokens for this user
      await PasswordResetToken.updateMany(
        { user: user._id, usedAt: null },
        { $set: { usedAt: new Date() } }
      );

      await PasswordResetToken.create({
        user: user._id,
        email: user.email,
        tokenHash,
        otpHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        requestedIp: req.ip || '',
      });

      const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
      const resetLink = `${clientUrl}/reset-password?token=${rawToken}&email=${encodeURIComponent(user.email)}`;

      sendEmail({
        to: user.email,
        subject: 'Illusory ERP — Password Reset Instructions',
        html: `<p>Your 6-digit OTP is <strong>${otp}</strong> (valid for 15 minutes).</p><p>Or click <a href="${resetLink}">Reset Password</a>.</p>`,
        type: 'password_reset',
        isEssential: true,
      }).catch((err) => logger.warn({ err: err.message }, 'Failed to send password_reset email'));

      await logAudit({
        req: { ...req, user },
        action: 'PASSWORD_RESET_REQUESTED',
        entity: 'User',
        entityId: user._id,
        changes: { email: user.email },
      });
    }

    await padAuthTiming(startedAt, 150);
    return sendSuccess(
      res,
      null,
      'If an account exists for this email, password reset instructions have been sent.'
    );
  } catch (error) {
    next(error);
  }
};

const resetPasswordSchema = z.object({
  email: z.string().email().optional(),
  otp: z.string().trim().optional(),
  token: z.string().trim().optional(),
  newPassword: changePasswordSchema.shape.newPassword,
});

export const resetPassword = async (req, res, next) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, parsed.error.issues[0]?.message || 'Invalid reset payload', 400);
    }
    const { email, otp, token, newPassword } = parsed.data;
    if (!otp && !token) {
      return sendError(res, 'OTP or reset token is required', 400);
    }

    let record = null;
    if (token) {
      record = await PasswordResetToken.findOne({
        tokenHash: hashToken(token),
        usedAt: null,
        expiresAt: { $gt: new Date() },
      });
    } else if (email && otp) {
      record = await PasswordResetToken.findOne({
        email: email.toLowerCase(),
        usedAt: null,
        expiresAt: { $gt: new Date() },
      }).sort({ createdAt: -1 });

      if (record) {
        if (record.otpAttempts >= (record.maxOtpAttempts || 5)) {
          return sendError(res, 'Maximum OTP attempts exceeded. Please request a new reset.', 429);
        }
        if (record.otpHash !== hashToken(otp)) {
          record.otpAttempts += 1;
          await record.save();
          return sendError(res, 'Invalid or expired OTP.', 400);
        }
      }
    }

    if (!record) {
      return sendError(res, 'Invalid or expired password reset token/OTP.', 400);
    }

    const user = await User.findById(record.user).select('+passwordHash +passwordHistory').populate('employee');
    if (!user || !user.isActive) {
      return sendError(res, 'Invalid or expired password reset token/OTP.', 400);
    }

    if (
      newPassword.toLowerCase() === user.email.toLowerCase() ||
      newPassword.toLowerCase() === user.email.split('@')[0].toLowerCase()
    ) {
      return sendError(res, 'New password cannot match your official email', 400);
    }

    if (Array.isArray(user.passwordHistory)) {
      for (const h of user.passwordHistory) {
        if (await bcrypt.compare(newPassword, h.passwordHash)) {
          return sendError(res, 'You cannot reuse any of your last 5 passwords.', 400);
        }
      }
    }

    if (user.passwordHash) {
      user.passwordHistory = [{ passwordHash: user.passwordHash, changedAt: new Date() }, ...(user.passwordHistory || [])].slice(0, 5);
    }
    user.passwordHash = await User.hashPassword(newPassword);
    user.mustChangePassword = false;
    user.passwordChangedAt = new Date();
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    record.usedAt = new Date();
    await record.save();

    await revokeAllUserSessions(user._id, 'password_reset');
    clearAuthCookies(res);

    sendEmail({
      to: user.email,
      subject: 'Illusory ERP — Your Password Was Reset',
      html: `<p>Your Illusory ERP password was reset on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST. All active sessions were signed out.</p>`,
      type: 'password_reset',
      isEssential: true,
    }).catch((err) => logger.warn({ err: err.message }, 'Failed to send password_reset confirmation email'));

    await logAudit({
      req: { ...req, user },
      action: 'PASSWORD_RESET_COMPLETED',
      entity: 'User',
      entityId: user._id,
      changes: { email: user.email },
    });

    return sendSuccess(res, null, 'Password reset successful. Please sign in with your new password.');
  } catch (error) {
    next(error);
  }
};

// ======================== AUTH SETTINGS & UNLOCK ========================

export const getAuthSettings = async (req, res, next) => {
  try {
    const settings = await ensureAuthSettings();
    return sendSuccess(res, settings, 'Auth settings loaded');
  } catch (error) {
    next(error);
  }
};

export const updateAuthSettings = async (req, res, next) => {
  try {
    const settings = await ensureAuthSettings();
    const allowed = [
      'keepMeSignedInDefault',
      'persistentSessionDays',
      'forgotPasswordMode',
      'passwordExpiryDays',
      'passwordExpiryWarningDays',
      'idleTimeoutMinutesByRole',
      'idleWarningMinutes',
    ];
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        settings[key] = req.body[key];
      }
    }
    await settings.save();
    await logAudit({ req, action: 'UPDATE', entity: 'AuthSettings', entityId: settings._id, changes: req.body });
    return sendSuccess(res, settings, 'Auth settings updated');
  } catch (error) {
    next(error);
  }
};

export const unlockUserAccount = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return sendError(res, 'User not found', 404);
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    await logAudit({
      req,
      action: 'USER_UNLOCKED',
      entity: 'User',
      entityId: user._id,
      changes: { unlockedBy: req.user?._id, email: user.email },
    });
    return sendSuccess(res, { id: user._id, email: user.email }, 'Account unlocked');
  } catch (error) {
    next(error);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);

    const user = await User.findById(req.user._id)
      .select('+passwordHash +passwordHistory')
      .populate('employee', 'personal.firstName personal.lastName');

    if (!user) {
      return sendError(res, 'User not found', 404);
    }

    // Verify current temporary/active password
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return sendError(res, 'Current password does not match. Please verify your temporary password.', 400);
    }

    // Rule: Cannot equal temporary password
    if (currentPassword === newPassword) {
      return sendError(res, 'New password cannot be the same as your current temporary password.', 400);
    }

    // Rule: Cannot equal email
    const emailPrefix = user.email.split('@')[0].toLowerCase();
    if (newPassword.toLowerCase() === user.email.toLowerCase() || newPassword.toLowerCase() === emailPrefix) {
      return sendError(res, 'New password cannot be equal to your email address.', 400);
    }

    // Rule: Cannot equal any of the last 5 passwords
    const inHistory = await user.checkPasswordHistory(newPassword);
    if (inHistory) {
      return sendError(res, 'You cannot reuse any of your last 5 passwords. Please choose a new password.', 400);
    }

    // Push current hash into passwordHistory (retaining max 5)
    user.passwordHistory = user.passwordHistory || [];
    user.passwordHistory.push({
      passwordHash: user.passwordHash,
      changedAt: new Date(),
    });
    if (user.passwordHistory.length > 5) {
      user.passwordHistory = user.passwordHistory.slice(-5);
    }

    // Set new password
    user.passwordHash = await User.hashPassword(newPassword);
    user.mustChangePassword = false;
    user.passwordChangedAt = new Date();
    await user.save();

    // Revoke all other sessions for this user
    await revokeAllUserSessions(user._id, 'password_change');

    // Create a fresh new session for this device
    const { session, rawRefreshToken, accessToken, expiresAt } = await createSession({
      user,
      roleKey: user.role?.key,
      req,
    });

    setAuthCookies(res, {
      accessToken,
      refreshToken: rawRefreshToken,
      refreshExpiresAt: expiresAt,
    });

    // Send essential "account was changed" email (bypasses automationEnabled safety switch)
    const empName = user.employee?.personal?.firstName || 'Team Member';
    const changedTimeIST = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    sendEmail({
      to: user.email,
      subject: 'Security Alert: Your Illusory ERP Password Was Changed',
      html: `
        <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 540px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; rounded: 12px;">
          <h2 style="color: #6d28d9; margin-top: 0;">Password Successfully Updated</h2>
          <p>Hello ${empName},</p>
          <p>Your password for Illusory ERP was successfully changed on <strong>${changedTimeIST} (IST)</strong>.</p>
          <p>For your security, all other active sessions and logged-in devices have been signed out.</p>
          <p style="margin-top: 24px; font-size: 12px; color: #64748b;">If you did not perform this action, please alert studio HR and IT immediately.</p>
        </div>
      `,
      type: 'account_changed',
      isEssential: true,
    }).catch((err) => {
      logger.warn({ err: err.message }, 'Failed to send account_changed email');
    });

    await logAudit({
      req: { ...req, user },
      action: 'PASSWORD_CHANGED',
      entity: 'User',
      entityId: user._id,
      changes: { email: user.email, passwordChangedAt: user.passwordChangedAt },
    });

    return sendSuccess(
      res,
      {
        token: accessToken,
        user: {
          id: user._id,
          email: user.email,
          role: user.role,
          employee: user.employee,
          mustChangePassword: false,
          passwordChangedAt: user.passwordChangedAt,
        },
      },
      'Password updated successfully. All other sessions have been logged out.'
    );
  } catch (error) {
    next(error);
  }
};

// ======================== FORGOT / RESET PASSWORD ========================

const forgotPasswordEmailLimiter = new Map();

export const forgotPassword = async (req, res, next) => {
  const startedAt = Date.now();
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return sendError(res, 'Please enter a valid official email address', 400);
    }

    // Per-email rate limit: max 5 requests per 15 minutes
    const now = Date.now();
    const entry = forgotPasswordEmailLimiter.get(email) || { count: 0, resetAt: now + 15 * 60 * 1000 };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + 15 * 60 * 1000;
    }
    entry.count += 1;
    forgotPasswordEmailLimiter.set(email, entry);
    if (entry.count > 5) {
      await padAuthTiming(startedAt, 150);
      return sendError(res, 'Too many reset requests for this email. Please wait 15 minutes.', 429);
    }

    const user = await User.findOne({ email, isActive: true }).populate('employee');
    if (user) {
      const otp = String(crypto.randomInt(100000, 999999));
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);
      const otpHash = hashToken(otp);

      // Invalidate any previous unused tokens for this user
      await PasswordResetToken.updateMany(
        { user: user._id, usedAt: null },
        { $set: { usedAt: new Date() } }
      );

      await PasswordResetToken.create({
        user: user._id,
        email: user.email,
        tokenHash,
        otpHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        requestedIp: req.ip || '',
      });

      const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
      const resetLink = `${clientUrl}/reset-password?token=${rawToken}&email=${encodeURIComponent(user.email)}`;

      sendEmail({
        to: user.email,
        subject: 'Illusory ERP — Password Reset Instructions',
        html: `<p>Your 6-digit OTP is <strong>${otp}</strong> (valid for 15 minutes).</p><p>Or click <a href="${resetLink}">Reset Password</a>.</p>`,
        type: 'password_reset',
        isEssential: true,
      }).catch((err) => logger.warn({ err: err.message }, 'Failed to send password_reset email'));

      await logAudit({
        req: { ...req, user },
        action: 'PASSWORD_RESET_REQUESTED',
        entity: 'User',
        entityId: user._id,
        changes: { email: user.email },
      });
    }

    await padAuthTiming(startedAt, 150);
    return sendSuccess(
      res,
      null,
      'If an account exists for this email, password reset instructions have been sent.'
    );
  } catch (error) {
    next(error);
  }
};

const resetPasswordSchema = z.object({
  email: z.string().email().optional(),
  otp: z.string().trim().optional(),
  token: z.string().trim().optional(),
  newPassword: changePasswordSchema.shape.newPassword,
});

export const resetPassword = async (req, res, next) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, parsed.error.issues[0]?.message || 'Invalid reset payload', 400);
    }
    const { email, otp, token, newPassword } = parsed.data;
    if (!otp && !token) {
      return sendError(res, 'OTP or reset token is required', 400);
    }

    let record = null;
    if (token) {
      record = await PasswordResetToken.findOne({
        tokenHash: hashToken(token),
        usedAt: null,
        expiresAt: { $gt: new Date() },
      });
    } else if (email && otp) {
      record = await PasswordResetToken.findOne({
        email: email.toLowerCase(),
        usedAt: null,
        expiresAt: { $gt: new Date() },
      }).sort({ createdAt: -1 });

      if (record) {
        if (record.otpAttempts >= (record.maxOtpAttempts || 5)) {
          return sendError(res, 'Maximum OTP attempts exceeded. Please request a new reset.', 429);
        }
        if (record.otpHash !== hashToken(otp)) {
          record.otpAttempts += 1;
          await record.save();
          return sendError(res, 'Invalid or expired OTP.', 400);
        }
      }
    }

    if (!record) {
      return sendError(res, 'Invalid or expired password reset token/OTP.', 400);
    }

    const user = await User.findById(record.user).select('+passwordHash +passwordHistory').populate('employee');
    if (!user || !user.isActive) {
      return sendError(res, 'Invalid or expired password reset token/OTP.', 400);
    }

    if (
      newPassword.toLowerCase() === user.email.toLowerCase() ||
      newPassword.toLowerCase() === user.email.split('@')[0].toLowerCase()
    ) {
      return sendError(res, 'New password cannot match your official email', 400);
    }

    if (Array.isArray(user.passwordHistory)) {
      for (const h of user.passwordHistory) {
        if (await bcrypt.compare(newPassword, h.passwordHash)) {
          return sendError(res, 'You cannot reuse any of your last 5 passwords.', 400);
        }
      }
    }

    if (user.passwordHash) {
      user.passwordHistory = [{ passwordHash: user.passwordHash, changedAt: new Date() }, ...(user.passwordHistory || [])].slice(0, 5);
    }
    user.passwordHash = await User.hashPassword(newPassword);
    user.mustChangePassword = false;
    user.passwordChangedAt = new Date();
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    record.usedAt = new Date();
    await record.save();

    await revokeAllUserSessions(user._id, 'password_reset');
    clearAuthCookies(res);

    sendEmail({
      to: user.email,
      subject: 'Illusory ERP — Your Password Was Reset',
      html: `<p>Your Illusory ERP password was reset on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST. All active sessions were signed out.</p>`,
      type: 'password_reset',
      isEssential: true,
    }).catch((err) => logger.warn({ err: err.message }, 'Failed to send password_reset confirmation email'));

    await logAudit({
      req: { ...req, user },
      action: 'PASSWORD_RESET_COMPLETED',
      entity: 'User',
      entityId: user._id,
      changes: { email: user.email },
    });

    return sendSuccess(res, null, 'Password reset successful. Please sign in with your new password.');
  } catch (error) {
    next(error);
  }
};

// ======================== AUTH SETTINGS & UNLOCK ========================

export const getAuthSettings = async (req, res, next) => {
  try {
    const settings = await ensureAuthSettings();
    return sendSuccess(res, settings, 'Auth settings loaded');
  } catch (error) {
    next(error);
  }
};

export const updateAuthSettings = async (req, res, next) => {
  try {
    const settings = await ensureAuthSettings();
    const allowed = [
      'keepMeSignedInDefault',
      'persistentSessionDays',
      'forgotPasswordMode',
      'passwordExpiryDays',
      'passwordExpiryWarningDays',
      'idleTimeoutMinutesByRole',
      'idleWarningMinutes',
    ];
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        settings[key] = req.body[key];
      }
    }
    await settings.save();
    await logAudit({ req, action: 'UPDATE', entity: 'AuthSettings', entityId: settings._id, changes: req.body });
    return sendSuccess(res, settings, 'Auth settings updated');
  } catch (error) {
    next(error);
  }
};

export const unlockUserAccount = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return sendError(res, 'User not found', 404);
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    await logAudit({
      req,
      action: 'USER_UNLOCKED',
      entity: 'User',
      entityId: user._id,
      changes: { unlockedBy: req.user?._id, email: user.email },
    });
    return sendSuccess(res, { id: user._id, email: user.email }, 'Account unlocked');
  } catch (error) {
    next(error);
  }
};

