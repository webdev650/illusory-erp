
# Illusory ERP — Backup, Database & Recovery Runbook

## 1. MongoDB Atlas Production Checklist (Owner Action Required)
1. **Separate Production Database**: Use a dedicated production cluster/database (never `dev`, `test`, or `local`).
2. **Least-Privilege DB User**: Create a dedicated user (e.g. `illusory_app`) with `readWrite` on the production database only — **never** `atlasAdmin`, `root`, or `dbAdminAnyDatabase`. (`server/src/config/db.js` blocks startup in `NODE_ENV=production` if an admin user or dev URI is detected.)
3. **IP Allowlist & TLS**: Restrict Atlas Network Access to your hosting/office IPs (remove `0.0.0.0/0`) and enforce TLS (`tls=true` in `MONGODB_URI`).
4. **Continuous / Scheduled Backups**: Enable Atlas Cloud Backups (daily snapshots + point-in-time recovery).

## 2. Cloudinary Uploaded Files Backup
- Enable **Cloudinary Auto-Backup** in Cloudinary Console → Settings → Upload → Auto-Backup (or run a weekly scheduled sync to an S3/GCS bucket).

## 3. One-Page Recovery Runbook
- **Owner**: Super Admin / DevOps Lead
- **Expected Recovery Time (RTO)**: 30–60 minutes
- **Steps**:
  1. **Pause writes**: Put the API in maintenance mode or scale down the backend service.
  2. **Restore MongoDB**: In Atlas → Backup → Snapshots, select the latest clean snapshot and choose **Restore to a separate/staging database** first to verify data integrity (record date, snapshot ID, and row counts).
  3. **Verify**: Run `node --test server/tests/loginToLogoutStep3.test.js` against the restored DB.
  4. **Cutover**: Point `MONGODB_URI` to the restored database, restart the backend, and verify `/api/v1/health`.
  5. **Log**: Record the restore test date and result in `AuditLog` / Super Admin Security page.
