# ✨ Illusory ERP — Day 6 UI Redesign & Monorepo

Custom Enterprise Resource Planning & Agency Operating System built for **Illusory Design Studios Pvt. Ltd.** (Bhubaneswar, Odisha, India).

---

## 🎨 Day 6: Modern UI Redesign & Design System

### 1. Brand Theming & Color Variables
Change the brand identity across the entire ERP from a single location:
```css
/* client/src/index.css */
:root {
  --brand-50:  #f5f3ff;
  --brand-100: #ede9fe;
  --brand-500: #8b5cf6;   /* Primary Studio Accent */
  --brand-600: #7c3aed;   /* Primary Button / Active Pill */
  --brand-700: #6d28d9;
  --page-bg:   #F5F6FA;   /* Soft clean page background */
  --surface-card: #FFFFFF;
}
```

### 2. Collapsible Sidebar with Color-Coded Module Tiles
- **Fixed & Collapsible**: Collapse to icon-only mode with a single click (`preferences.sidebarCollapsed`).
- **Favourites Section**: Star/pin any module directly from the sidebar. Favourites persist in MongoDB per user (`UserPreference`).
- **Distinct Icon Tiles**: All 18 registered modules feature unique pastel rounded-square icon tiles.
- **Menu Filter Search**: Instant client-side search to filter sidebar items.

### 3. Top Navigation & Global Search
- **Quick-Access Tabs**: Role-aware tabs with active underlines (Home, HR, Tasks, Reports, Approvals, Meetings, and an overflow `...` dropdown).
- **Command Palette (`Ctrl+K` / `⌘K`)**: Fuzzy search employees, projects, tasks, and quick actions from anywhere in the app.
- **Studio Calendar Popover**: Mini interactive calendar highlighting holidays, leaves, and tasks due.
- **Apps-Grid Popover**: 3x3 / 4x4 app launcher grid of all agency modules.
- **Live Punch Timer**: Running activity timer pill in navbar synced with server state.

### 4. Modular Home Page & Drag-and-Drop Dashboard
- **Two-Column Grid**: Left wide stack for configurable widgets; right narrow stack for fixed Attendance Widget and celebrations.
- **Drag-to-Reorder**: Reorder widgets on the fly using `@dnd-kit`.
- **Customize Drawer**: Show/hide individual widgets and reset layout to studio default (`POST /api/v1/preferences/reset-layout`).
- **14 Permitted Widgets**: Welcome Banner with rotating daily greeting, KPI cards, My Open Tasks, Due Today / Overdue, My Active Projects, Weekly Hours, Leave Balances, Team on Leave, Pending Approvals, Studio Announcements, Odisha Holidays, Celebrations this week, and Recharts analytics.

### 5. Attendance & Work-From-Home (WFH) System
- **Break In / Break Out**: Auto-deducts break duration from net work hours and prevents overlapping breaks.
- **Date Navigation**: Previous/next day arrows to view historical logs.
- **Add Log / Regularization**: Opens approval request for missed check-in/out.
- **Apply Remote Work**: Requisition WFH dates and justification routed to manager review. Automatically marks attendance status as `wfh` upon approval.

---

## 🏗️ Architecture & Modules Overview

Illusory ERP is organized into **18 core modules** defined in a shared architectural registry (`src/config/modules.js`):

| # | Module Key | Module Name | Status | Primary Permissions | Description |
|---|---|---|---|---|---|
| 1 | `home` | **Home** | 🟢 Live | Public (Auth) | Personal overview, customizable widget grid, live punch clock, leave balances, my open tasks, active projects, studio announcements |
| 2 | `hrms` | **HRMS (Employee Master)** | 🟢 Live | `employee.read` | Master employee records, onboarding wizard, document vault, masked statutory fields, exit clearance checklist |
| 3 | `hr` | **HR Operations** | 🟢 Live | `hr.access` | Attendance tracking, check-in/out/break, remote work, leave approvals, Odisha holiday calendar, 30-day analytics |
| 4 | `projects` | **Projects** | 🟢 Live | `project.read` / `project.readOwn` | Client design & engineering contracts, milestone sign-offs, burn-rate tracking, team allocation |
| 5 | `tasks` | **Tasks** | 🟢 Live | `task.read` / `task.readOwn` | 6-column Kanban board, sprint priorities, checklist progress, comments with @mentions, subtasks |
| 6 | `clients` | **Clients** | 🟢 Live | `client.read` | Client directory, legal accounts, contact persons, GST numbers, and contracted project history |
| 7 | `activity_tracker`| **Activity Tracker** | 🟢 Live | `activity.logOwn` / `activity.readOwn` | Daily time logs, live timer with navbar clock, weekly timesheets with approvals, team capacity, and reports |
| 8 | `assets` | **Assets & Licenses** | 🟢 Live | `asset.read` / `asset.readOwn` | Hardware register (MacBooks/PCs), digital acknowledgement, maintenance tickets, software licenses with encrypted keys, QR labels, and exit clearance |
| 9 | `payroll` | **Payroll** | 🟡 Soon | `payroll.viewAll` | Automated salary slip generation, TDS/EPF/ESI compliance, bank disbursement |
| 10 | `recruitment` | **Recruitment & ATS** | 🟡 Soon | `recruitment.read`| Job requisitions, applicant pipeline, candidate scorecards, offer letter generator |
| 11 | `crm` | **CRM & Pipeline** | 🟡 Soon | `crm.viewAll` | Lead qualification stages, deal values, proposal builder with revision tracking |
| 12 | `travel_expense`| **Travel & Expense** | 🟡 Soon | `travel.read` | Client trip travel estimates, multi-currency expense claims, receipt uploads |
| 13 | `reports` | **Reports** | 🟡 Soon | `report.view` | Consolidated agency turnover, departmental cost analytics, custom CSV export |
| 14 | `support` | **Support Helpdesk** | 🟡 Soon | `support.read` | Internal ticketing system for IT, facilities, and HR queries with SLA escalation |
| 15 | `utilities` | **Utilities** | 🟡 Soon | `utility.read` | Meeting room bookings, official company policy handbook, contract templates |
| 16 | `configurations`| **Configurations** | 🟢 Live | `user.manage` | User management, password resets, dynamic RBAC permission keys, department CRUD |
| 17 | `meetings` | **Meetings** | 🟡 Soon | Public (Auth) | Studio syncs, sprint standups, Google Meet / Zoom links, room reservation |
| 18 | `finance` | **Finance** | 🟡 Soon | `finance.viewAll` | Client GST invoicing, vendor bills, P&L ledgers, and bank reconciliation |

---

## 💻 Day 5: Assets & Software Licenses Module Features

### 1. Data Models & Hardware Register
- **`AssetCategory`**: 13 standard categories (`Laptop`, `Desktop`, `Monitor`, `Mobile Phone`, `Tablet`, `Camera`, `Keyboard/Mouse`, `Headphones`, `Drawing Tablet`, `Software Licence`, `ID/Access Card`, `Furniture`, `Other`). Supports `customFields[{ label, type }]` (e.g. RAM, Processor, IMEI, Screen Size).
- **`Asset`**: Auto-incremented asset tags (`AST-0001` format), brand, model, unique serial number (sparse indexed), IMEI, purchase cost in integer paise, vendor, warranty expiry, condition (`new`, `good`, `fair`, `poor`), status (`available`, `assigned`, `under_repair`, `lost`, `retired`, `disposed`), current assignee reference, custom specs Map, photos, and QR sticker payload.
- **`AssetAssignment`**: Immutable custody history tracking assignee, issuing authority, issue date, condition at issue, return date, condition at return, return notes, and digital acknowledgement state.
- **`MaintenanceRecord`**: Repair/service ticketing tracking asset, ticket type (`repair`, `upgrade`, `maintenance`, `inspection`), issue description, vendor, cost in paise, ticket status (`open`, `in_progress`, `completed`), and downtime logs.
- **`SoftwareLicense`**: Enterprise licensing tracking software name, vendor, license type (`per_user`, `per_device`, `site`, `tier`), seat quota (`totalSeats`, `usedSeats`), renewal date, billing cycle, assigned users array, and AES-256 encrypted `licenseKey` at rest.
- **`AssetRequest`**: Self-service equipment requisition tracking employee, category, justification, needed-by date, workflow approval status (`pending`, `approved`, `rejected`, `fulfilled`, `cancelled`), and fulfilled asset reference.
- **`ExitClearance`**: Offboarding custody checklist tracking all hardware and software issued to an employee when they transition to `notice`, `resigned`, or `terminated`.

### 2. Business Rules & Custody Lifecycle
- **Exclusive Custody**: An asset can only be assigned to one employee at a time; must be in `available` status to assign.
- **Digital Handover Acknowledgement**: When equipment is assigned, the employee receives an in-app prompt on their Home dashboard and My Assets tab to review condition notes and formally acknowledge receipt.
- **Return Workflow**: When returned, asset status transitions back to `available` (or automatically to `under_repair` if condition at return is marked `poor`).
- **Two-Step Requisition & Fulfilment**: Employee requests equipment &rarr; manager reviews and approves &rarr; request lands in IT Fulfilment Queue &rarr; IT Admin assigns specific hardware tag and marks fulfilled.
- **Exit Clearance Enforcement**: Initiated automatically upon resignation or termination. The system **strictly blocks** marking exit clearance complete if any hardware item or software license is still pending return/revocation.
- **License Seat Tracking**: Auto-increments/decrements `usedSeats`. Prevents assigning seats beyond `totalSeats`.

### 3. Cryptographic Security & Financial Privacy
- **AES-256 License Key Encryption**: License keys are encrypted at rest using AES (`crypto-js`) with `ASSET_SECRET_KEY`. Keys are masked by default (`••••••••••••`).
- **Audit-Logged Key Reveal**: Users with `asset.viewSecrets` can reveal the plain key via `POST /api/v1/assets/licenses/:id/reveal-key`. Every key reveal is permanently logged in `AuditLog` with IP, timestamp, and user context.
- **Cost Privacy**: Hardware `purchaseCost` and maintenance `cost` are hidden from HR and employees unless the user explicitly possesses `asset.viewCost`.

### 4. QR Code & Label Generation
- **Printable Asset Sticker Card**: Every asset detail drawer features a live SVG/PNG QR code encoding the tag `AST-XXXX`, alongside asset specifications, company branding, and a print button formatted for standard thermal label printers.
- **Direct API QR Endpoint**: `GET /api/v1/assets/:id/qr` serves high-resolution QR PNGs directly for batch printing.

### 5. Scheduled Automations (node-cron)
- **Daily 9:00 AM IST Asset Health Audit**:
  - Alerts managers and IT Admin of hardware warranties expiring within 30 days.
  - Alerts managers of software license subscriptions renewing within 30 days.
  - Flags overdue hardware returns (past expected return date).
  - Flags unresolved maintenance tickets prolonged over 14 days.

### 6. CSV Bulk Import & Export
- **CSV Template Download**: `GET /api/v1/assets/template/csv` provides a pre-formatted template with standard headers (`name,category,brand,model,serialNumber,purchaseDate,purchaseCost,vendor,invoiceNumber,warrantyExpiry,condition,location,notes`).
- **Bulk Import Engine**: Upload CSV with real-time row-by-row validation, auto-generated tags, category name resolution, and detailed error feedback reporting row numbers and missing columns.
- **Full Inventory CSV Export**: `GET /api/v1/assets/export/csv` exports all fleet assets with current assignee names, condition, category, and masked costs based on permissions.

---

## 🔐 Complete Permission Keys

The system enforces permissions through `requirePermission(key)` middleware and dynamic client-side filtering:

- **Wildcard**: `*` (Full unrestricted master control)
- **Employee Master**: `employee.read`, `employee.create`, `employee.update`, `employee.delete`, `employee.status`, `employee.readSalary`, `employee.readStatutory`, `employee.readSelf`, `employee.updateSelf`
- **HR & Attendance**: `hr.access`, `attendance.read`, `attendance.record`, `attendance.manage`, `attendance.readSelf`
- **Leaves & Holidays**: `leave.apply`, `leave.approve`, `leave.manage`, `leave.readSelf`, `holiday.manage`
- **Approval Engine**: `approval.read`, `approval.act`, `approval.readSelf`
- **Clients**: `client.read`, `client.create`, `client.update`, `client.delete`
- **Projects**: `project.read`, `project.readOwn`, `project.create`, `project.update`, `project.delete`, `project.manageMembers`, `project.viewBudget`
- **Tasks**: `task.read`, `task.readOwn`, `task.create`, `task.update`, `task.delete`, `task.assign`, `task.comment`
- **Activity Tracker**: `activity.logOwn`, `activity.readOwn`, `activity.readTeam`, `activity.readAll`, `activity.approve`, `activity.editAll`, `activity.export`, `activity.viewCost`
- **Assets & Licensing**: `asset.read`, `asset.readOwn`, `asset.create`, `asset.update`, `asset.delete`, `asset.assign`, `asset.return`, `asset.maintain`, `asset.request`, `asset.approveRequest`, `license.read`, `license.manage`, `asset.viewSecrets`, `asset.viewCost`, `asset.export`
- **Broadcast & Celebrations**: `announcement.create`, `announcement.read`
- **Departments & Users**: `department.read`, `department.manage`, `user.manage`, `document.manage`, `dashboard.read`

---

## 👥 Seed Roles & Credentials

Default password for all seeded accounts: `ChangeMe@123`

| Role | Email | Name & Title | Access Level |
|---|---|---|---|
| **Super Admin** | `superadmin1@illusorydesignstudios.com` | Aarav Mohapatra (Founder & CEO) | Complete master access (`*`) |
| **Super Admin** | `superadmin2@illusorydesignstudios.com` | Rohan Patnaik (Co-Founder & CTO) | Complete master access (`*`) |
| **Super Admin** | `superadmin3@illusorydesignstudios.com` | Ananya Dash (Co-Founder & COO) | Complete master access (`*`) |
| **HR Manager** | `hr@illusorydesignstudios.com` | Sunita Jena (Head of People) | Full HRMS, HR Ops, Approvals, Asset read/requests (no secret keys or costs) |
| **IT Admin** | `itadmin@illusorydesignstudios.com` | Subrat Mohanty (IT Systems & Security) | Full Asset Register, Assign/Return, Maintenance, Licenses, Secrets & Exit Clearance |
| **Project Manager** | `pm@illusorydesignstudios.com` | Bikash Panda (Technical Project Lead) | Project management, task delegation, team timesheet approvals, asset request review |
| **Employee 1** | `employee1@illusorydesignstudios.com` | Debashis Tripathy (Senior UI/UX) | Own profile, check-in, assigned projects, my tasks, time logs, assigned assets & acknowledgement |
| **Employee 2..8** | `employee2..8@illusorydesignstudios.com` | Designers & Developers | Own self-service, check-in, assigned projects, my tasks, time logs, equipment requests |

---

## 🚀 Setup & Execution Guide

### 1. Configure Server Environment (`server/.env`)
```powershell
cd server
copy .env.example .env
```
Fill in your MongoDB Atlas URI, JWT secret, Cloudinary keys, and Asset encryption secret:
```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/illusory-erp
JWT_SECRET=your_32_character_secret_key_here
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
CLOUDINARY_CLOUD_NAME=your_name
CLOUDINARY_API_KEY=your_key
CLOUDINARY_API_SECRET=your_secret
ASSET_SECRET_KEY=illusory_studio_asset_encryption_secret_key_32_chars!
```

### 2. Configure Client Environment (`client/.env`)
```powershell
cd ../client
copy .env.example .env
```
Contains:
```env
# Enables quick-fill login buttons for easy local testing
VITE_SHOW_QUICK_LOGIN=true
```

### 3. Run the Monorepo
```powershell
# In terminal 1 (Backend API):
cd server
npm run dev

# In terminal 2 (Vite Frontend):
cd client
npm run dev

# Run Seed Script (Idempotent):
node server/src/seed/seed.js
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## 🧪 Day 5 Verification & Testing Checklist

1. **Asset Register & Custom Fields**:
   - Log in as **Super Admin** or **IT Admin** (`itadmin@illusorydesignstudios.com`).
   - Navigate to `/assets`. View the Overview KPI metrics and status distribution charts.
   - Click **Add Asset**. Select category `Laptop`. Notice dynamic custom fields (`RAM`, `Processor`, `Storage`) appear automatically. Fill in details and save.
   - Click on any asset to open the drilldown drawer. Verify specifications, custody history, and the printable QR sticker card.
2. **Assignment & Digital Acknowledgement**:
   - Assign an available monitor to **Employee 1** (`employee1@illusorydesignstudios.com`).
   - Log out and log in as **Employee 1**.
   - Check the **Home Dashboard**: Notice the yellow alert card *"Equipment Waiting for Your Acknowledgement"* for `AST-0006` (Apple MacBook Pro 16").
   - Click **Acknowledge Receipt**. Confirm that the status updates to accepted and the alert clears.
   - Open `/assets` &rarr; **My Assets** tab. Verify current assigned hardware, past history, and the **Report Issue** button.
3. **Equipment Requisition & IT Fulfilment Queue**:
   - As an Employee, click **Request Equipment**. Select a category and provide justification.
   - Submit request. Log in as **Project Manager** or **Super Admin** and approve the request in the Approval Engine.
   - Log in as **IT Admin** (`itadmin@illusorydesignstudios.com`).
   - Navigate to `/assets` &rarr; **Requests & To Fulfil** tab. Notice the approved request in the **To Fulfil** queue.
   - Click **Fulfil**. Select an available hardware tag from the dropdown and submit. Confirm asset is now assigned.
4. **Maintenance Lifecycle**:
   - Navigate to `/assets` &rarr; **Maintenance** tab.
   - Review active repair tickets for `AST-0028`, `AST-0029`, and `AST-0030`.
   - Update `AST-0028` ticket status to `completed`. Verify the asset returns to `available` status in the register.
5. **Software Licenses & Secret Key Decryption**:
   - Navigate to `/assets` &rarr; **Software Licenses** tab.
   - Verify 5 enterprise licenses (Figma, Adobe, Microsoft 365, GitHub, Slack) and seat utilization progress bars.
   - Notice the license key is masked (`••••••••••••`).
   - Click the eye icon next to Figma Enterprise. Confirm plain key is revealed.
   - In MongoDB / AuditLog, verify an audit entry `REVEAL_LICENSE_KEY` was recorded with user details and IP.
6. **Exit Clearance Guard**:
   - Go to **HRMS** (`/hrms`) &rarr; open an employee who has assigned hardware (e.g. Employee 1).
   - Change their status to `notice`.
   - Open their profile detail page &rarr; **Assets & Exit Clearance** tab.
   - Notice the pending checklist of unreturned items.
   - Click **Complete Exit Clearance**. Verify the system **strictly blocks** completion with an error listing the unreturned items.
   - Return all items, revoke software seats, and click **Complete Exit Clearance** again. Verify clearance succeeds.
7. **CSV Bulk Import & Export**:
   - In `/assets`, click **Export CSV**. Open the downloaded CSV and verify all 30 assets are exported with accurate status and serial numbers.
   - Click **Import CSV** &rarr; download sample CSV template &rarr; upload modified rows and verify real-time import summary and error reporting.


---

## 🕒 HRMS Attendance Suite & Leave Balance Settlement (Phases 1–4)

A complete, production-grade Attendance & Leave system built for Illusory Design Studios (Bhubaneswar, Odisha).

### 📋 Complete 10-Page Attendance Submenu
| # | Page Name | Route | Allowed Roles / Permissions | Key Capabilities |
|---|---|---|---|---|
| 1 | **Attendance Calendar** | `/hrms/attendance/calendar` | All Employees (Own) / HR & Admin (All) | Full visual calendar, punch drilldowns, OT/Late badges, Odisha holidays & week-offs |
| 2 | **Apply Log Regularization** | `/hrms/attendance/regularization` | All Employees (`attendance.record`) | Request missed check-in/out or break adjustments with mandatory reason |
| 3 | **Apply Leave** | `/hrms/attendance/leave` | All Employees (`leave.apply`) | Multi-day / half-day leave with live balance checks, attachments, & holiday skip |
| 4 | **Apply Remote Work** | `/hrms/attendance/remote-work` | All Employees (`attendance.remoteWork`) | Requisition WFH days with task plans; auto-credits 465 mins attendance on approval |
| 5 | **Apply Partial Day** | `/hrms/attendance/partial-day` | All Employees (`attendance.record`) | Late arrival or early departure passes (up to 2h per pass, max 3 per month) |
| 6 | **Apply Comp-Off Credits** | `/hrms/attendance/comp-off` | All Employees (`leave.apply`) | Requisition comp-off for working on week-off/holiday with automated biometric presence check |
| 7 | **Manage Logs** | `/hrms/attendance/manage-logs` | HR & Admin (`attendance.manage`) | Studio-wide daily punch editor, manual in/out adjustments, audit log trail |
| 8 | **Manage Bulk In/Out** | `/hrms/attendance/bulk-punch` | HR & Admin (`attendance.manage`) | Batch check-in/out across departments with preview and 1-click atomic undo |
| 9 | **Shift Roster** | `/hrms/attendance/roster` | HR & Admin (`attendance.manage`) / Managers | Monthly shift scheduling (General Studio Shift 10:00-18:45), shift assignment & swap |
| 10 | **Leave Balance Settlement** | `/hrms/attendance/settlement` | HR & Admin (`leave.settle`) | Annual year-end policy closing, carry forward / lapse / encash math, lock enforcement |
| + | **Attendance Reports** | `/hrms/attendance/reports` | HR & Admin (`reports.view`) / Managers (Team) | 10 executive registers (Late arrivals, Monthly Register, Overtime, Absentee, etc.) |

### 🧮 Settlement Calculation Engine
Balances are stored in **integer minutes** (never rounded in DB; displayed as days at 7.75 hrs = 465 mins/day):
- **Closing Balance**: `closing = opening + entitlement + carriedIn - taken - pending - encashed`
- **Carry Forward**: `carryForward = min(closing * forwardPercentage, maxCarryForward)`
- **Lapsed Balance**: `lapsed = closing - carryForward - encashed`
- **Actions**:
  - `Draft`: Saves editable overrides without affecting next year.
  - `Save With Settlement`: Atomically creates/updates opening balances for the subsequent policy year.
  - `Finalise`: Blocks further leave/regularization edits in the year; sets `attendanceLockedUpToDate`.
  - `Reopen`: Super Admin only; requires mandatory justification and validates no carry-in balances have been utilized.

---

### 🚀 BizCompass Cutover & Opening Balance Import Architecture

During final migration cutover from BizCompass to Illusory ERP:
1. **Opening Balances as Source of Truth**:
   - The **Opening Balance Import** (`POST /api/v1/attendance/settlement/import` or UI button **"Import Opening"** on Page 10) is the official mechanism for loading real-world balances at cutover.
   - Values extracted from BizCompass (Casual, Annual, Sick, Bereavement, Comp-Off) are imported with `openingDays` / `openingMinutes` and `takenDays` / `takenMinutes`.
   - On cutover, these verified historical values supersede or seed the computed entitlements for the open policy year (`PY-2026`).
2. **Strict Matching by Employee Code**:
   - The import matches employees strictly by their immutable `employeeCode` (`IDS-E24-EX002`, `IDS-E25-CR001`, `IDS-E2026-DE001`, `IDS-E26-GR002`, `IDS-E26-GR003`, `IDS-E26-CR003`, `IDS-E26-OP001`, `IDS-E26-MR001`, `IDS-E26-SBD001`).
   - If an employee code does not exist in the master database, the row is rejected during the two-pass dry-run validation.
3. **Configurable Entitlement Policies (Configurations > Leave Policy & Comparison)**:
   - `entitlementStart`:
     - `"joining"` (Default): Pro-rata calculated from employee's date of joining.
     - `"confirmation"`: Regular leave quotas (CL, AL, SL, BL) start only upon probation confirmation date; employees on probation receive only 1 Probation Leave.
   - `entitlementRounding`:
     - `"none"` (Default): Stored in integer minutes; displayed as exact decimals (e.g. 3.33d, 2.92d).
     - `"nearest_half"`: Stored in integer minutes; rounded to the nearest 0.5 day (e.g. 2.92d &rarr; 3.0d, 3.33d &rarr; 3.5d).
     - `"round_down_half"`: Floor rounding to the nearest 0.5 day.


---

## 🛡️ Official Attendance & Leave Rule Book Alignment & Go-Live Safety Switch

### 1. Day Status Calculation & Clock Cut-Off Precedence
Daily attendance status is evaluated strictly via punch presence and clock cut-off boundaries, eliminating the previous 465-minute threshold penalty:
- **Leaves before 18:00 IST** &rarr; `HALF_DAY` (mandatory minimum cutoff).
- **Leaves between 18:00 and 18:30 IST** &rarr; `LOG_OK` with `EARLY_EXIT` tracking chip.
- **Leaves 18:30 IST or later** &rarr; `LOG_OK` (clean full-day exit).
- **Late Arrival (e.g. In 10:20, Out 18:45)** &rarr; `LOG_OK` with `LATE (20m)` chip; handled **exclusively** by the monthly late-entry counter (never marks a day half-day by itself).
- **Undefined Patterns (e.g. In after 14:00 without approved leave)** &rarr; `LOG_ERROR` with `needsHrReview = true` (never an automatic deduction).

#### Precedence Hierarchy (Highest to Lowest):
1. **Approved Full-Day Leave**: Always overrides punches (`LEAVE` / `COMPANY_OUTSIDE_LEAVE`).
2. **Studio Holiday**: Punches set status to `WORKED_WEEK_OFF_OR_HOLIDAY` with `overtimeMinutes = 0`.
3. **Week-Off / Sunday**: Punches set status to `WORKED_WEEK_OFF_OR_HOLIDAY` with `overtimeMinutes = 0`.
4. **Approved Remote Work**: `REMOTE_WORK` (WFH credits 465 mins).
5. **Approved Half-Day Leave**: Evaluated with 14:00 (2:00 PM IST) cut-offs (`HALF_DAY` or `LEAVE` if cut-offs missed).
6. **Regular Working Day**: Clock cut-offs applied (18:00, 18:30, missing punches).
7. **No Punches**: `NOT_PA` (Not Present/Absent) or `UNAUTHORIZED_ABSENCE`.

### 2. Holiday and Week-Off Work (Zero Automatic Overtime)
- Automatic overtime credit has been removed for punches on Sundays and Studio Holidays.
- The day resolves to **"Worked on week-off or holiday"** (`WORKED_WEEK_OFF_OR_HOLIDAY`) with a visual `Comp-Off Request Needed` chip.
- Earning compensatory time requires submitting a formal Comp-Off Request (`/hrms/attendance/comp-off`), subject to approval.

### 3. Go-Live Master Safety Switch (`automationEnabled: false`)
- **Default State**: OFF (`false`). Displays yellow warning banner `"Automation is OFF (not live)"` across all Attendance screens and Policy Confirmation.
- **Protected Operations**: While OFF, all automated background crons, monthly accruals, missing clock-out auto-closures, EOD reconciliations, late penalty deductions, escalation notifications, and outbound SMTP emails are completely suspended.
- **Safety Toggle**: Restricted strictly to `super_admin` role, requiring explicit typed confirmation phrase `'ENABLE_AUTOMATION'`. All toggle events are permanently recorded in `AuditLog`.
- **Simulation Hub**: Allows HR & Super Admin to run safe dry-run preview simulations (`Monthly Accrual`, `Missing Clock-Out (19:00)`, `EOD Absenteeism (23:59)`, and `Late Penalties`) without altering any live database records.


---

## 🎯 HRMS Performance & Appraisal Master Module (`/hrms/performance`)

A confidential, multi-perspective performance evaluation and OKR goal management system built for Illusory Design Studios (Bhubaneswar, Odisha).

### 🏛️ Core Principles & Ethical Safeguards
1. **People Decisions, Never Algorithms**: Performance data informs and supports people decisions; it never makes them. No automated ratings, promotions, compensation increments, warnings, PIPs, or terminations occur without explicit human authorization.
2. **Confidentiality & Role Scoping**: Evaluator ratings and comments are strictly confidential and hidden from employees until HR formally publishes cycle outcomes. Internal manager/HR recommendation notes are strictly restricted to HR administrators and never visible to the reviewed employee.
3. **Privacy Protection Threshold**: Department rating charts enforce a mandatory minimum threshold ($\ge 3$ evaluated members). Groups smaller than 3 are suppressed to prevent exposing individual ratings.
4. **Official Policy Notice**: The module displays a mandatory notification: *"Review rating scales, weightings and consequences must follow the company's HR policy; confirm with HR."* Every unconfirmed default is badged as `unverified, confirm with HR`.
5. **Acknowledgement is Receipt, Not Agreement**: When acknowledging a review, employees can submit a formal response or choose "I Disagree" (`isDisputed: true`), which routes the evaluation to HR for review.
6. **Essential Account Email Whitelist**: Essential security notifications (`temporary_password`, `new_account`, `password_reset`, `login_security_alert`, `account_changed`) always dispatch via SMTP even when the Go-Live master automation switch is OFF.

### 🔑 14 Granular Performance Permissions
| Permission Key | Description | Granted Roles |
| :--- | :--- | :--- |
| `performance.viewOwn` | View personal reviews, self-evaluations, and goals | Employee, Manager, HR, Super Admin |
| `performance.reviewTeam` | Submit evaluations for direct reports | Manager, HR, Super Admin |
| `performance.viewTeam` | View performance progress of team members | Manager, HR, Super Admin |
| `performance.viewAll` | Access company-wide evaluation records | HR, Super Admin |
| `performance.cycle.manage` | Create, configure, start, and close review cycles | HR, Super Admin |
| `performance.template.manage` | Build, version, and edit evaluation templates | HR, Super Admin |
| `performance.calibrate` | Calibrate ratings with mandatory recorded reasons | HR, Super Admin |
| `performance.publish` | Formally release review outcomes to employees | HR, Super Admin |
| `performance.goal.manage` | Create and track personal and team OKR goals | Employee, Manager, HR, Super Admin |
| `performance.goal.approve` | Approve goal requisitions in the Approval Engine | Manager, HR, Super Admin |
| `performance.feedback.give` | Give public kudos or private constructive feedback | Employee, Manager, HR, Super Admin |
| `performance.feedback.viewAggregate` | View aggregated 360-degree feedback summaries | Manager, HR, Super Admin |
| `performance.export` | Export evaluation data with confidential audit watermark | HR, Super Admin |
| `performance.configure` | Configure global rating scales and retention settings | Super Admin |

### 🔗 Cross-Module Integrations
- **Warnings & PIP**: HR can click *"Recommend PIP"* from any review to create a **DRAFT PIP** in the Warnings module prefilled with review feedback. Nothing starts automatically.
- **Official Letters**: Pre-seeded sample letter templates for Salary Increment (`SAMPLE_INCREMENT`), Promotion (`SAMPLE_PROMOTION`), and Appraisal Summary (`SAMPLE_APPRAISAL_SUMMARY`).
- **Approval Engine**: Goal requisitions integrate seamlessly with the universal approval registry (`type: 'goal'`).
- **Employee Master**: The Employee Detail page features a dedicated **Performance** tab displaying historical published reviews.

---

## 🔐 First Login, Persistent Sessions & Responsive Employee Home

### 1. Mandatory First Login Password Change Guard
- **Strict Server-Side Enforcement**: Users with `mustChangePassword: true` receive HTTP `403` with `{ code: 'PASSWORD_CHANGE_REQUIRED' }` on all backend API routes except `/change-password`, `/auth/me`, `/auth/logout`, and `/health`.
- **Password Complexity Rules**: Minimum 10 characters, at least 1 uppercase letter (`A-Z`), 1 lowercase letter (`a-z`), 1 numeric digit (`0-9`), and 1 special symbol (`!@#$%^&*...`).
- **Reuse Prevention**: Cannot match the temporary password, the user's official email, or any of the user's last 5 passwords (stored securely as bcrypt hashes in `user.passwordHistory`).
- **Temporary Password Expiry**: Temporary passwords expire after 7 days (`tempPasswordExpiresAt`). Expired temporary passwords are blocked with `TEMP_PASSWORD_EXPIRED`, requiring HR reset.
- **Post-Change Lifecycle**: Clears `mustChangePassword`, records `passwordChangedAt`, immediately revokes all other active sessions, dispatches an essential security alert email (`account_changed`, sent even if automation is OFF), logs to `AuditLog`, and redirects the user to Home.

### 2. Dual-Token Persistent Sessions & Sliding Inactivity Expiry
- **Token Architecture**: Short-lived access token (15 minutes) paired with a rotating refresh token stored exclusively in an `httpOnly`, `secure`, `sameSite: 'lax'` cookie. Zero tokens are stored in `localStorage` or `sessionStorage`.
- **MongoDB Session Model (`Session`)**: Tracks `user`, `refreshTokenHash` (SHA-256 hash), `familyId`, `deviceLabel` (e.g. *Chrome on Windows*, *Safari on iOS*), `ip`, `userAgent`, `lastUsedAt`, `expiresAt`, `revokedAt`, and `replacedBy`.
- **Sliding Inactivity Expiry**:
  - `employee` / other roles: Default 30 days of inactivity.
  - `super_admin` and `hr`: Default 7 days of inactivity.
  - Background silent refresh automatically refreshes tokens on activity without interrupting the user.
- **Refresh Token Rotation & Reuse Detection**: Every refresh generates a new rotating refresh token and marks the previous token rotated. If a previously rotated token is ever replayed (token reuse/theft attempt), the entire session family (`familyId`) is immediately revoked, logging out all sessions and forcing re-login.
- **Session Management**: "Active Sessions & Connected Devices" in My Profile displays all devices and active timestamps, with single-device revocation and "Sign Out All Other Devices".
- **Re-Authentication Middleware (`requireReAuth`)**: Sensitive actions (revealing bank/statutory numbers, changing passwords, exporting confidential audits) require re-entering the password, issuing a temporary 10-minute reauth token.

### 3. Responsive Employee Home & Top Attendance Card
- **Fully Responsive Layout**: Built with mobile-first CSS supporting viewport widths 360px, 390px, 768px, 1024px, and 1440px.
- **Mobile Bottom Navigation Bar**: Fixed bottom navigation bar (<768px) with accessible $\ge 44$px touch targets for **Home**, **Tasks**, **Leave**, **Approvals**, and **Profile**.
- **Role-Aware Landing**: Employees and HR land on Home with the Attendance card placed prominently at the top (<1024px) with $\ge 48$px mobile-friendly punch buttons. Super Admins land on the Admin Overview without the Clock In widget (`employment.attendanceTracked: false`).
- **Resilient Live Server Clock**: Timer resyncs on window focus (`focus`) and phone wake (`visibilitychange`). Displays official studio policy: *"Total policy hours: 07 hr 45 min"*.
- **Early Exit Warning Modal**: Confirmations when clocking out before policy hours (<6:45 PM early exit alert / <6:00 PM half-day warning).

### 4. Clock-In Intent & Late Reason Popup (IST 10:01 AM+)
- **Cutoff Rules**:
  - `09:45 AM` to `10:00:59 AM IST`: Clock-in succeeds immediately as on-time.
  - `10:01:00 AM IST onwards`: Clock-in evaluates against holidays, week-offs, approved leaves, and approved remote work. If unexcused, returns `409 Conflict` with `{ code: 'LATE_REASON_REQUIRED', data: { intentId, lateMinutes, reasons } }`.
- **10-Minute Ephemeral Intent (`ClockInIntent`)**: Stores the frozen timestamp of the employee's initial punch button press in MongoDB with a 10-minute TTL index (`{ expires: 0 }`).
- **Two-Step Responsive Popup**:
  - Desktop: Centered modal; Mobile: Bottom sheet drawer.
  - Step 1: 8 pre-seeded reason categories (*Transport breakdown*, *Health issue / Doctor*, *Family emergency*, *Heavy weather*, *Power / Internet outage*, *Personal commitment*, *Client / Studio visit*, *Other*).
  - Step 2: 300-character explanation box (mandatory for *Other*).
- **Frozen Timestamp Preservation**: Submitting the late reason creates the `AttendanceLog` using the frozen timestamp of the initial button press, ensuring the employee is not further penalized for time spent completing the modal.
- **Notice on 2nd Monthly Late Entry**: Displays a supportive studio advisory alerting the employee when this is their second late clock-in for the current calendar month.

---

## 🛡️ Central Visibility System & Privacy Architecture

Illusory ERP uses one centralized policy engine ([`visibility.service.js`](server/src/services/visibility.service.js)) across every module (attendance, breaks, leave, tasks, projects, timesheets, dashboards, profiles, documents, requests, warnings, performance, reports, search, notifications, org chart, and exports). Roles continue to control what **actions** a user can perform, while the visibility engine decides **whose data** they can see.

### Visibility Matrix (Source of Truth)

| Subject \ Viewer | Super Admin | HR | Manager | Employee | Outsider |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Self** | Full access | Full access | Full access | Full access | `403` Denied |
| **Direct / Indirect Report** | Full access | Full non-sensitive HR access *(no payroll approval/security)* | Attendance, breaks, leave, WFH, shared tasks/projects, timesheets, goals, 1:1s, approvals *(no salary, bank/statutory, documents, HR warnings)*; indirect controlled by `managerSeesIndirect` | Public card + shared project tasks/roles only (`403` on attendance/leave/private) | `403` Denied |
| **Other Team / Regular Staff** | Full access | Full non-sensitive HR access | Public card + shared project tasks only (`403` elsewhere) | Public card + shared project tasks only (`403` elsewhere) | `403` Denied |
| **Super Admin / `isProtected`** | Full access *(View-As requires reason; sensitive fields audited)* | **404 Hidden** across attendance, breaks, leave, tasks, projects, timesheets, docs, warnings, perf, dashboards, search, exports, audit, notifications *(Org Chart shows name + designation card only)* | **404 Hidden** everywhere *(except Org Chart card & tasks directly assigned/mentioned)* | **404 Hidden** everywhere *(except Org Chart card & tasks directly assigned/mentioned)* | `404` Hidden |

### Collections & Indexes Added
- **`VisibilitySettings`** (`visibilitysettings`): Stores `managerSeesIndirect`, `showAvailabilityStatus`, `publicCardFields`, `minAggregateGroupSize` (`>= 3`), and legal/employee notices. Index: `key` (unique).
- **`ManagerHierarchy`** (`managerhierarchies`): Precomputed loop-safe direct/indirect report tree + protection flags invalidated automatically on manager, status, or role changes. Indexes: `employee` (unique), `reportingManager`, `roleKey`, `isProtectedSubject`, `directReports`, `allReports`.
- **`AccessLog`** (`accesslogs`): Records every Super Admin profile view, Live Activity view, View-As session, and sensitive-field reveal. Indexes: `{ subject: 1, createdAt: -1 }`, `{ viewer: 1, createdAt: -1 }`, `{ createdAt: -1 }`, `{ subject: 1, isSensitiveReveal: 1, createdAt: -1 }`.
- **`ViewAsSession`** (`viewassessions`): Tracks read-only impersonation sessions (`X-View-As-Session`). Indexes: `adminUser`, `targetUser`, `isActive`, `expiresAt`.
- **Schema Additions**: `Employee.isProtected` (indexed, default `true` for Super Admins) and `User.privacyNoticeAcceptedAt`.

---

## 🛠️ Employee Self-Service Modules: Support, Utilities & Meetings

### 1. Support Helpdesk (`/support`)
- **Ticket Model (`SupportTicket`)**: Atomic series `IDS/TKT/<yy>/<0001>`, category-based team routing (`HR query` / `Attendance` / `Leave` / `Payroll` / `Policy` -> `hr`; `IT or access` / `Software or tools` / `Assets` -> `it_admin`; Super Admin tickets -> `super_admin`), confidential ticket support, SLA due calculation (`calculateSlaDueDate`) with studio working hours (`10:00–18:45 IST`) & active Odisha holidays, satisfaction rating (`1..5`), 7-day reopen window, internal agent notes hidden from employees, and rate-limited ticket creation (`25 / 15min`).
- **Permissions**: `ticket.create`, `ticket.viewOwn`, `ticket.viewTeam`, `ticket.viewAll`, `ticket.manage`, `ticket.assign`, `ticket.configure`, `kb.manage`.

### 2. Utilities (`/utilities`)
- **Announcements**: Rich-text sanitized posts with `all`, `department`, `role`, and `selected` targeting, pinned flags, expiry dates, Cloudinary attachments, unread menu counter, optional acknowledgements, and **HR/Super-Admin-only read receipts**.
- **Document Library**: Role & department scoped folders/files with versioning and short-lived HMAC-SHA256 signed download tokens (`POST /api/v1/utilities/documents/:id/signed-url` -> `GET /download?token=...`).
- **Policy Hub**: Versioned policies (`CompanyPolicy`) with employee acknowledgement tracking (`"I have read and understood"`), HR completion report, and pending-acknowledgement reminders gated behind `AttendancePolicy.automationEnabled`. Includes sample placeholder *"Attendance and Leave Rule Book"* for HR to replace with the signed file.
- **Calendar, FAQs & Directory**: Combined Holidays + Company Calendar + Day/Month-only Birthdays/Work Anniversaries, searchable FAQs + Quick Links, and visibility-scoped Public Card Directory (`/api/v1/utilities/directory`).
- **Permissions**: `utilities.view`, `announcement.manage`, `document.manage`, `policy.manage`, `policy.acknowledge`, `calendar.manage`, `faq.manage`.

### 3. Meetings & Rooms (`/meetings`)
- **Meetings (`Meeting`, `MeetingRoom`)**: IST scheduling stored in UTC, recurrence (`none`, `daily`, `weekly`, `monthly`), room double-booking clash detection (`409 Conflict`), optional Approval Engine room workflow (`type: 'meeting_room'`), privacy-preserving Free-Slot Finder (`GET /api/v1/meetings/free-slots` exposes only `'busy'`, never reasons), attendee RSVP (`accepted`, `declined`, `proposed`), project links, minutes, and one-click Action Item to Project Task conversion.
- **Permissions**: `meeting.create`, `meeting.viewOwn`, `meeting.viewAll`, `room.manage`, `room.book`.

### URL & Role Access Table
| Route / Path | Employee | Manager | HR | IT Admin | Super Admin |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/support` | Own tickets + Raise + KB | Own tickets + Team view (`ticket.viewTeam`) + KB | Full non-SA Queue + Conf. HR + Settings + Reports | Non-conf IT Queue + KB | Everything incl. SA Tickets |
| `/utilities/*` | Permitted Announcements, Docs, Policy Ack, Calendar, FAQs, Directory | Same + Team view | Full Create/Manage Announcements (w/ receipts), Docs, Policies (w/ reports), Calendar, FAQs | Permitted Docs + Utilities | Everything |
| `/meetings` | My Meetings Calendar + Rooms + Busy Slots + RSVP + Action->Task | Same | Same + Room Manage | Same | All Studio Meetings (`meeting.viewAll`) + Room Manage |
| `/notifications` | Own Notifications | Own Notifications | Own Notifications | Own Notifications | Own Notifications |

---

## 📈 CRM Module (Phase 1: Core Backend & Visibility)

### Overview
- **Roles & Visibility**:
  - **Super Admin**: Full access to all leads, accounts, contacts, deals, activities, settings, and protected records.
  - **Sales (`sales` role)**: Sees and works only on **own** and explicitly `sharedWith` CRM records (`crm.view`, `crm.lead.*`, `crm.deal.*`, `crm.contact.*`, `crm.account.*`, `crm.activity.*`, `crm.viewValue`).
  - **Managers (`project_manager`)**: Sees reporting team's CRM records via `visibility.service.js` (`crm.viewTeam`).
  - **HR & Non-Sales Employees**: `403 Forbidden` on `/api/v1/crm/*`.
  - **Super Admin Protection**: Super Admin-owned CRM records have `isProtected: true` and return `404` to non-Super Admins.
- **Core Collections**:
  - `CrmLead` (`IDS/LD/<yy>/<0001>` atomic, UTM/campaign, `serviceInterest`, integer paise budget, rule-based score hint, duplicate detection & merge, rule/round-robin assignment, mandatory-reason reassignment with `AuditLog`).
  - `Client` (reused & extended with `prospect`/`active`/`past`/`inactive` status, `gstin`, AES-encrypted `panEncrypted` + `panMasked`, billing/shipping addresses, `owner`, `isProtected`).
  - `CrmContact` (decision maker, WhatsApp, preferred channel, linked to `Client`).
  - `CrmDeal` (`IDS/DL/<yy>/<0001>` atomic, integer paise `valuePaise`, `stageHistory` with duration tracking, `Won` -> optional `Project` creation + `Client` activation).
  - `CrmActivity` (calls, emails, meetings with optional linked `Meeting` creation, Cloudinary attachments, follow-up reminder preview/dispatch gated behind `AttendancePolicy.automationEnabled`).
- **Permissions**: `crm.view`, `crm.viewTeam`, `crm.viewAll`, `crm.lead.create`, `crm.lead.update`, `crm.lead.delete`, `crm.lead.assign`, `crm.deal.create`, `crm.deal.update`, `crm.deal.delete`, `crm.contact.create`, `crm.contact.update`, `crm.contact.delete`, `crm.account.create`, `crm.account.update`, `crm.account.delete`, `crm.activity.create`, `crm.activity.update`, `crm.activity.delete`, `crm.quote.create`, `crm.quote.approve`, `crm.quote.send`, `crm.import`, `crm.export`, `crm.configure`, `crm.report.view`, `crm.forecast.view`, `crm.viewValue`.

---

## 🧩 Project Module Rebuild (Tasks, Issues, Releases, Config & Dashboards)

- **Second-Level Project Menu**: `Project Dashboard` (`/projects/dashboard`, managers & Super Admin), `Tasks` (`/tasks`), `Issue` (`/projects/issues`), `Meetings` (`/meetings`), `Project Release` (`/projects/releases`), `Projects Setup` (`/projects`), `Project Config` (`/projects/config`), and `My Timesheet` (`/timesheets`).
- **Workflows & Modes**: `ProjectWorkflow` seeds 3 SAMPLE workflows (`Development`, `Design`, `Marketing`) with status columns, WIP limits, and transition role rules. Projects support `free` and `strict` modes.
- **Tasks & Issues**: Workflow-driven Kanban Board (collapsible `UnAssigned` strip, horizontal scroll hint, drag-and-drop with workflow checks, quick add, original empty SVG) + Table/List views; `ProjectIssue` (`ISS-0001`) with Table/Kanban toggle, column chooser, comments, and single-active `ActiveTimer` -> `TimeEntry` integration.
- **Project Release & 21 Test Scenarios**: `ProjectRelease` with semantic versioning, `TestScenario` checklist (21 seeded default scenarios protected against deletion), QA verification (`release.qa`), and manager sign-off (`release.approve`, self-approval blocked) routed through `ApprovalRequest` (`type: 'release'`).
- **Permissions**: `project.viewOwn`, `project.viewTeam`, `project.viewAll`, `project.configure`, `project.viewBudget`, `task.move`, `task.timer`, `issue.read`, `issue.create`, `issue.update`, `issue.delete`, `issue.assign`, `issue.timer`, `release.read`, `release.create`, `release.qa`, `release.approve`, `testscenario.read`, `testscenario.manage`.




