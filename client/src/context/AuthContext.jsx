import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/axios';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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

  const login = async (email, password) => {
    try {
      setError(null);
      const res = await api.post('/auth/login', { email, password });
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

