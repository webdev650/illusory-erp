# Illusory ERP — Incident Response

## 1. Detection
- Monitor `AuthEvent` (failed logins/lockouts), `AccessLog` (sensitive reveals), `AuditLog` (exports, role/grant changes), and Render/Vercel logs.

## 2. Immediate Containment
1. **Compromised Account**: Deactivate user (`isActive: false`), revoke all sessions (`POST /api/v1/auth/logout-all` or delete `Session` docs), and revoke any active `AccessGrant`s.
2. **Leaked Secret**: Rotate the secret immediately in Render/Vercel/Atlas (`JWT_SECRET`, `MONGODB_URI`, `CLOUDINARY_API_SECRET`, `SMTP_PASS`).
3. **Unauthorized Delegation**: Click **Revoke now** in **Configurations → Access Delegation** or **I'm back** to end active grants immediately.

## 3. Recovery & Post-Incident
- Follow **[BACKUP_AND_RECOVERY_RUNBOOK.md](./BACKUP_AND_RECOVERY_RUNBOOK.md)** to restore MongoDB Atlas snapshots if data integrity is affected.
- Record root cause, timeline, and corrective actions in an incident log.
