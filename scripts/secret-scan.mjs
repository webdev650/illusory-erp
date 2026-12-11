import { execSync } from 'node:child_process';
import fs from 'node:fs';

const staged = execSync('git diff --cached --name-only --diff-filter=ACM', { encoding: 'utf8' })
  .split(/\r?\n/)
  .filter(Boolean);

const forbiddenFiles = staged.filter((f) =>
  /(^|\/)\.env($|\.)|(\.xlsx|\.xls|\.csv)$/i.test(f) && !f.endsWith('.env.example')
);
if (forbiddenFiles.length > 0) {
  console.error('❌ Secret scan failed: forbidden files staged:', forbiddenFiles);
  process.exit(1);
}

const secretPatterns = [
  /mongodb\+srv:\/\/[^:]+:[^@]+@/i,
  /JWT_SECRET\s*=\s*['"]?[A-Za-z0-9_\-]{12,}/,
  /CLOUDINARY_API_SECRET\s*=\s*['"]?[A-Za-z0-9_\-]{10,}/,
  /SMTP_PASS\s*=\s*['"]?\S{6,}/,
];

for (const file of staged) {
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) continue;
  const content = fs.readFileSync(file, 'utf8');
  for (const rx of secretPatterns) {
    if (rx.test(content)) {
      console.error(`❌ Potential secret detected in staged file: ${file}`);
      process.exit(1);
    }
  }
}
console.log('✅ Secret scan passed.');
