import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { DatabaseSync } from "node:sqlite";
import { createDriveBackupService } from "../backend/drive/service";
import * as store from "../backend/storage/SqliteStorage";
import { backupHistory, backupInfo, ensureHistory, recordBackup } from "../backend/storage/backupHistory.cjs";

function testBackupHistory(sqlitePath) {
  const timestamp = "2026-03-28T01:00:00.000Z";
  const preUpdate = { filename: "before.tar.age", timestamp, trigger: "pre-update", sha256: "ab".repeat(32),
    bytes: 64000, schemaVersion: 16, appVersion: "0.1.41", driveId: "file-id", bundled: true, auditCount: 0, error: "" };
  const db = new DatabaseSync(sqlitePath);
  try {
    assert.deepEqual(backupInfo(db), { schemaVersion: null, auditCount: null });
    db.exec(fs.readFileSync(path.resolve(__dirname, "../backend/storage/schema.sql"), "utf8"));
    assert.deepEqual(backupInfo(db), { schemaVersion: 18, auditCount: 0 });
    assert.deepEqual(backupHistory(db), []);
    db.exec(`
      DROP TABLE backup_history;
      DELETE FROM schema_migrations WHERE version >= 17;
      UPDATE drive_backup SET last_success_at = '2026-03-27T01:00:00.000Z', last_filename = 'old.sqlite.age';
    `);
    ensureHistory(db);
    recordBackup(db, preUpdate);
    assert.deepEqual(backupInfo(db), { schemaVersion: 16, auditCount: 0 }, "offline receipts never advance the migration version");
  } finally { db.close(); }
  store.initializeDatabaseStorage({ sqlitePath });
  try {
    assert.equal(store.getSchemaVersion(), 18);
    const history = store.getBackupHistory();
    assert.equal(history.length, 2, "migration preserves pre-update and legacy receipts without duplicates");
    assert.deepEqual(history[0], preUpdate);
    assert.equal(history[1].filename, "old.sqlite.age");
    assert.equal(history[1].trigger, "legacy");
    assert.equal(history[1].sha256, "");
    assert.equal(history[1].bundled, null);
    const config = store.getDriveBackupConfig();
    assert.throws(() => store.recordDriveBackupResult({ ...preUpdate, day: "2026-03-28", sha256: "bad" }));
    assert.deepEqual(store.getDriveBackupConfig(), config, "invalid receipt rolls back the status update");
    const postUpdate = { ...preUpdate, filename: "after.tar.age", trigger: "post-update", schemaVersion: 18,
      appVersion: "0.1.43", sha256: "ed".repeat(32), driveId: "new-id", bundled: false,
      contents: { archive: ["taisto.sqlite", "recovery.json"], runtime: ["taisto.env", "backup-info.json", "audit-recent.json", "drive-age-recipient.txt"] } };
    store.recordDriveBackupResult({ ...postUpdate, day: "2026-03-28" });
    assert.deepEqual(store.getBackupHistory()[0], postUpdate);
    assert.equal(store.getDriveBackupConfig().lastFilename, postUpdate.filename);
  } finally { store.closeDatabaseStorage(); }
  const updated = new DatabaseSync(sqlitePath);
  try {
    // Simulate an existing 0.1.42 history table before the CLI or app has upgraded it.
    updated.exec("ALTER TABLE backup_history DROP COLUMN contents; DELETE FROM schema_migrations WHERE version=18;");
    ensureHistory(updated);
    assert.equal(backupInfo(updated).schemaVersion, 17);
    assert.equal(backupHistory(updated)[0].contents, undefined);
    recordBackup(updated, { ...preUpdate, contents: { archive: ["taisto.sqlite", "/private/path"], runtime: [], password: "no" } });
    assert.deepEqual(backupHistory(updated)[0].contents, { archive: ["taisto.sqlite"], runtime: [] });
    updated.exec("UPDATE backup_history SET contents='not json'");
    assert.equal(backupHistory(updated)[0].contents, null);
    for (let i = 1; i <= 105; i++) recordBackup(updated, { ...preUpdate, trigger: "cli", filename: i + ".tar.age" });
    assert.equal(updated.prepare("SELECT COUNT(*) AS n FROM backup_history").get().n, 100);
    const latest = backupHistory(updated);
    assert.equal(latest.length, 30);
    assert.equal(latest[0].filename, "105.tar.age");
  } finally { updated.close(); }
  store.initializeDatabaseStorage({ sqlitePath });
  try { assert.equal(store.getSchemaVersion(), 18); } finally { store.closeDatabaseStorage(); }
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "taisto-drive-schedule-"));
  const sqlitePath = path.join(dir, "taisto.sqlite");
  const keyPath = path.join(dir, "key"), oauthPath = path.join(dir, "oauth");
  const appVersion = require("../package.json").version, sha256 = "cd".repeat(32);
  let uploadCount = 0, fail = false, time = "2026-03-29T00:59:00Z";
  const options = {
    keyPath, oauthPath, now: () => new Date(time),
    snapshot: async (params, send) => {
      const trigger = store.getDriveBackupConfig().enabled ? "scheduled" : "manual";
      assert.deepEqual(params, { keyPath, sqlitePath, recovery: { trigger, appVersion, oauthPath } });
      return send("encrypted", { bundled: true, schemaVersion: 18, auditCount: 123 });
    },
    upload: async params => {
      uploadCount++;
      assert.equal(params.filePath, "encrypted");
      assert.equal(params.folderId, "PrivateFolder");
      if (fail) throw new Error("secret remote response");
      return { id: "verified", size: 1000, sha256 };
    }
  };
  try {
    testBackupHistory(path.join(dir, "history.sqlite"));
    store.initializeDatabaseStorage({ sqlitePath });
    // Start from a disposable v9 database with an existing Telegram alias.
    store.saveTelegramConfig({ enabled: false, allowedUserIds: "42", allowedUserNames: {42: "Ohjaaja"}, auditEnabled: false, auditChatId: "" });
    store.closeDatabaseStorage();
    const db = new DatabaseSync(sqlitePath);
    try { db.exec(`
      DROP TABLE projector_settings;
      DROP TABLE backup_history;
      DROP TABLE drive_backup;
      DROP TRIGGER limit_audit_sampled_denials;
      DROP INDEX idx_audit_sampled_denials;
      ALTER TABLE audit_logs DROP COLUMN sampled_denial;
      ALTER TABLE rest_api_keys DROP COLUMN permissions;
      DELETE FROM schema_migrations WHERE version >= 10;
    `); } finally { db.close(); }
    store.initializeDatabaseStorage({ sqlitePath });
    assert.equal(store.getTelegramConfig().allowedUserNames["42"], "Ohjaaja");
    let service = createDriveBackupService(options);
    assert.equal(service.status().enabled, false);
    assert.throws(() => service.configure({ enabled: true, folderId: "PrivateFolder" }), /key files/);
    fs.writeFileSync(keyPath, Buffer.alloc(32));
    fs.writeFileSync(oauthPath, "{}");
    assert.throws(() => service.configure({ enabled: true, folderId: "https://not-a-folder/" }), /folder ID/);
    service.configure({ enabled: true, folderId: "PrivateFolder" });
    service.tick();
    assert.equal(service.status().lastAttemptAt, "", "not due before 03 local time");
    time = "2026-03-29T01:01:00Z"; // spring skip: 04:01 Helsinki
    service.tick();
    assert.equal(service.status().running, true);
    assert.throws(() => service.run({ id: "1", name: "admin", ip: "127.0.0.1" }), /already running/);
    assert.throws(() => service.configure({ enabled: false, folderId: "Other" }), /already running/);
    await service.stop();
    assert.equal(uploadCount, 1);
    assert.equal(service.status().lastSuccessAt, new Date(time).toISOString());
    const firstFile = service.status().lastFilename;
    assert.match(firstFile, /\.tar\.enc$/);
    store.closeDatabaseStorage();
    store.initializeDatabaseStorage({ sqlitePath });
    service = createDriveBackupService(options);
    service.tick(); await service.stop();
    assert.equal(uploadCount, 1, "don't repeat today's verified backup on restart");

    time = "2026-10-25T00:01:00Z"; // first 03:01 in autumn
    fail = true;
    service.tick(); await service.stop();
    assert.equal(uploadCount, 2);
    assert.ok(service.status().lastError && !service.status().lastError.includes("secret"));
    assert.equal(service.status().lastFilename, firstFile, "keep previous verified backup when upload fails");
    time = "2026-10-25T00:15:59Z";
    service.tick(); await service.stop();
    assert.equal(uploadCount, 2);
    time = "2026-10-25T00:16:00Z";
    fail = false; service.tick(); await service.stop();
    time = "2026-10-25T01:01:00Z"; // second 03:01
    service.tick(); await service.stop();
    assert.equal(uploadCount, 3);
    service.configure({ enabled: false, folderId: "PrivateFolder" });
    time = "2026-10-26T13:00:00Z"; service.tick(); await service.stop();
    assert.equal(uploadCount, 3, "disabled schedule never uploads");
    service.run({ id: "7", name: "admin", ip: "192.0.2.9" }); await service.stop();
    assert.equal(uploadCount, 4, "manual backup works while the schedule is disabled");
    const { rows } = store.listAuditLogs({ action: "drive_backup.result" });
    assert.equal(rows[0].actorName, "admin"); assert.equal(rows[0].ipAddress, "192.0.2.9");
    assert.ok(rows.some(row => !row.success && row.actorType === "scheduler"));
    assert.equal(service.status().lastError, "");
    const history = store.getBackupHistory();
    assert.equal(service.status().schemaVersion, 18);
    assert.equal(service.status().appVersion, appVersion);
    assert.deepEqual(service.status().history, history);
    assert.deepEqual(history.map(entry => entry.trigger), ["manual", "scheduled", "scheduled", "scheduled"]);
    assert.ok(history[2].error && !history[2].error.includes("secret"));
    assert.equal(history[2].driveId, "");
    assert.equal(history[2].sha256, "");
    assert.deepEqual(history[3], { trigger: "scheduled", timestamp: "2026-03-29T01:01:00.000Z",
      filename: firstFile, bundled: true, auditCount: 123, schemaVersion: 18, appVersion,
      bytes: 1000, sha256, driveId: "verified", error: "" });
    console.log("Drive backup migration, scheduling, status and audit tests passed");
  } finally {
    store.closeDatabaseStorage();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
main().catch(err => { console.error(err); process.exitCode = 1; });
