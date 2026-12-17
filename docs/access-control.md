# Illusory ERP — Access Control

For the full collection-by-collection matrix and row-level enforcement rules, see **[ACCESS-POLICIES.md](./ACCESS-POLICIES.md)**.

## Summary of Roles
- **Super Admin**: Full access to all modules, configurations, security settings, and `AccessGrant` delegation. Own records are hidden from HR, Managers, and Employees.
- **HR**: Manages all non-Super-Admin employees, attendance, leave, letters, warnings, and utilities. Cannot access Super Admin data, `SafetyInfo` (returns `404`), or role/security settings.
- **Manager**: Scoped to direct/indirect reports (`managerSeesIndirect`) for attendance, leave approvals, and team tasks.
- **Employee**: Full access to own profile, attendance, leave, payslips, tickets, and `SafetyInfo`. Sees only the public card for colleagues.
- **Access Delegation**: Time-bound `AccessGrant` evaluated per request (`rolePermissions + activeGrants`), excluding hard-deny permissions and ending automatically on expiry or grantor return.
