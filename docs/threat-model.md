# Illusory ERP — Threat Model

## 1. Assets to Protect
- Employee PII & statutory/financial data (Aadhaar, PAN, bank details, UAN, salary).
- Private health/safety data (`SafetyInfo`).
- Authentication credentials, sessions, and audit logs (`AuditLog`, `AccessLog`).
- Super Admin operational & business data.

## 2. Key Threats & Mitigations
| Threat | Mitigation |
|---|---|
| **Unauthorized Data Access (IDOR / Privilege Escalation)** | `requireAuth` + `requirePermission` + `visibility.service.js` (`applySubjectFilter`, `canView`) on every endpoint; Super Admin records hidden from HR/Managers/Employees. |
| **Brute-Force / Credential Stuffing** | 5-attempt 15-min account lockout, IP rate limiting (`authLimiter`), uniform 401 responses & timing padding. |
| **Sensitive Data Exposure** | Field-level masking by default; `SafetyInfo` encrypted with AES-256-GCM at rest; reveal requires reason + password re-auth and writes `AccessLog`. |
| **Malicious File Upload** | Server-side MIME, extension, 0-byte, double-extension, size (5 MB), and magic-byte content validation. |
| **Abuse of Delegated Access** | Real Super Admin only (`requireRealSuperAdmin`), hard-deny list, max 30d duration, max 3 grants/grantee, instant revocation, and `GrantActionLog`. |
