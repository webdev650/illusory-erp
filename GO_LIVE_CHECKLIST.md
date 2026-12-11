# Illusory ERP — Go-Live Readiness Checklist

**Verdict: READY FOR PARALLEL RUN (not yet full cutover)**  
**Why**: Core authentication, RBAC, visibility rules, attendance/leave/support/utilities/meetings/project modules, security headers, and `robots.txt` are verified and passing. Full cutover should wait until HR confirms the Rule Book items (lunch duration 45 vs 60 min, leave balances, BizCompass historical import) and the owner completes Atlas production hardening (least-privilege DB user, IP allowlist, backups, and Sentry DSN).

## 1. Test Results (Observed)
| Suite | Command | Passed | Failed | Skipped |
|---|---|---|---|---|
| Hardening & Docs Policy | `node --test server/tests/hardeningPass.test.js server/tests/docsAccessPolicies.test.js` | 7 | 0 | 0 |
| Login-to-Logout & Timeline | `node --test server/tests/loginToLogoutStep3.test.js` | 4 | 0 | 0 |
| Client Production Build | `npm --prefix client run build` | Passed | 0 | 0 |

## 2. Production Configuration & Remaining Risks
- **Security & Headers**: `trust proxy`, production HTTP→HTTPS redirect, `helmet` (HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`), `X-Robots-Tag: noindex`, `Permissions-Policy`, strict CORS, and `robots.txt` (`Disallow: /`) are active.
- **Rate Limits**: `generalLimiter` (300/15m), `authLimiter` (15/15m), `publicFormLimiter` (30/15m), and `sensitiveActionLimiter` (40/15m) are configured.
- **Unverified / HR-Pending**: Lunch break duration (45 min vs 60 min "Lunch Break 0.1"), mandatory vs optional break punching, and BizCompass historical data import.
- **Remaining Code/UI Polish**: `13` occurrences of `window.alert`/`window.confirm`/`window.prompt` remain in `client/src/**/*.jsx`; `ModuleComingSoon` / `ComingSoon` routes exist for unbuilt placeholder modules (`/modules/:name`).

## 3. Go-Live Action Table

| Done | Needs HR or management | Needs me (Owner) |
|---|---|---|
| Central visibility service & Super Admin hiding | Confirm lunch duration (45 vs 60 min) in Policy Confirmation | Configure MongoDB Atlas least-privilege `readWrite` user (non-admin) |
| AuthEvent, Session lifecycle & DayTimeline | Confirm break punching rule & leave balances | Restrict Atlas IP allowlist & enable Cloud Backups |
| Rate limits, HTTPS redirect, CORS, `noindex`, `robots.txt` | Provide BizCompass historical exports for import | Run & record first Atlas snapshot restore test |
| `docs/DATA-MODEL.md`, `SCHEMA.md`, `MIGRATIONS.md`, `ACCESS-POLICIES.md` | Decide second Super Admin account | Add `SENTRY_DSN` / `VITE_SENTRY_DSN` & DNS/legal review |
