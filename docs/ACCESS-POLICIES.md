# Illusory ERP — Access Policies (MongoDB Row-Level Security Equivalent)

## 1. How Access Is Enforced
MongoDB has no built-in row-level security. Illusory ERP enforces access in four layers:
1. **Authentication (`requireAuth`)**: Verifies HttpOnly JWT cookie / Bearer token and active `Session`.
2. **Route-Level RBAC (`requirePermission`)**: Checks `Role` permission keys before controller execution.
3. **Central Visibility Engine (`server/src/services/visibility.service.js`)**:
   - `canView(viewer, subject, resource, action)` -> allow/deny with reason.
   - `applySubjectFilter(viewer, resource, baseQuery)` -> injects MongoDB query filters into list endpoints.
   - `projectRecord(viewer, subject, record)` -> strips disallowed fields.
   - **Super Admin Protection**: Super Admin records, attendance, sessions, and deals are hidden from HR, Managers, and Employees beyond the public card.
4. **Field-Level Masking & Sensitive Flows**: Aadhaar, PAN, bank, UAN, and salary are masked by default; reveal requires permission + reason + password re-auth and is logged in `AuditLog` / `AccessLog`.

## 2. Sensitive Access Flows
- **Reveal with Reason**: Logged to `AuditLog` / `AccessLog` with actor, target, and reason.
- **Exports**: Audited (`EXPORT_*` in `AuditLog`) with filters and row count; Excel exports include exporter watermark.
- **View-As**: Super Admin `ViewAsSession` is read-only and audit-logged.
- **Signed Download Links**: Document library and attachments use short-lived signed URLs.

## 3. How to Add a New Collection Safely
1. Add Mongoose model in `server/src/models/`.
2. Run `npm run docs:schema` to update `docs/SCHEMA.md`.
3. Add `requirePermission(...)` on every non-self-service route.
4. Use `applySubjectFilter` / `canView` from `visibility.service.js`.
5. Mask sensitive fields, log exports/reveals to `AuditLog`, and add this collection to the matrix below.

## 4. Collection Access Matrix
| Collection / Model | Super Admin | HR | Manager | Employee | Public |
|---|---|---|---|---|---|
| `User`, `Role`, `Session`, `AuthEvent`, `AuthSettings`, `PasswordResetToken`, `ViewAsSession`, `MenuConfig`, `VisibilitySettings` | All | Non-SA / Own | Own | Own | Login/Reset only |
| `Employee`, `Department`, `Designation`, `ManagerHierarchy`, `ExitClearance` | All | All non-SA | Team | Own + Public Card | None |
| `SafetyInfo` | Reveal w/ reason + password (own SA only) | None (404) | Emergency card only if enabled (404 else) | Own CRUD + AccessLog | None |
| `EmployeeSalary`, `SalaryStructure`, `PayrollRun` | All | Authorized only | None | Own payslip | None |
| `Attendance`, `AttendanceLog`, `AttendancePolicy`, `AttendanceRegularization`, `ClockInIntent`, `LateReasonOption`, `LatePenaltyRecord`, `Shift`, `ShiftAssignment`, `RosterChangeHistory`, `BulkAction`, `CriticalDate`, `ActiveTimer`, `TimeEntry`, `Timesheet` | All | All non-SA | Team | Own | None |
| `LeaveType`, `LeaveBalance`, `LeaveLedger`, `LeavePolicyYear`, `LeaveRequest`, `CompOffCredit`, `CompOffRequest`, `PartialDayRequest`, `RemoteWorkRequest`, `Holiday`, `SettlementAudit` | All | All non-SA | Team | Own | None |
| `ApprovalRequest`, `WorkflowConfig`, `Delegation` | All | Non-SA | Team | Own | None |
| `Project`, `ProjectConfig`, `ProjectWorkflow`, `ProjectIssue`, `ProjectRelease`, `Task`, `TaskComment`, `TaskActivity`, `TestScenario` | All | Read-only non-SA | Team / Managed | Assigned / Member | None |
| `SupportTicket`, `SupportSettings`, `KnowledgeArticle` | All | Non-SA / Confidential | Own | Own (no internal notes) | None |
| `Announcement`, `LibraryFolder`, `LibraryDocument`, `CompanyPolicy`, `CompanyFaq`, `QuickLink`, `MoodCheckin`, `BannerGreeting` | All | Manage | Read | Read permitted | None |
| `Meeting`, `MeetingRoom` | All | Non-SA | Team / Invited | Invited / Own | None |
| `LetterTemplate`, `LetterCounter`, `IssuedLetter`, `Warning`, `Goal`, `OneOnOne`, `PeerFeedback`, `PerformanceFeedback`, `PerformanceReview`, `PerformanceSettings`, `ReviewCycle`, `ReviewTemplate` | All | All non-SA | Team | Own | None |
| `Asset`, `AssetCategory`, `AssetAssignment`, `AssetRequest`, `MaintenanceRecord`, `SoftwareLicense` | All | Manage | Team | Own assigned | None |
| `Client`, `CrmContact`, `CrmLead`, `CrmDeal`, `CrmActivity`, `CrmSettings` | All | None (403) | Team | Own / Referral | Public lead form |
| `AuditLog`, `AccessLog`, `Notification`, `NotificationPreference`, `UserPreference`, `Counter` | All | Scoped non-SA | Own | Own | None |
| `AccessGrant`, `GrantActionLog` | Real Super Admin only | None (403) | None (403) | Own active grants banner (`/delegations/my`) | None |
