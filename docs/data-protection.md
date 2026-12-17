# Illusory ERP — Data Protection

## 1. Encryption & Hashing
- **In Transit**: TLS/HTTPS enforced in production for web, API, and MongoDB Atlas (`tls=true`).
- **At Rest**:
  - `User.passwordHash`: bcrypt-hashed.
  - `Session.refreshTokenHash` & `PasswordResetToken`: SHA-256 hashed.
  - `SafetyInfo.encryptedFields`: AES-256-GCM field-level encryption.

## 2. Masking & Minimization
- Aadhaar, PAN, bank account, and UAN are masked by default and require permission + reason + password re-auth to reveal (`AccessLog`).
- Notification payloads and push alerts never include Aadhaar, PAN, bank, salary, health, or disciplinary details.
- `robots.txt` (`Disallow: /`) and `X-Robots-Tag: noindex` prevent search engine indexing.

## 3. Retention & Deletion
- `AuthEvent` records expire automatically after 365 days (TTL index).
- `SafetyInfo` can be permanently deleted by the employee at any time (`DELETE /api/v1/safety-info/my`).
- Employees use soft-delete (`status: 'inactive'`) to preserve payroll/attendance audit history.
