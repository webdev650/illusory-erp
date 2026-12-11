import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

test('All Mongoose models are documented in docs/ACCESS-POLICIES.md', () => {
  const modelsDir = path.join(rootDir, 'server/src/models');
  const docPath = path.join(rootDir, 'docs/ACCESS-POLICIES.md');
  const doc = fs.readFileSync(docPath, 'utf8');
  const modelFiles = fs.readdirSync(modelsDir).filter((f) => f.endsWith('.js'));

  const missing = modelFiles
    .map((f) => f.replace(/\.js$/, ''))
    .filter((name) => !doc.includes(`\`${name}\``));

  assert.deepEqual(missing, [], `Models missing from docs/ACCESS-POLICIES.md: ${missing.join(', ')}`);
});
