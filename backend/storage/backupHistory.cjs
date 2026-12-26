"use strict";

// Shared with the offline backup command. A pre-update receipt must not
// advance the schema version or run the new image's application migrations.
function hasTable(db, name) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?").get(name));
}

function backupInfo(db) {
  return {
    schemaVersion: hasTable(db, "schema_migrations") ? db.prepare("SELECT MAX(version) AS version FROM schema_migrations").get().version : null,
    auditCount: hasTable(db, "audit_logs") ? db.prepare("SELECT COUNT(*) AS count FROM audit_logs").get().count : null
  };
}

function ensureHistory(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS backup_history (
      id INTEGER PRIMARY KEY,
      filename TEXT NOT NULL,
      recorded_at TEXT NOT NULL,
      trigger_type TEXT NOT NULL CHECK (trigger_type IN ('scheduled', 'manual', 'cli', 'pre-update', 'post-update', 'legacy')),
      sha256 TEXT NOT NULL DEFAULT '' CHECK (sha256 = '' OR (length(sha256) = 64 AND sha256 NOT GLOB '*[^0-9a-f]*')),
      bytes INTEGER NOT NULL DEFAULT 0 CHECK (bytes >= 0),
      schema_version INTEGER,
      app_version TEXT NOT NULL DEFAULT '',
      drive_id TEXT NOT NULL DEFAULT '',
      bundled INTEGER CHECK (bundled IN (0, 1)),
      audit_count INTEGER,
      error TEXT NOT NULL DEFAULT ''
    );
    CREATE TRIGGER IF NOT EXISTS limit_backup_history AFTER INSERT ON backup_history BEGIN
      DELETE FROM backup_history WHERE id <= (
        SELECT id FROM backup_history ORDER BY id DESC LIMIT 1 OFFSET 100
      );
    END;
  `);
  // Preserve the last successful Drive receipt from v10–16. Earlier releases
  // didn't store a hash, payload metadata or the Drive file ID.
  if (hasTable(db, "drive_backup")) {
    db.exec(`
      INSERT INTO backup_history(filename, recorded_at, trigger_type)
      SELECT last_filename, last_success_at, 'legacy' FROM drive_backup
      WHERE id = 1 AND last_filename <> '' AND last_success_at <> ''
        AND NOT EXISTS (SELECT 1 FROM backup_history);
    `);
  }
}

function recordBackup(db, entry) {
  db.prepare(`INSERT INTO backup_history (
    filename, recorded_at, trigger_type, sha256, bytes, schema_version, app_version, drive_id, bundled, audit_count, error
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    entry.filename, entry.timestamp, entry.trigger, entry.sha256 ?? "", entry.bytes ?? 0,
    entry.schemaVersion ?? null, entry.appVersion ?? "", entry.driveId ?? "",
    entry.bundled == null ? null : Number(entry.bundled), entry.auditCount ?? null, entry.error ?? ""
  );
}

function backupHistory(db) {
  return db.prepare(`SELECT filename, recorded_at AS timestamp, trigger_type AS "trigger", sha256, bytes,
    schema_version AS schemaVersion, app_version AS appVersion, drive_id AS driveId, bundled, audit_count AS auditCount, error
    FROM backup_history ORDER BY id DESC LIMIT 30`).all()
    .map(row => ({ ...row, bundled: row.bundled === null ? null : Boolean(row.bundled) }));
}

module.exports = { backupInfo, ensureHistory, recordBackup, backupHistory };
