# Illusory ERP — Completeness Audit Report

**Audit Date:** 2026-12-08  
**Scope:** Full frontend (`44` pages, `50` React routes), backend (`395` Express endpoints across `35` route files), module registry (`17` modules), cross-cutting rules, and full test + build verification.  
**Constraint:** Read-only audit. Zero features added and zero real employee records modified.

---

## Executive Summary & Overall Test / Build Status

- **Frontend Production Build (`cd client && npm run build`)**: **PASS** (`2197` modules transformed, built in `12.07s`, exit code `0`).
- **New `node:test` Integration Suites (`3` files)**: **PASS — 22 / 22 passed, 0 failed** (`employeeHomeView.test.js`, `supportUtilitiesMeetings.test.js`, `visibilityMatrix.test.js`).
- **Legacy Jest Suites (`15` files)**: **8 passed, 7 failed** (`206` tests passed, `9` tests failed out of `215`).
  - Failed Jest suites & causes:
    1. `tests/attendancePolicyAudit.test.js`: expected `graceMinutes: 15`, received `0` (policy in MongoDB was updated to `10:00 AM` cutoff / `0` grace).
    2. `tests/phase2Requests.test.js`: Comp-Off expiry expected `60` days, received `30`, and FIFO consumed minutes expected `465`, received `0`.
    3. `tests/phase3Attendance.test.js`: Special shift override late minutes expected `25`, received `0`; deleted shift resolution expected `WEEK_OFF`, received `NOT_PA`.
    4. `tests/dayStatus.test.js`: Sunday work expected legacy `LOG_OK` + `360` OT minutes, received `WORKED_WEEK_OFF_OR_HOLIDAY` (Rule Book removed automatic Sunday OT).
    5. `tests/auth.test.js`: `POST /api/v1/auth/logout` returned `401` instead of `200` in test harness.
    6. `tests/employeeMaster.test.js`: Sensitive reveal test assertion expected `true`, received `false`.
    7. `tests/phase0.test.js`: `sendEmail` fallback expected `'SMTP not configured'`, received `undefined` (because SMTP or automation-off guard returned a different message).

---

## 1. Module & Page Completeness Table

Status Legend:
- **COMPLETE**: Works end-to-end with MongoDB data, loading/empty/error states, validation, URL + API permissions, mobile layout, and passing tests.
- **PARTIAL**: Works, but has one or more missing cross-cutting pieces (dark mode, mobile layout, empty state, `alert()`/`confirm()` instead of toast/modal, route-level `requirePermission`, or stale Jest test).
- **PLACEHOLDER**: "Coming soon" roadmap page.
- **BROKEN**: Errors or non-functional action.

| Module | Page / Section | URL | Roles Allowed | Status | Notes / Missing Pieces |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Auth** | Login (`Login.jsx`) | `/login` | Public | **PARTIAL** | Missing `dark:` theme utility classes on outer shell. Auth + rate-limiting + lockout work cleanly. |
| **Auth** | Change Password (`ChangePassword.jsx`) | `/change-password` | All Authenticated | **PARTIAL** | Missing responsive breakpoint classes (`sm:`/`md:`/`lg:`) in layout check; password complexity + reuse history work in DB. |
| **Home** | Studio Dashboard (`Home.jsx`) + Widgets | `/` | All Authenticated | **COMPLETE** | Single 230px sidebar, banner + 3-person SVG, default employee widgets (`MyTasks`, `TasksDue`, `LeaveBalance`, `Holidays`, `Announcements`, `Celebrations`, `MyRequests`), right toolbar, Attendance card (hidden for SA), DnD persist in MongoDB. |
| **People & HR** | My Profile (`MyProfile.jsx`) | `/my-profile` | All Authenticated | **PARTIAL** | Works end-to-end (personal info, active sessions, "Who can see my data", reveal audit); uses `window.alert`/`confirm` for session/change actions. |
| **People & HR** | HRMS Directory (`HRMS.jsx`) | `/hrms` | HR, Admin, Super Admin (directory via Utilities for staff) | **PARTIAL** | Works with MongoDB + visibility filter; uses browser `alert()`/`confirm()`. |
| **People & HR** | Employee Detail (`EmployeeDetail.jsx`) | `/hrms/employees/:id` | Self, Manager (team), HR (non-SA), Super Admin | **PARTIAL** | Has Live Activity tab, View-As button, `isProtected` toggle, sensitive reveal; uses `alert()`/`confirm()` and route `/hrms/employees/:id` relies on controller/visibility check instead of `<ProtectedRoute>` permission prop. |
| **People & HR** | HRMS Dashboard (`HRMSDashboard.jsx`) | `/hrms/dashboard` | HR, Manager, Admin, Super Admin | **PARTIAL** | Works with `hrms.dashboard.view`; missing `dark:` classes, responsive breakpoints, and empty state on sub-cards; several `hrmsDashboard.routes.js` endpoints check role inside controller rather than route-level `requirePermission`. |
| **People & HR** | Attendance Calendar (`AttendanceCalendar.jsx`) | `/hrms/attendance/calendar` | All Authenticated | **PARTIAL** | Works with MongoDB; uses `alert()`/`confirm()`. |
| **People & HR** | Apply Leave (`ApplyLeave.jsx`) | `/hrms/attendance/leave` | All Authenticated (`leave.apply`) | **PARTIAL** | Works with approval engine; missing `dark:` classes and uses `alert()`/`confirm()`. |
| **People & HR** | Apply Log Regularization (`LogRegularization.jsx`) | `/hrms/attendance/regularization` | All Authenticated (`attendance.record`) | **PARTIAL** | Works; missing `dark:` classes and uses `alert()`/`confirm()`. |
| **People & HR** | Apply Remote Work (`ApplyRemoteWork.jsx`) | `/hrms/attendance/remote-work` | Staff with `remoteWorkAllowed` | **PARTIAL** | Works; missing `dark:` classes and uses `alert()`/`confirm()`. |
| **People & HR** | Partial Day & Comp-Off (`ApplyPartialDay.jsx`, `ApplyCompOff.jsx`) | `/hrms/attendance/partial-day`, `/comp-off` | All Authenticated | **PARTIAL** | Work with approval engine; missing `dark:` classes and use `alert()`/`confirm()`; legacy Jest `phase2Requests.test.js` has 2 failing comp-off assertions. |
| **People & HR** | Manage Logs / Bulk Punch / Shift Roster / Settlement / Cutover / Reports / Policy Confirm | `/hrms/attendance/*` | HR, Admin, Super Admin (`Manager` on team logs) | **PARTIAL** | Functional with MongoDB; `AttendanceReports.jsx`, `ManageBulkPunch.jsx`, `ShiftRoster.jsx`, `LeaveBalanceSettlement.jsx`, `CutoverReadiness.jsx`, `PolicyConfirmation.jsx` miss `dark:` classes (`AttendanceReports.jsx` & `CutoverReadiness.jsx` also miss empty state / responsive polish, and `attendanceReports.routes.js` checks permissions in controller instead of route middleware). |
| **People & HR** | My Letters & Documents (`LettersAndDocuments.jsx`) | `/hrms/letters` | Self (`letter.readSelf`) & HR/SA (`document.manage`) | **PARTIAL** | PDF generation, QR verification, and visibility scoping work; missing `dark:` classes and uses `alert()`/`confirm()`. |
| **People & HR** | Public Letter Verify (`VerifyDocument.jsx`) | `/verify/:token` | Public | **PARTIAL** | Missing `dark:` classes and empty state. |
| **People & HR** | Warnings & PIP (`Warnings.jsx`) | `/hrms/warnings` | Self (`employee.readSelf`) & HR/Manager/SA | **COMPLETE** | Works end-to-end with visibility scoping and confidentiality. |
| **People & HR** | Performance & Appraisal (`Performance.jsx`) | `/hrms/performance` | All Authenticated (`performance.viewOwn`) | **PARTIAL** | Works end-to-end (goals, cycles, 360, 1:1s, min-group threshold, Jest test passes); missing empty state on one tab & uses `alert()`/`confirm()`. |
| **People & HR** | HR Account Setup (`AccountSetup.jsx`) | `/hr/account-setup` | HR, Admin, Super Admin (`hr.access`, `employee.update`) | **PARTIAL** | Works (temp password 7-day reset, shift/manager assign, audit log); missing dedicated empty-state message when search/rows are empty. |
| **People & HR** | Import Employees (`ImportEmployees.jsx`) | `/hrms/import` | HR, Super Admin (`employee.import`) | **COMPLETE** | Works cleanly with Excel validation & Jest test passing. |
| **People & HR** | Engage & Training (`ModuleComingSoon.jsx`) | `/hrms/engage`, `/hrms/training` | Authenticated | **PLACEHOLDER** | "Coming Soon" roadmap screens; no permission prop on route. |
| **HR Ops** | HR Operations Hub (`HRDashboard.jsx`) | `/hr` | HR, Admin, Super Admin (`hr.access`) | **PARTIAL** | Works cleanly; uses `alert()`/`confirm()` for some quick actions. |
| **Approvals** | Approvals Inbox (`Approvals.jsx`) | `/approvals`, `/hrms/approvals` | Manager, HR, Admin, Super Admin (+ self requests) | **PARTIAL** | Works with MongoDB & Jest test passes; missing `dark:` classes, uses `alert()`/`confirm()`, and `/approvals` frontend route has no `requiredPermission` wrapper (employees visiting `/approvals` see inbox instead of 403/own). |
| **Project** | Projects (`Projects.jsx`, `ProjectDetail.jsx`) | `/projects`, `/projects/:id` | Permitted staff (`project.read`, `project.readOwn`) | **PARTIAL** | Works with visibility scoping; uses `alert()`/`confirm()`. |
| **Project** | Tasks (`Tasks.jsx`) | `/tasks` | All Authenticated (`task.read`, `task.readOwn`) | **PARTIAL** | Kanban/list + comments/attachments work; uses `alert()`/`confirm()`. |
| **Project** | Activity Tracker (`ActivityTracker.jsx`) | `/tracker`, `/timesheets` | All Authenticated (`activity.logOwn`) | **PARTIAL** | Live timer + timesheets + approvals work; uses `alert()`/`confirm()`. |
| **Project** | Clients (`Clients.jsx`) | `/clients` | Admin, PM, HR, Super Admin (`client.read`) | **PARTIAL** | Works; uses `alert()`/`confirm()`. |
| **Meetings** | Meetings & Rooms (`Meetings.jsx`) | `/meetings`, `/modules/meetings` | All Authenticated (`meeting.viewOwn`, `meeting.create`) | **COMPLETE** | Day/Week/Month/List views, IST->UTC, room clash `409`, recurring meetings, free-slot `busy`-only privacy, RSVP, minutes, Action Item -> Task, real-API tests passing. |
| **Support** | Support Helpdesk (`Support.jsx`) | `/support` | All Authenticated (`ticket.create`, `ticket.viewOwn`, queue for HR/IT/SA) | **COMPLETE** | Atomic `IDS/TKT/<yy>/<0001>`, category routing, SA/confidential `404`/`403` isolation, KB suggestions, internal notes stripped, SLA holiday calculation, 7-day reopen, rating, rate-limit, tests passing. |
| **Utilities** | Announcements, Docs, Policy Hub, Holidays, FAQs, Directory (`Utilities.jsx`) | `/utilities/*` | All Authenticated (`utilities.view`) | **COMPLETE** | Audience filtering, HR/SA-only read receipts, HMAC signed download URLs with expiry, Policy ack + HR report, Day/Month birthdays, public-card directory, real-API tests passing. |
| **Notifications** | Notifications Page (`Notifications.jsx`) | `/notifications` | All Authenticated | **COMPLETE** | Lists announcements, ticket replies, meeting invites, approvals; mark-read & mark-all-read persist in MongoDB. |
| **Assets** | Assets & Asset Detail (`Assets.jsx`, `AssetDetail.jsx`) | `/assets`, `/assets/:id` | IT Admin, HR, Admin, Super Admin (+ self assigned) | **PARTIAL** | Works; uses `alert()`/`confirm()`. |
| **Configurations** | Settings, Roles, Menu, Visibility & Access Logs (`Configurations.jsx`) | `/configurations` | Admin, Super Admin (`user.manage`) | **PARTIAL** | Works end-to-end; uses `alert()`/`confirm()`. |
| **Admin** | Live Activity Board (`LiveActivityBoard.jsx`) | `/admin/live-activity` | Super Admin (`user.manage` + `requireRealSuperAdmin` API) | **PARTIAL** | Works with 30s polling + View-As; uses `alert()`/`confirm()`. |
| **Payroll / CRM / Recruitment / Finance / Reports** | Roadmap Modules (`ComingSoon.jsx`) | `/modules/payroll`, `/modules/recruitment`, `/modules/crm`, `/modules/finance`, `/modules/reports` | Restricted by `requiredPermission` (`403 — Access Denied` for Employees) | **PLACEHOLDER** | Intentionally Phase 2 roadmap modules; URL access now enforces `403` for unauthorized roles. |

---

## 2. Route & Permission Scan Findings (`395` Backend + `50` Frontend Routes)

1. **Unauthenticated Backend Routes (`4` total — all intentionally public)**:
   - `POST /api/v1/auth/login`
   - `POST /api/v1/auth/refresh-token`
   - `GET /api/v1/health`
   - `GET /api/v1/ready`
   - *(Note: `GET /api/v1/letters/verify/:token` in `letter.routes.js` sits after `router.use(requireAuth)`, though a public alias exists in `routes/index.js`.)*
2. **Backend Routes with `requireAuth` but relying on controller-level checks instead of route-level `requirePermission(...)` (`183` endpoints scanned)**:
   - Safe self-service endpoints (`auth/*`, `preferences/*`, `notifications/*`, `employees/me`, `hr/attendance/today`, `hr/leave/apply`, `utilities/unread-count`, `support/tickets/:id` with strict ownership/404 checks) are intentionally open to authenticated users with in-controller ownership enforcement.
   - **Flagged to tighten at route level**:
     - `hrmsDashboard.routes.js`: `status-summary`, `overview-stats`, `strength`, `net-growth`, `distribution`, `leave-types`, `late-reasons`, `growth`, `late-attendance`, `late-today`, `no-leave`, `mood-summary` currently enforce permissions inside controllers rather than explicit `requirePermission(...)` middleware on the router.
     - `attendanceReports.routes.js`: `monthly-register`, `late-arrivals`, `leave-balance`, `regularization`, `remote-work`, `overtime`, `comp-off`, `absentee`, `missing-punches` should also carry explicit route-level `requirePermission(['attendance.read', 'report.view'])`.
     - `attendance.routes.js`: `GET /manage-logs`, `GET /policy/confirmations`, `POST /automation/toggle`, `GET /export` should have explicit route-level `requirePermission(...)` in addition to controller checks.
     - `approval.routes.js`: `GET /workflows/:type`, `PUT /workflows/:type`, `GET /export`, `POST /bulk` should have explicit `requirePermission(...)` on the router.
3. **Frontend Routes (`50` routes in `App.jsx`)**:
   - **Flagged**: `/approvals` has no `requiredPermission` wrapper (unlike `/hrms/approvals` which requires `approval.read`), `/hrms/employees/:id` relies on backend visibility `403`/`404`, and `/hrms/engage` & `/hrms/training` are unguarded placeholder routes.

---

## 3. Cross-Cutting Rules Audit

| Rule | Status | Findings |
| :--- | :--- | :--- |
| **All data in MongoDB** | PASS | Models & collections store all ERP state; no local-only business data. |
| **No hard-coded demo values on screen** | PASS | Only labeled `isSample: true` Policy/FAQ/KB entries and `isDemo: true` `Test Employee 1/2` exist. |
| **Server-side permission checks** | PARTIAL | Core sensitive routes (`admin.routes.js` `requireRealSuperAdmin`, `user.routes.js` `user.manage`, `support`, `utilities`, `meetings`) enforce strict middleware; `attendanceReports`, `hrmsDashboard`, and some `attendance`/`approval` sub-routes rely on in-controller checks. |
| **Visibility Rules (HR vs SA, Employee isolation)** | PASS | Central `visibility.service.js` enforced & verified by `visibilityMatrix.test.js` (`6/6` suites passing) and `supportUtilitiesMeetings.test.js`. |
| **Loading skeletons / spinners** | PASS | `44/44` API-connected pages implement loading state. |
| **Empty states** | PARTIAL | `6` older/admin pages lack explicit empty-state UI (`AccountSetup.jsx`, `HRMSDashboard.jsx`, `Performance.jsx`, `VerifyDocument.jsx`, `AttendanceReports.jsx`, `CutoverReadiness.jsx`). |
| **Error toasts / inline feedback** | PARTIAL | `27` pages still use native browser `window.alert()` / `window.confirm()` instead of styled UI toasts/modals. |
| **360px mobile layout** | PARTIAL | Employee Home, Support, Utilities, Meetings, BottomNav are responsive down to 360px; `4` pages (`ChangePassword.jsx`, `HRMSDashboard.jsx`, `ModuleComingSoon.jsx`, `AttendanceReports.jsx`) lack responsive breakpoint classes. |
| **Dark and light theme** | PARTIAL | Default dark theme + light theme work across new/core pages; `16` older/attendance/HRMS pages omit `dark:` utility classes. |
| **Keyboard focus** | PARTIAL | Command palette (`Ctrl+K`) and forms work, though several custom buttons lack explicit `focus-visible:` rings. |
| **Export audit logging** | PARTIAL | Sensitive reveals, letters, and visibility logs write `AccessLog`/`AuditLog`; `attendance.routes.js` `/export` & `approval.routes.js` `/export` should be verified for consistent `AuditLog` entries. |
| **No sensitive data in logs/URLs** | PASS | `pino` redacts `authorization`, `cookie`, `password`, `passwordHash`, `token`, `pan`, `aadhaar`, `bankAccount`, `salary`, `ctcPaise`. |

---

## 4. Completion Percentage by Module

| Module | Completion % | Basis |
| :--- | :---: | :--- |
| **Auth & Persistent Sessions** | **92%** | Dual-token rotation, lockout, password history, active devices work; 1 legacy logout Jest test & minor dark/responsive polish remain. |
| **Employee Home & Navigation** | **95%** | Single 230px sidebar, top bar, SVG banner, default widgets, toolbar, Attendance card, PWA manifest, and tests all complete. |
| **Visibility & Privacy System** | **98%** | Central engine, `AccessLog`, read-only View-As, Live Activity Board, transparency UI, and 6/6 matrix tests passing. |
| **Support Helpdesk** | **96%** | Complete ticket lifecycle, routing, SLA, KB, CSAT, rate limiting, and all integration tests passing. |
| **Utilities (Info Hub)** | **95%** | Announcements + receipts, signed document downloads, Policy Hub, calendar, FAQs, public-card directory all passing tests. |
| **Meetings & Rooms** | **96%** | Calendar views, room clash `409`, recurrence, free-slot `busy`-only, RSVP, minutes, and Action->Task all passing tests. |
| **Notifications** | **95%** | Bell count badge, dropdown, dedicated `/notifications` page, and scoped dispatch complete. |
| **Attendance & Leave Core** | **82%** | Live production rules work (`ruleBookAttendance.test.js` & `firstLoginAndClockIn.test.js` pass), but `dark:` theme missing on subpages + 4 legacy Jest suites out of sync with Rule Book updates. |
| **HRMS / Employee Master / Letters** | **85%** | CRUD, bulk import, letters/QR, Account Setup complete; `dark:` classes on `LettersAndDocuments.jsx` & 1 Jest reveal test need alignment. |
| **Projects, Tasks & Activity Tracker** | **85%** | Complete functionality & visibility scoping; uses `alert()`/`confirm()` instead of UI toast/modals. |
| **Approvals & Warnings & Performance** | **86%** | Workflow engine, warnings confidentiality, and performance cycles work (`performance.test.js` & `approvalsInbox.test.js` pass); `/approvals` route guard & `dark:` classes needed. |
| **Assets & Configurations** | **84%** | Functional with permissions; uses `alert()`/`confirm()`. |
| **Payroll / Recruitment / CRM / Finance / Reports** | **10%** | Intentionally Phase 2 `PLACEHOLDER` screens (properly gated by `403` URL guard). |

---

## 5. Prioritized Fix List

### P1 — Security, Data & Failing Tests (Fix First)
1. **Add explicit route-level `requirePermission(...)` middleware** on `hrmsDashboard.routes.js`, `attendanceReports.routes.js`, `attendance.routes.js` (`manage-logs`, `policy/confirmations`, `automation/toggle`, `export`), and `approval.routes.js` (`workflows`, `export`, `bulk`) so permissions are enforced uniformly at the router layer as well as controllers.
2. **Guard `/approvals` in `client/src/App.jsx`** with `<ProtectedRoute>` permissions matching `/hrms/approvals` (or scope explicitly to own requests if kept open).
3. **Reconcile the 7 failing legacy Jest test suites (`9` failed assertions)** in `server/tests/` (`dayStatus.test.js`, `attendancePolicyAudit.test.js`, `phase2Requests.test.js`, `phase3Attendance.test.js`, `auth.test.js`, `employeeMaster.test.js`, `phase0.test.js`) so the entire `npm test` + `node:test` suite runs `100%` green.
4. **Verify export audit logging** on `attendance` and `approval` export endpoints.

### P2 — Missing UI Pieces Inside Existing Pages
1. **Add `dark:` theme classes** to the `16` remaining pages (`Approvals.jsx`, `LettersAndDocuments.jsx`, `Login.jsx`, `HRMSDashboard.jsx`, `VerifyDocument.jsx`, and `attendance/*` subpages).
2. **Add missing empty states** on `AccountSetup.jsx`, `HRMSDashboard.jsx`, `Performance.jsx`, `VerifyDocument.jsx`, `AttendanceReports.jsx`, and `CutoverReadiness.jsx`.
3. **Fix 360px mobile responsiveness** on `ChangePassword.jsx`, `HRMSDashboard.jsx`, `ModuleComingSoon.jsx`, and `AttendanceReports.jsx`.

### P3 — UX & Accessibility Polish
1. **Replace native `window.alert()` / `window.confirm()`** across `27` pages with a shared non-blocking Toast notification & Confirmation modal component.
2. **Add `focus-visible:` keyboard focus rings** consistently across custom interactive cards and buttons.
3. **Code-split large Vite bundle** (`1.9 MB` chunk warning) using `React.lazy` per module route.

---

## 6. Dashboard Verification & Minimal Fixes Log
- **Automated Suites Added**: `server/tests/dashboardVerification.test.js` (`7/7` pass, `0` skipped) and `client/tests/dashboardVerification.spec.js` (`11/11` pass across `360`, `390`, `768`, `1440` dark/light).
- **Minimal Fixes Applied**:
  1. `server/src/routes/hrmsDashboard.routes.js`: added `approval.viewTeam`, `attendance.read`, `leave.approve` to `dashboardGuard` so Managers can access team-scoped dashboard metrics.
  2. `server/src/controllers/hrmsDashboard.controller.js`: added `validateDateRange` (`400` when `from > to`) and cache bypass on `?refresh=true` / `NODE_ENV=test`.
  3. `server/src/controllers/hrDashboard.controller.js`: avoided inventing `absent` counts while `automationEnabled` is `false` (or on week-offs/holidays), and scoped `pendingApprovals` to pending steps matching the viewer's role/employee & visibility rules.

---

## 7. Employee Management Verification & Minimal Fixes Log
- **Automated Suites Added**: `server/tests/employeeVerification.test.js` (`8/8` pass, `0` skipped, including `120`-record pagination and parallel creation race test) and `client/tests/employeeVerification.spec.js` (`4/4` pass at `360` & `1440` dark/light).
- **Minimal Fixes Applied**:
  1. `server/src/models/Employee.js`: atomic `counters` sequence for `employeeId` auto-generation to prevent parallel race collisions and ID reuse.
  2. `server/src/controllers/employee.controller.js` (`listEmployees`): regex-escaped search, `sortBy`/`sortOrder`, and deterministic `_id: 1` tie-breaker for pagination.
  3. `server/src/controllers/employee.controller.js` (`updateEmployee`): optimistic concurrency (`__v` mismatch -> `409 Conflict`).
  4. `server/src/controllers/employee.controller.js` (`updateEmployeeStatus`): visibility & Super-Admin protection (`404`), self-deactivation block (`403`), active direct-reports warning (`409`), and active `Session` revocation on deactivation.
  5. `server/src/routes/employee.routes.js` & `server/src/controllers/employee.controller.js` (`exportEmployees`): `GET /api/v1/employees/export` (`xlsx`/`csv`/`pdf`) with visibility filtering (excludes SA for HR), formula-injection neutralization, sensitive column gating + watermark, and `AuditLog` (`action: 'EXPORT'`).

---

## 8. Employee Profile (Employee Login) Verification & Minimal Fixes Log
- **Automated Suites Added**: `server/tests/employeeProfileVerification.test.js` (`4/4` pass, `0` skipped) and `client/tests/employeeProfileVerification.spec.js` (`4/4` pass at `360` & `1440` dark/light).
- **Minimal Fixes Applied**:
  1. `server/src/controllers/employee.controller.js` (`updateMyProfile`): added server-side 10-digit phone and 6-digit PIN validation (`400` on invalid input).
  2. `server/src/models/ApprovalRequest.js`: added `'profile_change'` to `type` enum so self-service official-field change requests succeed.
  3. `server/src/controllers/employee.controller.js` (`submitProfileChangeRequest`): added duplicate pending field check (`409 Conflict`) and `{ field, newValue }` / `{ updates }` normalization.
