import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from '../server/node_modules/mongoose/index.js';

const rootDir = path.resolve(process.cwd());
const modelsDir = path.join(rootDir, 'server/src/models');
const outFile = path.join(rootDir, 'docs/SCHEMA.md');
const isCheck = process.argv.includes('--check');

const modelFiles = fs.readdirSync(modelsDir).filter((f) => f.endsWith('.js')).sort();

for (const file of modelFiles) {
  await import(pathToFileURL(path.join(modelsDir, file)).href);
}

const modelNames = Object.keys(mongoose.models).sort();
const lines = [
  '# Illusory ERP — Database Schema Reference',
  '',
  '> Auto-generated from `server/src/models/*.js` via `npm run docs:schema`. Do not edit manually.',
  `> Total Mongoose models: **${modelNames.length}**`,
  '',
];

for (const name of modelNames) {
  const model = mongoose.models[name];
  const schema = model.schema;
  const colName = model.collection?.collectionName || name.toLowerCase();
  const indexes = schema.indexes();

  lines.push(`## ${name} (\`${colName}\`)`);
  lines.push('');
  lines.push('| Field | Type | Required | Default | Enum / Ref | Flags |');
  lines.push('|---|---|---|---|---|---|');

  const mixedFields = [];
  const paths = Object.entries(schema.paths).sort(([a], [b]) => a.localeCompare(b));
  for (const [p, st] of paths) {
    if (p === '__v') continue;
    const type = st.instance || 'Unknown';
    const req = st.isRequired ? 'Yes' : 'No';
    const def = st.defaultValue !== undefined && typeof st.defaultValue !== 'function'
      ? `\`${JSON.stringify(st.defaultValue)}\``
      : typeof st.defaultValue === 'function' ? '`fn()`' : '—';
    const enums = st.enumValues?.length ? `enum: ${st.enumValues.join(', ')}` : '';
    const ref = st.options?.ref ? `ref: \`${st.options.ref}\`` : '';
    const enumRef = [enums, ref].filter(Boolean).join('; ') || '—';
    const flags = [];
    if (/aadhaar|pan|bank|accountnumber|ifsc|salary|password|token|secret/i.test(p)) flags.push('sensitive');
    if (type === 'Mixed') {
      flags.push('⚠ Mixed (unvalidated)');
      mixedFields.push(p);
    }
    lines.push(`| \`${p}\` | ${type} | ${req} | ${def} | ${enumRef} | ${flags.join(', ') || '—'} |`);
  }

  lines.push('');
  lines.push(`**Indexes (${indexes.length})**:`);
  if (indexes.length === 0) {
    lines.push('- _None beyond default `_id` (⚠ consider indexing common query fields)_');
  } else {
    for (const [fields, opts] of indexes) {
      const tags = [];
      if (opts?.unique) tags.push('unique');
      if (opts?.expireAfterSeconds !== undefined) tags.push(`TTL: ${opts.expireAfterSeconds}s`);
      if (opts?.partialFilterExpression) tags.push('partial');
      lines.push(`- \`${JSON.stringify(fields)}\`${tags.length ? ` (${tags.join(', ')})` : ''}`);
    }
  }
  if (mixedFields.length > 0) {
    lines.push(`- ⚠ **Unvalidated Mixed fields**: ${mixedFields.map((f) => `\`${f}\``).join(', ')}`);
  }
  lines.push('');
}

const content = lines.join('\n');

if (isCheck) {
  const existing = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8') : '';
  if (existing !== content) {
    console.error('❌ docs/SCHEMA.md is out of date. Run `npm run docs:schema` to regenerate.');
    process.exit(1);
  }
  console.log('✅ docs/SCHEMA.md is up to date.');
  process.exit(0);
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, content, 'utf8');
console.log(`✅ Generated docs/SCHEMA.md (${modelNames.length} models).`);
