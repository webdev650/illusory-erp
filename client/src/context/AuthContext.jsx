import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/axios';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [idleWarningSecondsLeft, setIdleWarningSecondsLeft] = useState(null);

  const fetchCurrentUser = async () => {
    try {
      setLoading(true);
      const res = await api.get('/auth/me');
      if (res.success && res.data) {
        setUser(res.data);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCurrentUser();
  }, []);

  const login = async (email, password, keepMeSignedIn) => {
    try {
      setError(null);
      const res = await api.post('/auth/login', { email, password, keepMeSignedIn });
      if (res.success && res.data?.user) {
        setUser(res.data.user);
        return res.data.user;
      }
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (err) {
      console.warn('Logout error', err);
    } finally {
      setUser(null);
      window.location.href = '/login';
    }
  };

  const logoutAll = async () => {
    try {
      await api.post('/auth/logout-all');
    } catch (err) {
      console.warn('Logout all error', err);
    } finally {
      setUser(null);
      window.location.href = '/login';
    }
  };

  const reAuthenticate = async (password) => {
    const res = await api.post('/auth/re-authenticate', { password });
    return res;
  };

  const startViewAs = async ({ targetUserId, targetEmployeeId, reason = '' }) => {
    const res = await api.post('/admin/view-as/start', {
      targetUserId,
      targetEmployeeId,
      reason,
    });
    if (res.success && res.data?.sessionId) {
      localStorage.setItem('viewAsSessionId', res.data.sessionId);
      localStorage.removeItem('previewRole');
      await fetchCurrentUser();
    }
    return res;
  };

  const stopViewAs = async () => {
    const sessionId = localStorage.getItem('viewAsSessionId');
    try {
      await api.post('/admin/view-as/stop', { sessionId });
    } catch {
      // Ignore network errors when clearing session
    } finally {
      localStorage.removeItem('viewAsSessionId');
      await fetchCurrentUser();
    }
  };

  const acknowledgePrivacyNotice = async () => {
    const res = await api.post('/visibility/acknowledge-notice');
    if (res.success) {
      setUser((prev) =>
        prev ? { ...prev, privacyNoticeAcceptedAt: res.data?.privacyNoticeAcceptedAt || new Date().toISOString() } : null
      );
    }
    return res;
  };

  const changePassword = async (currentPassword, newPassword) => {
    const res = await api.post('/auth/change-password', {
      currentPassword,
      newPassword,
    });
    if (res.success) {
      // Clear the mustChangePassword flag locally
      setUser((prev) => (prev ? { ...prev, mustChangePassword: false } : null));
    }
    return res;
  };

  const role = user?.role?.key || 'employee';
  const permissions = user?.role?.permissions || [];
  const isViewAs = Boolean(user?.isViewAs);
  const viewAsSessionId = user?.viewAsSessionId || null;
  const realUser = user?.realUser || null;

  const hasPermission = (key) => {
    if (!user) return false;
    if (permissions.includes('*')) return true;
    if (Array.isArray(key)) return key.some((k) => permissions.includes(k));
    return permissions.includes(key);
  };

  useEffect(() => {
    const idleMins = Number(user?.idleTimeoutMinutes || 0);
    if (!user || idleMins <= 0) {
      setIdleWarningSecondsLeft(null);
      return;
    }

    const warnMins = Math.min(idleMins - 0.1, Number(user?.idleWarningMinutes || 2));
    const totalMs = idleMins * 60 * 1000;
    const warnAtMs = Math.max(0, (idleMins - warnMins) * 60 * 1000);
    let lastActivity = Date.now();

    const resetActivity = () => {
      lastActivity = Date.now();
      setIdleWarningSecondsLeft(null);
    };

    const events = ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetActivity, { passive: true }));

    const timer = setInterval(() => {
      const elapsed = Date.now() - lastActivity;
      if (elapsed >= totalMs) {
        clearInterval(timer);
        logout();
      } else if (elapsed >= warnAtMs) {
        setIdleWarningSecondsLeft(Math.max(1, Math.ceil((totalMs - elapsed) / 1000)));
      }
    }, 1000);

    return () => {
      clearInterval(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetActivity));
    };
  }, [user?.id, user?.idleTimeoutMinutes]);

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        permissions,
        isViewAs,
        viewAsSessionId,
        realUser,
        loading,
        error,
        login,
        logout,
        logoutAll,
        reAuthenticate,
        startViewAs,
        stopViewAs,
        acknowledgePrivacyNotice,
        changePassword,
        hasPermission,
        refreshUser: fetchCurrentUser,
      }}
    >
      {children}
      {idleWarningSecondsLeft !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="idle-timeout-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 shadow-2xl space-y-3">
            <h2 id="idle-timeout-title" className="text-base font-bold text-slate-900 dark:text-white">
              Session Idle Warning
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              You have been inactive. For security, you will be signed out automatically in{' '}
              <span className="font-mono font-bold text-rose-500">{idleWarningSecondsLeft}s</span>.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={logout}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Sign Out
              </button>
              <button
                type="button"
                onClick={() => {
                  setIdleWarningSecondsLeft(null);
                  fetchCurrentUser();
                }}
                className="px-3.5 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
              >
                Stay Signed In
              </button>
            </div>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

