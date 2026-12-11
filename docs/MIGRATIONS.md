# Illusory ERP — Database Migrations

## 1. How Migrations Work in MongoDB
MongoDB has no fixed table schema, so structural or data changes are applied via **versioned, idempotent JavaScript scripts** in `/migrations` named `YYYYMMDDHHMMSS_description.js`.
- **Tracking**: Applied migrations are recorded in the `migrations` collection (`name`, `appliedAt`, `durationMs`, `result`).
- **Locking**: `migration_locks` prevents two migration runs from executing simultaneously.
- **Commands**:
  - `npm run migrate:status` — list applied and pending migrations
  - `npm run migrate` — apply pending `up()` migrations
  - `npm run migrate -- --dry-run` — preview without writing
  - `npm run migrate:down` — roll back the most recent migration using `down()`

## 2. Historical Data Fixes (Reconstructed)
| Order | Change | Status |
|---|---|---|
| 1 | Employee code corrections (9 real employee IDs e.g. `IDS-E26-GR002`) | applied |
| 2 | Probation, confirmation, and joining date alignment | applied |
| 3 | `isDemo` flags added to demo employees/projects for `seed:remove-demo` | applied |
| 4 | Removal of extra shifts and extra leave types per Rule Book | applied |
| 5 | Late-penalty (`10:00`, grace `0`) and comp-off (`30` days) policy settings | applied |

## 3. Safe Production Procedure
1. **Backup first** (Atlas snapshot).
2. **Dry-run** on a staging/restored copy: `npm run migrate -- --dry-run`.
3. **Run in production** during a quiet window: `npm run migrate`.
4. **Verify** counts and `npm run migrate:status`.
5. **Rollback** if needed: `npm run migrate:down` (or restore Atlas snapshot).

## 4. New Migration Template
```js
export async function up(db) {
  // Idempotent update, e.g. updateMany with $exists: false
}

export async function down(db) {
  // Reverse the change safely
}
```
