import mongoose from 'mongoose';
import { verifyToken } from '../utils/jwt.js';
import { User } from '../models/User.js';
import { ViewAsSession } from '../models/ViewAsSession.js';
import { getEffectivePermissions } from '../services/accessDelegation.service.js';
import { sendError } from '../utils/apiResponse.js';

export const requireAuth = async (req, res, next) => {
  try {
    let token = req.cookies?.accessToken || req.cookies?.token;

    // Also support Authorization header
    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return sendError(res, 'Authentication required. Please log in.', 401, 'AUTH_REQUIRED');
    }

    let decoded;
    try {
      decoded = verifyToken(token);
    } catch {
      return sendError(res, 'Session expired or invalid. Please log in again.', 401, 'TOKEN_EXPIRED');
    }

    const user = await User.findById(decoded.id)
      .populate('role')
      .populate(
        'employee',
        'personal.firstName personal.lastName employeeId employment.designation employment.department employment.attendanceTracked employment.remoteWorkAllowed isProtected'
      );

    if (!user) {
      return sendError(res, 'User no longer exists.', 401, 'USER_NOT_FOUND');
    }

    if (!user.isActive) {
      return sendError(res, 'Account has been deactivated. Please contact an administrator.', 403, 'ACCOUNT_DEACTIVATED');
    }

    // Check temporary password expiry (7 days) — still allow self-service /auth/change-password and /auth/logout
    const isPasswordChangeOrLogout =
      req.originalUrl.includes('/auth/change-password') || req.originalUrl.includes('/auth/logout');
    if (!isPasswordChangeOrLogout && user.mustChangePassword && user.tempPasswordExpiresAt && new Date() > new Date(user.tempPasswordExpiresAt)) {
      return sendError(
        res,
        'Your temporary password has expired (7-day validity). Please contact HR to reset your password.',
        403,
        'TEMP_PASSWORD_EXPIRED'
      );
    }

    // Enforce server-side mandatory password change: block all other endpoints
    if (user.mustChangePassword) {
      const allowedPaths = [
        '/api/v1/auth/change-password',
        '/api/v1/auth/me',
        '/api/v1/auth/logout',
        '/api/v1/health',
        '/api/v1/ready',
      ];
      const requestPath = req.baseUrl ? `${req.baseUrl}${req.path}` : req.originalUrl.split('?')[0];
      const isAllowed = allowedPaths.some((p) => requestPath === p || requestPath.endsWith(p));

      if (!isAllowed) {
        return sendError(
          res,
          'You must set a new permanent password before proceeding.',
          403,
          'PASSWORD_CHANGE_REQUIRED'
        );
      }
    }

    // Attach real authenticated user
    req.user = user;
    req.realUser = user;
    req.userRole = user.role?.key || 'employee';
    req.realUserRole = req.userRole;
    const basePerms = user.role?.permissions || [];
    const { permissions: effPerms, activeGrants, sources } = await getEffectivePermissions(user._id, basePerms);
    req.permissions = effPerms;
    req.activeGrants = activeGrants;
    req.permissionSources = sources;
    req.sessionId = decoded.sessionId || null;
    req.isViewAs = false;

    // Super Admin "View as <user>" read-only impersonation check
    const viewAsHeader = req.headers['x-view-as-session'];
    if (viewAsHeader && req.realUserRole === 'super_admin' && mongoose.Types.ObjectId.isValid(viewAsHeader)) {
      const vaSession = await ViewAsSession.findOne({
        _id: viewAsHeader,
        adminUser: user._id,
        isActive: true,
        expiresAt: { $gt: new Date() },
      });

      if (vaSession) {
        const requestPath = req.originalUrl.split('?')[0];
        const isStopOrLogout =
          requestPath.endsWith('/admin/view-as/stop') ||
          requestPath.endsWith('/auth/logout') ||
          requestPath.endsWith('/auth/logout-all');

        // Enforce strict READ-ONLY mode on server during View-As
        if (req.method !== 'GET' && !isStopOrLogout) {
          return sendError(
            res,
            'Viewing as user is strictly read-only. Actions that modify data are disabled.',
            403,
            'VIEW_AS_READ_ONLY'
          );
        }

        const targetUser = await User.findById(vaSession.targetUser)
          .populate('role')
          .populate(
            'employee',
            'personal.firstName personal.lastName employeeId employment.designation employment.department employment.attendanceTracked employment.remoteWorkAllowed isProtected'
          );

        if (targetUser && !isStopOrLogout) {
          req.isViewAs = true;
          req.viewAsSessionId = vaSession._id;
          req.user = targetUser;
          req.userRole = targetUser.role?.key || 'employee';
          req.permissions = targetUser.role?.permissions || [];
        } else if (isStopOrLogout) {
          req.isViewAs = true;
          req.viewAsSessionId = vaSession._id;
        }
      }
    }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Ensures the actual underlying session belongs to a Super Admin
 */
export const requireRealSuperAdmin = (req, res, next) => {
  if ((req.realUserRole || req.userRole) !== 'super_admin') {
    return sendError(res, 'Access denied. Restricted to Super Admin.', 403, 'FORBIDDEN');
  }
  next();
};
