# Illusory ERP — Data Model & Architecture

## 1. System Overview
Illusory ERP is a MongoDB-backed (Mongoose) ERP for **Illusory Design Studios Pvt. Ltd.** covering HR/People, Attendance, Leave, Approvals, Projects & Tasks, Support, Utilities, Meetings, Letters, Warnings & PIP, Performance, Assets, CRM, Payroll, and Settings/Audit.

## 2. Collections by Module
- **Auth & Security**: `User` (login account), `Role` (RBAC permission keys), `Session` (refresh/session lifecycle), `AuthEvent` (login success/failure, 365d TTL), `AuthSettings` (lockout/expiry/idle policy), `PasswordResetToken` (reset/OTP tokens), `ViewAsSession` (Super Admin view-as audit), `AccessGrant` (time-bound delegated access), `GrantActionLog` (actions taken under a grant).
- **Employees & Org**: `Employee` (core profile, personal, employment, encrypted/masked sensitive fields), `SafetyInfo` (optional AES-256-GCM encrypted personal safety/health info, 1 per employee), `Department`, `Designation`, `ManagerHierarchy` (cached reporting line), `ExitClearance`, `EmployeeSalary`, `SalaryStructure`, `PayrollRun`.
- **Attendance**: `Attendance` (daily summary), `AttendanceLog` (every punch: `in`, `out`, `break_in`, `break_out`), `AttendancePolicy` (Rule Book settings & `automationEnabled`), `AttendanceRegularization`, `ClockInIntent` (delayed late popup), `LateReasonOption`, `LatePenaltyRecord`, `Shift`, `ShiftAssignment`, `RosterChangeHistory`, `BulkAction`, `CriticalDate`, `ActiveTimer`, `TimeEntry`, `Timesheet`.
- **Leave**: `LeaveType`, `LeaveBalance`, `LeaveLedger` (credit/debit audit), `LeavePolicyYear`, `LeaveRequest`, `CompOffCredit` (30-day FIFO), `CompOffRequest`, `PartialDayRequest`, `RemoteWorkRequest`, `Holiday`, `SettlementAudit`.
- **Approvals**: `ApprovalRequest` (multi-step approval instances), `WorkflowConfig` (approval step definitions), `Delegation` (temporary approver delegation).
- **Projects & Tasks**: `Project`, `ProjectConfig`, `ProjectWorkflow`, `ProjectIssue`, `ProjectRelease`, `Task`, `TaskComment`, `TaskActivity`, `TestScenario`.
- **Support**: `SupportTicket` (`IDS/TKT/<yy>/<0001>`), `SupportSettings`, `KnowledgeArticle`.
- **Utilities**: `Announcement` (audience & read receipts), `LibraryFolder`, `LibraryDocument`, `CompanyPolicy`, `CompanyFaq`, `QuickLink`, `MoodCheckin`.
- **Meetings**: `Meeting`, `MeetingRoom`.
- **Letters, Warnings & Performance**: `LetterTemplate`, `LetterCounter`, `IssuedLetter`, `Warning`, `Goal`, `OneOnOne`, `PeerFeedback`, `PerformanceFeedback`, `PerformanceReview`, `PerformanceSettings`, `ReviewCycle`, `ReviewTemplate`.
- **Assets**: `Asset`, `AssetCategory`, `AssetAssignment`, `AssetRequest`, `MaintenanceRecord`, `SoftwareLicense`.
- **CRM**: `Client` (Account), `CrmContact`, `CrmLead` (`IDS/LD/<yy>/<0001>`), `CrmDeal`, `CrmActivity`, `CrmSettings`.
- **Settings, Notifications & Audit**: `AuditLog`, `AccessLog`, `Notification`, `NotificationPreference`, `MenuConfig`, `VisibilitySettings`, `BannerGreeting`, `UserPreference`, `Counter`.

## 3. Overview ER Diagram
```mermaid
erDiagram
  User ||--o| Employee : "links to"
  User }o--|| Role : "has"
  User ||--o{ Session : "opens"
  User ||--o{ AuthEvent : "logs"
  Employee ||--o{ Attendance : "daily summary"
  Employee ||--o{ AttendanceLog : "punches"
  Employee ||--o{ LeaveBalance : "holds"
  Employee ||--o{ LeaveRequest : "submits"
  Employee ||--o{ Task : "assigned"
  Project ||--o{ Task : "contains"
  Project ||--o{ ProjectIssue : "tracks"
  Client ||--o{ CrmContact : "has"
  Client ||--o{ CrmDeal : "has"
```

### Design Choices (References vs Embedded)
- **References (`ObjectId`)**: Used for high-growth or cross-module entities (`AttendanceLog` -> `Employee`, `Task` -> `Project`, `Session` -> `User`) to avoid 16 MB document limits and allow independent querying.
- **Embedded Subdocuments**: Used for tightly coupled, bounded data (`Attendance.breaks`, `Employee.personal` / `employment` / `bankDetails`, `SupportTicket.comments`).

## 4. Key Business Rules in Data
- **One clock-in per day**: `Attendance` enforces one daily record per `(employee, date)` in IST; `AttendanceLog` records each individual punch.
- **Comp-Off FIFO**: `CompOffCredit` records expire after 30 days and are consumed oldest-first.
- **Soft Delete**: Employees and core records use `status: 'inactive'` / `isActive: false` rather than hard deletion so historical attendance, leave, and audit logs remain intact.
- **Employee Code Uniqueness**: `Employee.employeeId` is unique; the 9 real employee codes (e.g. `IDS-E26-GR002`) are preserved.
- **Dates**: Stored in UTC in MongoDB; displayed in `Asia/Kolkata` (IST).

## 5. Data Classification & Protection
| Sensitivity | Entities & Fields | Protection |
|---|---|---|
| **Restricted (PII / Financial)** | `Employee` (`aadhaar`, `pan`, `bankDetails`, `uan`), `EmployeeSalary`, `PayrollRun`, `SalaryStructure` | Masked by default; reveal requires permission + reason + password re-auth and is logged in `AuditLog` / `AccessLog`. |
| **Confidential (HR / Disciplinary)** | `Warning`, `PerformanceReview`, `ExitClearance`, `SupportTicket` (`isConfidential`, `internalNotes`) | Scoped by `visibility.service.js`; internal notes hidden from employees. |
| **Security / Auth** | `User.passwordHash`, `Session.refreshTokenHash`, `PasswordResetToken` | Bcrypt / SHA-256 hashed; never returned in API responses or logs. |
