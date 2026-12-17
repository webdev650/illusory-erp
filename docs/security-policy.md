# Illusory ERP — Security Policy

## 1. Purpose
This policy defines the security controls for **Illusory ERP** (Illusory Design Studios Pvt. Ltd.).

## 2. Authentication & Session Security
- Passwords are hashed with **bcrypt** (`User.passwordHash`) and never stored or logged in plain text.
- Sessions use **HttpOnly, Secure, SameSite** JWT cookies with refresh token rotation (`Session` model).
- **Brute-Force Lockout**: 5 consecutive failed logins lock the account for 15 minutes; all login attempts are recorded in `AuthEvent` (365-day TTL).
- **Idle Timeout**: Configurable per role (default 30 min for Super Admin and HR).

## 3. Transport & Application Headers
- Production enforces **HTTPS** (`trust proxy`, HTTP→HTTPS 301 redirect), **HSTS**, **strict CORS**, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and `X-Robots-Tag: noindex`.
- Rate limiting (`429`) is enforced on auth, public forms, sensitive reveals, downloads, exports, and uploads.

## 4. Vulnerability & Secret Management
- Secrets are stored in environment variables (never committed; checked by `npm run secret-scan`).
- Production startup blocks if `MONGODB_URI` points to a dev/local DB or uses an admin MongoDB user (`db.js`).
