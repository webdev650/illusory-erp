import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Login } from './pages/Login';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';
import { ChangePassword } from './pages/ChangePassword';
import NotFound from './pages/NotFound';
import LegalPage from './pages/LegalPage';
import OfflineBanner from './components/OfflineBanner';

const lazyNamed = (loader, name) => lazy(() => loader().then((m) => ({ default: m[name] || m.default })));

const Home = lazyNamed(() => import('./pages/Home'), 'Home');
const HRMS = lazyNamed(() => import('./pages/HRMS'), 'HRMS');
const HRMSDashboard = lazyNamed(() => import('./pages/HRMSDashboard'), 'HRMSDashboard');
const Warnings = lazyNamed(() => import('./pages/Warnings'), 'Warnings');
const Performance = lazyNamed(() => import('./pages/Performance'), 'Performance');
const LettersAndDocuments = lazyNamed(() => import('./pages/LettersAndDocuments'), 'LettersAndDocuments');
const VerifyDocument = lazyNamed(() => import('./pages/VerifyDocument'), 'VerifyDocument');
const ModuleComingSoon = lazyNamed(() => import('./pages/ModuleComingSoon'), 'ModuleComingSoon');
const EmployeeDetail = lazyNamed(() => import('./pages/EmployeeDetail'), 'EmployeeDetail');
const HRDashboard = lazyNamed(() => import('./pages/HRDashboard'), 'HRDashboard');
const Approvals = lazyNamed(() => import('./pages/Approvals'), 'Approvals');
const MyProfile = lazyNamed(() => import('./pages/MyProfile'), 'MyProfile');
const Configurations = lazyNamed(() => import('./pages/Configurations'), 'Configurations');
const LiveActivityBoard = lazyNamed(() => import('./pages/LiveActivityBoard'), 'LiveActivityBoard');
const Support = lazyNamed(() => import('./pages/Support'), 'Support');
const Utilities = lazyNamed(() => import('./pages/Utilities'), 'Utilities');
const Meetings = lazyNamed(() => import('./pages/Meetings'), 'Meetings');
const Notifications = lazyNamed(() => import('./pages/Notifications'), 'Notifications');
const AccountSetup = lazyNamed(() => import('./pages/AccountSetup'), 'AccountSetup');
const ComingSoon = lazyNamed(() => import('./pages/ComingSoon'), 'ComingSoon');
const Clients = lazyNamed(() => import('./pages/Clients'), 'Clients');
const Projects = lazyNamed(() => import('./pages/Projects'), 'Projects');
const ProjectDashboard = lazyNamed(() => import('./pages/ProjectDashboard'), 'ProjectDashboard');
const Issues = lazyNamed(() => import('./pages/Issues'), 'Issues');
const ProjectReleases = lazyNamed(() => import('./pages/ProjectReleases'), 'ProjectReleases');
const ProjectConfig = lazyNamed(() => import('./pages/ProjectConfig'), 'ProjectConfig');
const ProjectDetail = lazyNamed(() => import('./pages/ProjectDetail'), 'ProjectDetail');
const Tasks = lazyNamed(() => import('./pages/Tasks'), 'Tasks');
const ActivityTracker = lazyNamed(() => import('./pages/ActivityTracker'), 'ActivityTracker');
const Assets = lazyNamed(() => import('./pages/Assets'), 'Assets');
const AssetDetail = lazyNamed(() => import('./pages/AssetDetail'), 'AssetDetail');
const ImportEmployees = lazy(() => import('./pages/ImportEmployees'));
const AttendanceCalendar = lazy(() => import('./pages/attendance/AttendanceCalendar'));
const ManageLogs = lazy(() => import('./pages/attendance/ManageLogs'));
const LogRegularization = lazy(() => import('./pages/attendance/LogRegularization'));
const ApplyLeave = lazy(() => import('./pages/attendance/ApplyLeave'));
const ApplyRemoteWork = lazy(() => import('./pages/attendance/ApplyRemoteWork'));
const ApplyPartialDay = lazy(() => import('./pages/attendance/ApplyPartialDay'));
const ApplyCompOff = lazy(() => import('./pages/attendance/ApplyCompOff'));
const ManageBulkPunch = lazy(() => import('./pages/attendance/ManageBulkPunch'));
const ShiftRoster = lazy(() => import('./pages/attendance/ShiftRoster'));
const LeaveBalanceSettlement = lazy(() => import('./pages/attendance/LeaveBalanceSettlement'));
const CutoverReadiness = lazy(() => import('./pages/attendance/CutoverReadiness'));
const AttendanceReports = lazy(() => import('./pages/attendance/AttendanceReports'));
const PolicyConfirmation = lazy(() => import('./pages/attendance/PolicyConfirmation'));
const Payroll = lazyNamed(() => import('./pages/Payroll'), 'Payroll');

const RouteSkeleton = () => (
  <div className="p-6 space-y-4 animate-pulse" aria-busy="true" aria-label="Loading page">
    <div className="h-7 w-48 rounded-lg bg-slate-200 dark:bg-slate-800" />
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      <div className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      <div className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800" />
    </div>
  </div>
);

export const App = () => {
  return (
    <>
      <OfflineBanner />
      <Suspense fallback={<RouteSkeleton />}>
        <Routes>
      {/* Public routes */}
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify/:token" element={<VerifyDocument />} />
      <Route path="/privacy" element={<LegalPage type="privacy" />} />
      <Route path="/terms" element={<LegalPage type="terms" />} />

      {/* Protected password setup route */}
      <Route
        path="/change-password"
        element={
          <ProtectedRoute>
            <ChangePassword />
          </ProtectedRoute>
        }
      />

      {/* Protected App Layout routes */}
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Home />} />
        <Route path="my-profile" element={<MyProfile />} />

        {/* HR Operations Module (Attendance, Leaves, Holidays, Approvals) */}
        <Route
          path="hr"
          element={
            <ProtectedRoute requiredPermission="hr.access">
              <HRDashboard />
            </ProtectedRoute>
          }
        />

        {/* HRMS Module (Two-Level Sub-pages) */}
        <Route
          path="hrms"
          element={
            <ProtectedRoute requiredPermission={['hrms.dashboard.view', 'employee.read']}>
              <HRMSDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/dashboard"
          element={
            <ProtectedRoute requiredPermission="hrms.dashboard.view">
              <HRMSDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/employees"
          element={
            <ProtectedRoute requiredPermission="employee.read">
              <HRMS />
            </ProtectedRoute>
          }
        />
        {/* HRMS Attendance Sub-menu Routes */}
        <Route
          path="hrms/attendance"
          element={
            <ProtectedRoute requiredPermission="attendance.read">
              <AttendanceCalendar />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/attendance/calendar"
          element={
            <ProtectedRoute requiredPermission={['attendance.read', 'attendance.readSelf']}>
              <AttendanceCalendar />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/attendance/manage-logs"
          element={
            <ProtectedRoute requiredPermission={['attendance.manage', 'hr.access', 'employee.read']}>
              <ManageLogs />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/attendance/regularization"
          element={
            <ProtectedRoute>
              <LogRegularization />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/attendance/leave"
          element={
            <ProtectedRoute>
              <ApplyLeave />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/attendance/remote-work"
          element={
            <ProtectedRoute>
              <ApplyRemoteWork />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/attendance/partial-day"
          element={
            <ProtectedRoute>
              <ApplyPartialDay />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/attendance/comp-off"
          element={
            <ProtectedRoute>
              <ApplyCompOff />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/attendance/bulk-logs"
          element={
            <ProtectedRoute requiredPermission={['attendance.manage', 'hr.access', 'employee.read']}>
              <ManageBulkPunch />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/attendance/roster"
          element={
            <ProtectedRoute requiredPermission={['attendance.read', 'shift.manage', 'employee.read']}>
              <ShiftRoster />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/attendance/settlement"
          element={
            <ProtectedRoute requiredPermission={['leave.settle', 'hr.access']}>
              <LeaveBalanceSettlement />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/attendance/cutover-readiness"
          element={
            <ProtectedRoute requiredPermission={['leave.settle', 'hr.access']}>
              <CutoverReadiness />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/attendance/reports"
          element={
            <ProtectedRoute requiredPermission={['reports.view', 'attendance.manage', 'hr.access']}>
              <AttendanceReports />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/attendance/policy-confirmation"
          element={
            <ProtectedRoute requiredPermission={['hr.access', 'attendance.manage', 'system.manage']}>
              <PolicyConfirmation />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/approvals"
          element={
            <ProtectedRoute requiredPermission="approval.read">
              <Approvals />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/letters"
          element={
            <ProtectedRoute requiredPermission={['document.manage', 'letter.view', 'letter.generate', 'letter.readSelf']}>
              <LettersAndDocuments />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/warnings"
          element={
            <ProtectedRoute requiredPermission={['hr.access', 'employee.readSelf']}>
              <Warnings />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/performance"
          element={
            <ProtectedRoute requiredPermission="performance.viewOwn">
              <Performance />
            </ProtectedRoute>
          }
        />
        <Route
          path="hr/account-setup"
          element={
            <ProtectedRoute requiredPermission={['hr.access', 'employee.update']}>
              <AccountSetup />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/engage"
          element={
            <ProtectedRoute requiredPermission={['hrms.dashboard.view', 'hr.access', 'employee.readSelf']}>
              <ModuleComingSoon
                title="Engage & Studio Culture"
                description="Pulse surveys, peer recognition, studio shoutouts, and team culture tracking."
                features={[
                  'Voluntary employee pulse surveys and sentiment analytics',
                  'Peer-to-peer appreciation badges and public shoutouts',
                  'Company townhall Q&A and cultural event voting',
                ]}
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/training"
          element={
            <ProtectedRoute requiredPermission={['hrms.dashboard.view', 'hr.access', 'employee.readSelf']}>
              <ModuleComingSoon
                title="Training & Development"
                description="Skill development matrices, course certifications, and progression roadmaps."
                features={[
                  'Design, frontend, and engineering training curriculums',
                  'Certifications repository and automatic renewal alerts',
                  'Senior mentorship pairing and 1-on-1 development tracking',
                ]}
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="hrms/import"
          element={
            <ProtectedRoute requiredPermission="employee.import">
              <ImportEmployees />
            </ProtectedRoute>
          }
        />
        <Route path="hrms/employees/:id" element={<EmployeeDetail />} />

        {/* Approvals Portal */}
        <Route
          path="approvals"
          element={
            <ProtectedRoute requiredPermission="approval.read">
              <Approvals />
            </ProtectedRoute>
          }
        />

        {/* Projects Module (Live) */}
        <Route
          path="projects/dashboard"
          element={
            <ProtectedRoute requiredPermission={['project.viewTeam', 'project.viewAll', 'project.read']}>
              <ProjectDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="projects/issues"
          element={
            <ProtectedRoute requiredPermission={['issue.read', 'task.read', 'task.readOwn']}>
              <Issues />
            </ProtectedRoute>
          }
        />
        <Route
          path="projects/releases"
          element={
            <ProtectedRoute requiredPermission={['release.read', 'project.read', 'project.readOwn']}>
              <ProjectReleases />
            </ProtectedRoute>
          }
        />
        <Route
          path="projects/config"
          element={
            <ProtectedRoute requiredPermission={['project.configure', 'testscenario.read', 'project.readOwn']}>
              <ProjectConfig />
            </ProtectedRoute>
          }
        />
        <Route
          path="projects"
          element={
            <ProtectedRoute requiredPermission={['project.read', 'project.readOwn']}>
              <Projects />
            </ProtectedRoute>
          }
        />
        <Route
          path="projects/:id"
          element={
            <ProtectedRoute requiredPermission={['project.read', 'project.readOwn']}>
              <ProjectDetail />
            </ProtectedRoute>
          }
        />

        {/* Tasks Module (Live) */}
        <Route
          path="tasks"
          element={
            <ProtectedRoute requiredPermission={['task.read', 'task.readOwn']}>
              <Tasks />
            </ProtectedRoute>
          }
        />

        {/* Clients Module (Live) */}
        <Route
          path="clients"
          element={
            <ProtectedRoute requiredPermission="client.read">
              <Clients />
            </ProtectedRoute>
          }
        />

        {/* Activity Tracker Module (Live) */}
        <Route
          path="tracker"
          element={
            <ProtectedRoute
              requiredPermission={[
                'activity.logOwn',
                'activity.readOwn',
                'activity.readTeam',
                'activity.readAll',
              ]}
            >
              <ActivityTracker />
            </ProtectedRoute>
          }
        />
        <Route
          path="timesheets"
          element={
            <ProtectedRoute
              requiredPermission={[
                'activity.logOwn',
                'activity.readOwn',
                'activity.readTeam',
                'activity.readAll',
              ]}
            >
              <ActivityTracker />
            </ProtectedRoute>
          }
        />

        {/* Assets Module (Live) */}
        <Route
          path="assets"
          element={
            <ProtectedRoute requiredPermission={['asset.read', 'asset.readOwn']}>
              <Assets />
            </ProtectedRoute>
          }
        />
        <Route
          path="assets/:id"
          element={
            <ProtectedRoute requiredPermission={['asset.read', 'asset.readOwn']}>
              <AssetDetail />
            </ProtectedRoute>
          }
        />

        {/* Configurations Module (Super Admin & Admin) */}
        <Route
          path="configurations"
          element={
            <ProtectedRoute requiredPermission="user.manage">
              <Configurations />
            </ProtectedRoute>
          }
        />

        {/* Super Admin Live Activity Board */}
        <Route
          path="admin/live-activity"
          element={
            <ProtectedRoute requiredPermission="user.manage">
              <LiveActivityBoard />
            </ProtectedRoute>
          }
        />

        {/* Employee Self-Service: Support, Utilities, Meetings & Notifications */}
        <Route path="support" element={<Support />} />
        <Route path="utilities" element={<Utilities />} />
        <Route path="utilities/*" element={<Utilities />} />
        <Route path="payroll" element={<Payroll />} />
        <Route path="hrms/payroll" element={<Payroll />} />
        <Route path="meetings" element={<Meetings />} />
        <Route path="modules/meetings" element={<Meetings />} />
        <Route path="notifications" element={<Notifications />} />

        {/* All roadmap modules dynamically mapped */}
        <Route path="modules/:name" element={<ComingSoon />} />
      </Route>

      {/* 404 Not Found */}
      <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  );
};

export default App;
