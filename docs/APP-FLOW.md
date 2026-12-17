# Illusory ERP — App Flow & Navigation Logic

## 1. Authentication Flow
1. User opens `/login` → enters official email + password.
2. If `mustChangePassword: true`, redirected to **Mandatory Password Setup** (`/change-password` allowed even if temp password expired).
3. On first login, user acknowledges the **Work Visibility & Privacy Notice**.
4. Redirected to role-appropriate Home (`/`).

## 2. Top Bar Navigation (Role-Driven)
- **Employee**: `Home` | `Tasks` | `Meeting(s)`
- **Manager**: `Home` | `Tasks` | `Meeting(s)` | `Approvals`
- **HR / Super Admin**: `Home` | `HR` | `Tasks` | `Reports` | `Approvals` | `Meeting(s)` | `Employees` (`/hrms/employees`)

## 3. Left Sidebar Modules
- **Home** (`/`): Greeting banner, default widgets, Attendance Card (Clock In / Break In / Break Out / Clock Out).
- **People & HR**: My Profile, HRMS Dashboard, Attendance Calendar (`/hrms/attendance/calendar`), Apply Leave, Regularization, Remote Work, Letters, Warnings/PIP, Performance, Company Directory (`/utilities/directory`), Manage Logs (`/hrms/attendance/manage-logs`).
- **Project**: Tasks, Issues, Meetings, Project Approvals/Releases, Project Setup, Project Config, Timesheets (`/timesheets`).
- **Support**, **Utilities**, **Configurations** (Super Admin: Roles, Menu Access, Access Delegation, Automation Switch).
