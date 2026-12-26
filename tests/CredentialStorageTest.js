import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { DatabaseSync } from "node:sqlite";
import {
  initializeDatabaseStorage, closeDatabaseStorage, saveDatabase, getTelegramConfig,
  exportDatabaseToJson, loadDatabase, saveTelegramConfig
} from "../backend/storage/SqliteStorage";

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taisto-credentials-"));
const sqlitePath = path.join(directory, "taisto.sqlite");
const keyPath = path.join(directory, "taisto-secrets.key");
const jsonPath = path.join(directory, "export.json");
const api = "fixture-api-key-123456";
const token = "123456789:fixture_token_01234567890123456";
function assertProtected(file) {
  const bytes = fs.readFileSync(file);
  assert(!bytes.includes(api) && !bytes.includes(token), "Unexpected cleartext in " + path.basename(file));
  if (process.platform !== "win32") assert.equal(fs.statSync(file).mode & 0o777, 0o600);
}

try {
  delete process.env.TAISTO_SECRET_KEY_FILE;
  delete process.env.BACKUP_KEY_FILE;
  process.env.TAISTO_PASSWORD = "fixture-password";
  const old = new DatabaseSync(sqlitePath);
  old.exec(fs.readFileSync(path.resolve(__dirname, "../backend/storage/schema.sql"), "utf8"));
  old.exec("INSERT INTO metadata VALUES ('initialized','1')");
  old.prepare("INSERT INTO rest_api_keys(id, name, api_key, created_at) VALUES ('7','test',?,'now')").run(api);
  old.prepare("INSERT INTO telegram_settings(id, bot_token) VALUES(1, ?)").run(token);
  old.close();
  assert(fs.readFileSync(sqlitePath).includes(api));
  assert(fs.readFileSync(sqlitePath).includes(token));
  assert.equal(initializeDatabaseStorage({ sqlitePath }).restApiKeys[0].key, api);
  assert.equal(getTelegramConfig().botToken, token);
  assertProtected(sqlitePath);
  assertProtected(sqlitePath + "-wal");
  assertProtected(keyPath);
  const originalKey = fs.readFileSync(keyPath);
  assert.equal(originalKey.length, 32);
  assert.throws(() => exportDatabaseToJson(keyPath), /secret file/);
  assert.throws(() => exportDatabaseToJson(sqlitePath), /database/);
  const alias = path.join(directory, "key-alias.json");
  fs.linkSync(keyPath, alias);
  assert.throws(() => exportDatabaseToJson(alias), /Unsafe export destination/);
  fs.unlinkSync(alias);
  assert.deepEqual(fs.readFileSync(keyPath), originalKey);
  saveTelegramConfig({ enabled: false, token, allowedUserIds: "", auditChatId: "", auditEnabled: false });
  saveDatabase({ restApiKeys: [{ id: 7, key: api }] });
  assert.equal(loadDatabase().restApiKeys[0].key, api);
  exportDatabaseToJson(jsonPath);
  assertProtected(jsonPath);
  closeDatabaseStorage();
  assertProtected(sqlitePath);

  const retry = new DatabaseSync(sqlitePath);
  retry.exec("UPDATE auth_settings SET value='pending' WHERE key='credentials_v1'");
  retry.close();
  assert.equal(initializeDatabaseStorage({ sqlitePath }).restApiKeys[0].key, api);
  closeDatabaseStorage();

  const restored = path.join(directory, "restore", "new.sqlite");
  assert.throws(() => initializeDatabaseStorage({ sqlitePath: restored, jsonPath }), /original taisto-secrets/);
  closeDatabaseStorage();
  assert(!fs.existsSync(path.join(directory, "restore", "taisto-secrets.key")));
  const wrong = path.join(directory, "wrong.key");
  fs.writeFileSync(wrong, Buffer.alloc(31));
  process.env.TAISTO_SECRET_KEY_FILE = wrong;
  assert.throws(() => initializeDatabaseStorage({ sqlitePath }), /32 raw bytes/);
  fs.writeFileSync(wrong, Buffer.alloc(32));
  assert.throws(() => initializeDatabaseStorage({ sqlitePath }), /original taisto-secrets/);
  process.env.TAISTO_SECRET_KEY_FILE = keyPath;
  process.env.BACKUP_KEY_FILE = keyPath;
  assert.throws(() => initializeDatabaseStorage({ sqlitePath }), /separate keys/);
  delete process.env.BACKUP_KEY_FILE;
  assert.equal(initializeDatabaseStorage({ sqlitePath: restored, jsonPath }).restApiKeys[0].key, api);
  assert.equal(getTelegramConfig().botToken, "");
  closeDatabaseStorage();

  const legacy = path.join(directory, "legacy.json");
  fs.writeFileSync(legacy, JSON.stringify({ restApiKeys: [{ id: 8, key: api }] }));
  assert.equal(initializeDatabaseStorage({ sqlitePath: path.join(directory, "legacy.sqlite"), jsonPath: legacy }).restApiKeys[0].key, api);
  closeDatabaseStorage();
  const copy = fs.readdirSync(directory).find(name => name.startsWith("database.pre-sqlite-backup."));
  assertProtected(path.join(directory, copy));
  assert(fs.readFileSync(legacy).includes(api), "Original file must remain intact");

  const invalid = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  invalid.restApiKeys[0].id = "someone-else";
  fs.writeFileSync(jsonPath, JSON.stringify(invalid));
  assert.throws(() => initializeDatabaseStorage({ sqlitePath: path.join(directory, "invalid.sqlite"), jsonPath }), /original taisto-secrets/);
  closeDatabaseStorage();
  console.log("Credential migration, storage, key separation and backup restore passed");
} finally {
  closeDatabaseStorage();
  fs.rmSync(directory, { recursive: true, force: true });
}
