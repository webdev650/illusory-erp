import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from '../server/node_modules/mongoose/index.js';

if (fs.existsSync(path.resolve(process.cwd(), 'server/.env'))) {
  process.loadEnvFile(path.resolve(process.cwd(), 'server/.env'));
}

const cmd = process.argv[2] || 'status';
const isDryRun = process.argv.includes('--dry-run');
const migrationsDir = path.resolve(process.cwd(), 'migrations');

if (!fs.existsSync(migrationsDir)) fs.mkdirSync(migrationsDir, { recursive: true });
const files = fs.readdirSync(migrationsDir).filter((f) => /^\d{12,14}_.+\.js$/.test(f)).sort();

if (cmd === 'status' && files.length === 0) {
  console.log('ℹ️  No migration files in /migrations yet.');
  process.exit(0);
}

const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
if (!uri) {
  console.error('❌ MONGODB_URI missing in server/.env');
  process.exit(1);
}

await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
const db = mongoose.connection.db;
const col = db.collection('migrations');
const lockCol = db.collection('migration_locks');

try {
  if (cmd === 'status') {
    const applied = await col.find().sort({ appliedAt: 1 }).toArray();
    const appliedSet = new Set(applied.map((a) => a.name));
    for (const f of files) {
      console.log(`${appliedSet.has(f) ? '✅ applied' : '⏳ pending'}  ${f}`);
    }
    process.exit(0);
  }

  // Acquire simple lock
  const lock = await lockCol.findOneAndUpdate(
    { _id: 'global', locked: { $ne: true } },
    { $set: { locked: true, lockedAt: new Date() } },
    { upsert: true, returnDocument: 'after' }
  );
  if (!lock) {
    console.error('❌ Another migration run is currently in progress.');
    process.exit(1);
  }

  if (cmd === 'up') {
    const appliedDocs = await col.find({ result: 'success' }).toArray();
    const appliedSet = new Set(appliedDocs.map((d) => d.name));
    for (const f of files) {
      if (appliedSet.has(f)) continue;
      const mod = await import(pathToFileURL(path.join(migrationsDir, f)).href);
      const start = Date.now();
      if (isDryRun) {
        console.log(`[DRY-RUN] Would apply: ${f}`);
        continue;
      }
      await mod.up(db);
      await col.insertOne({ name: f, appliedAt: new Date(), durationMs: Date.now() - start, result: 'success' });
      console.log(`✅ Applied ${f} (${Date.now() - start}ms)`);
    }
  } else if (cmd === 'down') {
    const last = await col.find({ result: 'success' }).sort({ appliedAt: -1 }).limit(1).toArray();
    if (!last.length) {
      console.log('ℹ️  No applied migrations to roll back.');
    } else {
      const target = last[0].name;
      const mod = await import(pathToFileURL(path.join(migrationsDir, target)).href);
      if (typeof mod.down !== 'function') {
        console.error(`❌ ${target} has no down() function.`);
        process.exit(1);
      }
      if (isDryRun) {
        console.log(`[DRY-RUN] Would roll back: ${target}`);
      } else {
        await mod.down(db);
        await col.deleteOne({ name: target });
        console.log(`↩️  Rolled back ${target}`);
      }
    }
  }
} finally {
  await lockCol.updateOne({ _id: 'global' }, { $set: { locked: false } }).catch(() => {});
  await mongoose.disconnect();
}
