import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

test('Pre-Launch Hardening Checks', async (t) => {
  await t.test('Search engines: robots.txt disallows all, no sitemap.xml, index.html has noindex', () => {
    const robotsPath = path.join(rootDir, 'client/public/robots.txt');
    assert.ok(fs.existsSync(robotsPath), 'robots.txt must exist');
    const robots = fs.readFileSync(robotsPath, 'utf8');
    assert.match(robots, /Disallow:\s*\//i);

    assert.equal(fs.existsSync(path.join(rootDir, 'client/public/sitemap.xml')), false, 'sitemap.xml must not exist');

    const indexHtml = fs.readFileSync(path.join(rootDir, 'client/index.html'), 'utf8');
    assert.match(indexHtml, /<meta\s+name="robots"\s+content="noindex,\s*nofollow/i);
  });

  await t.test('Security headers & HTTPS redirect configured in app.js', () => {
    const appJs = fs.readFileSync(path.join(rootDir, 'server/src/app.js'), 'utf8');
    assert.match(appJs, /app\.set\(['"]trust proxy['"],\s*1\)/);
    assert.match(appJs, /x-forwarded-proto/);
    assert.match(appJs, /X-Robots-Tag/);
    assert.match(appJs, /Permissions-Policy/);
    assert.match(appJs, /helmet\(/);
  });

  await t.test('Database production guardrails reject dev URI and admin user', () => {
    const dbJs = fs.readFileSync(path.join(rootDir, 'server/src/config/db.js'), 'utf8');
    assert.match(dbJs, /NODE_ENV === 'production'/);
    assert.match(dbJs, /atlasadmin/i);
    assert.match(dbJs, /process\.exit\(1\)/);
  });

  await t.test('Rate limiters include authLimiter, publicFormLimiter, and sensitiveActionLimiter', () => {
    const rlJs = fs.readFileSync(path.join(rootDir, 'server/src/middleware/rateLimiter.js'), 'utf8');
    assert.match(rlJs, /export const authLimiter/);
    assert.match(rlJs, /export const publicFormLimiter/);
    assert.match(rlJs, /export const sensitiveActionLimiter/);
  });

  await t.test('Backup runbook and secret-scan script exist', () => {
    assert.ok(fs.existsSync(path.join(rootDir, 'docs/BACKUP_AND_RECOVERY_RUNBOOK.md')));
    assert.ok(fs.existsSync(path.join(rootDir, 'scripts/secret-scan.mjs')));
  });
});
