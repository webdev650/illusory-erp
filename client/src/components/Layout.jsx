import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { BottomNav } from './BottomNav';
import CustomizeHomeDrawer from './CustomizeHomeDrawer';
import { usePreferences } from '../context/PreferencesContext';
import { useAuth } from '../context/AuthContext';
import { Eye, ShieldCheck, X } from 'lucide-react';

export const Layout = () => {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isCustomizeDrawerOpen, setIsCustomizeDrawerOpen] = useState(false);
  const { preferences } = usePreferences();
  const { user, role, isViewAs, stopViewAs, acknowledgePrivacyNotice } = useAuth();
  const [ackLoading, setAckLoading] = useState(false);
  const [ackError, setAckError] = useState('');
  const [noticeBypassed, setNoticeBypassed] = useState(false);

  const isCollapsed = preferences?.sidebarCollapsed ?? false;
  const displayViewAsName = user?.employee?.personal
    ? `${user.employee.personal.firstName || ''} ${user.employee.personal.lastName || ''}`.trim()
    : user?.email || 'User';

  const showPrivacyNotice =
    Boolean(user) &&
    role !== 'super_admin' &&
    !user.mustChangePassword &&
    !user.privacyNoticeAcceptedAt &&
    !isViewAs &&
    !noticeBypassed;

  const handleAckNotice = async () => {
    setAckLoading(true);
    setAckError('');
    try {
      await acknowledgePrivacyNotice();
    } catch (err) {
      if (err?.status === 404) {
        // Backend is still rolling out the new visibility endpoint; don't block the employee from clocking in
        setNoticeBypassed(true);
      } else {
        setAckError(err?.message || 'Unable to save acknowledgement. Please try again.');
      }
    } finally {
      setAckLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F6FA] dark:bg-[#0B0F19] text-slate-800 dark:text-slate-100 flex flex-col font-sans">
      {/* Persistent Read-Only Banner for Super Admin View-As sessions */}
      {isViewAs && (
        <div className="sticky top-0 z-50 bg-amber-500 text-slate-950 px-4 py-2 text-xs font-bold flex items-center justify-between shadow-md">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 shrink-0" />
            <span>
              Viewing as <strong>{displayViewAsName}</strong> — read only (all edits and punches are disabled)
            </span>
          </div>
          <button
            type="button"
            onClick={stopViewAs}
            className="px-3 py-1 rounded-lg bg-slate-950 text-white hover:bg-slate-800 transition-colors flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Exit</span>
          </button>
        </div>
      )}

      {/* First-login Transparency & Work Visibility Notice */}
      {showPrivacyNotice && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-400 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Work Visibility & Privacy Notice
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                Your attendance, tasks and work activity are visible to your manager, HR and company
                administrators for work purposes. You can review full access rules anytime inside{' '}
                <strong>My Profile → Who can see my data</strong>.
              </p>
            </div>
            {ackError && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 rounded-xl px-3 py-2">
                {ackError}
              </p>
            )}
            <button
              type="button"
              disabled={ackLoading}
              onClick={handleAckNotice}
              className="w-full py-2.5 px-4 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
            >
              {ackLoading ? 'Saving...' : 'Acknowledge & Continue'}
            </button>
          </div>
        </div>
      )}

      {/* Sidebar Navigation */}
      <Sidebar isMobileOpen={isMobileOpen} setIsMobileOpen={setIsMobileOpen} />

      {/* Main Content Container with dynamic left padding based on single 230px/68px sidebar */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ease-in-out ${
          isCollapsed ? 'lg:pl-[68px]' : 'lg:pl-[230px]'
        }`}
      >
        <Navbar
          setIsMobileOpen={setIsMobileOpen}
          onOpenCustomizeDrawer={() => setIsCustomizeDrawerOpen(true)}
        />

        <main
          className={`flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto pb-24 md:pb-8 ${
            isViewAs ? 'view-as-readonly-scope' : ''
          }`}
        >
          <Outlet context={{ onOpenCustomizeDrawer: () => setIsCustomizeDrawerOpen(true) }} />
        </main>

        <Footer />
      </div>

      {/* Mobile Bottom Navigation Bar (<768px) */}
      <BottomNav />

      {/* Customize Dashboard Layout Drawer */}
      <CustomizeHomeDrawer
        isOpen={isCustomizeDrawerOpen}
        onClose={() => setIsCustomizeDrawerOpen(false)}
      />
    </div>
  );
};

export default Layout;
