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
      error TEXT NOT NULL DEFAULT '',
      contents TEXT
    );
    CREATE TRIGGER IF NOT EXISTS limit_backup_history AFTER INSERT ON backup_history BEGIN
      DELETE FROM backup_history WHERE id <= (
        SELECT id FROM backup_history ORDER BY id DESC LIMIT 1 OFFSET 100
      );
    END;
  `);
  // The updater records its pre-update receipt before application migrations.
  // An old table may already have the new column when the server starts.
  if (!db.prepare("SELECT 1 FROM pragma_table_info('backup_history') WHERE name = 'contents'").get()) {
    db.exec("ALTER TABLE backup_history ADD COLUMN contents TEXT");
  }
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

// Restrict both writes and reads to the public names; don't pass arbitrary
// manifest fields or local paths through the admin endpoint.
function fileList(value) {
  const archive = ["taisto.sqlite", "taisto-secrets.key", "recovery.json"];
  const runtime = ["taisto.env", "backup-info.json", "audit-recent.json", "drive-oauth.json", "drive-age-recipient.txt"];
  if (!Array.isArray(value?.archive) || !Array.isArray(value.runtime) || !value.archive.includes("taisto.sqlite")) return null;
  return { archive: archive.filter(name => value.archive.includes(name)),
    runtime: runtime.filter(name => value.runtime.includes(name)) };
}

function recordBackup(db, entry) {
  const contents = fileList(entry.contents);
  db.prepare(`INSERT INTO backup_history (
    filename, recorded_at, trigger_type, sha256, bytes, schema_version, app_version, drive_id, bundled, audit_count, error, contents
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    entry.filename, entry.timestamp, entry.trigger, entry.sha256 ?? "", entry.bytes ?? 0,
    entry.schemaVersion ?? null, entry.appVersion ?? "", entry.driveId ?? "",
    entry.bundled == null ? null : Number(entry.bundled), entry.auditCount ?? null, entry.error ?? "",
    contents ? JSON.stringify(contents) : null
  );
}

function backupHistory(db) {
  return db.prepare(`SELECT filename, recorded_at AS timestamp, trigger_type AS "trigger", sha256, bytes,
    schema_version AS schemaVersion, app_version AS appVersion, drive_id AS driveId, bundled, audit_count AS auditCount, error, contents
    FROM backup_history ORDER BY id DESC LIMIT 30`).all()
    .map(({ contents, ...row }) => {
      if (contents) {
        try { row.contents = fileList(JSON.parse(contents)); }
        catch { row.contents = null; }
      }
      return { ...row, bundled: row.bundled === null ? null : Boolean(row.bundled) };
    });
}

module.exports = { backupInfo, ensureHistory, recordBackup, backupHistory };
