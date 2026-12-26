'use strict';
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const password = 'fake-private-bootstrap';
const oauth = { client_id: 'test-client', client_secret: 'fake-private-client', refresh_token: 'fake-private-refresh' };

function invoke(args, env, expectSuccess = true) {
  const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 30000, windowsHide: true });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  for (const secret of [password, oauth.client_secret, oauth.refresh_token, 'fake-private-access']) {
    assert.ok(!(result.stdout + result.stderr).includes(secret), 'CLI must not print credentials');
  }
  if (expectSuccess) assert.equal(result.status, 0, result.stderr);
  else assert.notEqual(result.status, 0, 'expected command to refuse unsafe restore');
  return result.stdout;
}

test('update backups preserve the old schema, secrets, audit log and verifiable recovery files', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taisto cli-'));
  const file = name => path.join(dir, name);
  const sqlite = file('taisto.sqlite'), key = file('archive.key'), output = file('backup copies');
  const credentialKey = randomBytes(32);
  fs.writeFileSync(key, randomBytes(32), { mode: 0o600 });
  fs.writeFileSync(file('taisto-secrets.key'), credentialKey, { mode: 0o600 });
  const clean = { ...process.env };
  for (const name of Object.keys(clean)) if (/^(TAISTO_|BACKUP_|NODE_OPTIONS$)/i.test(name)) delete clean[name];
  const env = { ...clean, TAISTO_DATABASE_PATH: sqlite, BACKUP_KEY_FILE: key, TAISTO_PASSWORD: password,
    TAISTO_AUDIT_RETENTION_DAYS: '0', TAISTO_USER: 'demo-admin', TAISTO_UNRELATED: 'exclude-me' };
  const db = new DatabaseSync(sqlite);
  t.after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  // Simulate an older server without the history table. Do not initialize the
  // application or run its migrations before making the first recovery point.
  const schema = fs.readFileSync(path.join(root, 'backend/storage/schema.sql'), 'utf8');
  for (const table of ['schema_migrations', 'drive_backup', 'audit_logs']) {
    db.exec(schema.match(new RegExp('CREATE TABLE IF NOT EXISTS ' + table + ' [^;]+;'))[0]);
  }
  db.exec("INSERT INTO schema_migrations VALUES (16, datetime('now')); INSERT INTO drive_backup(id) VALUES(1);");
  db.exec(`WITH RECURSIVE events(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM events WHERE n<205)
    INSERT INTO audit_logs(created_at, actor_type, action, method, path, status_code, success)
    SELECT datetime('now'), 'user', 'test.' || n, 'POST', '/test', 200, 1 FROM events`);

  function backup(trigger, version) {
    // All outbound requests are intercepted in the child, including the first
    // run where no Google credentials are configured.
    const args = ['-r', './tests/fixtures/mock-drive.cjs', 'scripts/backup.cjs', '--trigger', trigger, '--output-dir', output];
    if (version) args.push('--app-version', version);
    const stdout = invoke(args, env);
    const row = db.prepare('SELECT * FROM backup_history ORDER BY id DESC LIMIT 1').get();
    assert.equal(row.trigger_type, trigger);
    assert.equal(row.error, '');
    assert.equal(row.app_version, version || require('../package.json').version);
    assert.equal(row.schema_version, 16);
    assert.equal(row.bundled, 1);
    assert.match(row.filename, /\.tar\.enc$/);
    const archive = fs.readFileSync(path.join(output, row.filename));
    assert.equal(row.bytes, archive.length);
    assert.equal(row.sha256, createHash('sha256').update(archive).digest('hex'));
    assert.ok(stdout.includes(row.filename) && stdout.includes(row.sha256));
    assert.ok(!archive.includes(password) && !archive.includes(credentialKey) && !archive.includes(oauth.refresh_token));
    return row;
  }

  const before = backup('pre-update', '0.1.41');
  const contents = { archive: ['taisto.sqlite', 'taisto-secrets.key', 'recovery.json'],
    runtime: ['taisto.env', 'backup-info.json', 'audit-recent.json'] };
  assert.deepEqual(JSON.parse(before.contents), contents);
  assert.equal(before.drive_id, '');
  assert.equal(before.audit_count, 205);
  const after = backup('post-update');
  assert.notEqual(before.filename, after.filename);
  assert.equal(db.prepare('SELECT count(*) n FROM backup_history').get().n, 2);
  assert.equal(db.prepare('SELECT max(version) v FROM schema_migrations').get().v, 16);

  function restore(row, destination, hash = row.sha256, success = true) {
    fs.mkdirSync(destination, { mode: 0o700, recursive: true });
    invoke(['scripts/restore-drive-backup.cjs', '--archive', path.join(output, row.filename), '--key', key,
      '--output', path.join(destination, 'taisto.sqlite'), '--restore-runtime', '--sha256', hash], clean, success);
  }

  const failed = file('failed');
  restore(before, failed, '0'.repeat(64), false);
  assert.deepEqual(fs.readdirSync(failed), [], 'wrong checksum leaves no partial restore');
  const existing = path.join(failed, 'taisto.env');
  fs.writeFileSync(existing, 'preserve');
  restore(before, failed, before.sha256, false);
  assert.deepEqual(fs.readdirSync(failed), ['taisto.env']);
  assert.equal(fs.readFileSync(existing, 'utf8'), 'preserve');

  const restored = file('restored');
  restore(before, restored);
  const read = name => fs.readFileSync(path.join(restored, name), 'utf8');
  assert.deepEqual(fs.readFileSync(path.join(restored, 'taisto-secrets.key')), credentialKey);
  const runtime = read('taisto.env');
  assert.ok(runtime.includes('TAISTO_PASSWORD=' + password) && runtime.includes('TAISTO_USER=demo-admin'));
  assert.ok(runtime.includes('TAISTO_AUDIT_RETENTION_DAYS=0'));
  assert.ok(!runtime.includes('BACKUP_KEY_FILE') && !runtime.includes(dir) && !runtime.includes('exclude-me'));
  const info = JSON.parse(read('backup-info.json'));
  assert.equal(info.appVersion, '0.1.41');
  assert.equal(info.schemaVersion, 16);
  assert.deepEqual(info.contents, contents);
  assert.equal(info.trigger, 'pre-update');
  assert.equal(info.auditCount, 205);
  assert.equal(info.databaseSha256, createHash('sha256').update(fs.readFileSync(path.join(restored, 'taisto.sqlite'))).digest('hex'));
  const recent = JSON.parse(read('audit-recent.json'));
  assert.equal(recent.length, 200);
  assert.equal(recent[0].action, 'test.205');
  assert.equal(recent.at(-1).action, 'test.6');
  const copy = new DatabaseSync(path.join(restored, 'taisto.sqlite'), { readOnly: true });
  try {
    assert.equal(copy.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.equal(copy.prepare('SELECT count(*) n FROM audit_logs').get().n, 205, 'SQLite retains the complete log');
  } finally { copy.close(); }

  env.BACKUP_OAUTH_FILE = file('fake-oauth.json');
  fs.writeFileSync(env.BACKUP_OAUTH_FILE, JSON.stringify(oauth), { mode: 0o600 });
  db.exec("UPDATE drive_backup SET enabled=1, folder_id='test-destination' WHERE id=1");
  const remote = backup('pre-update', '0.1.41');
  assert.deepEqual(JSON.parse(remote.contents).runtime, [...contents.runtime, 'drive-oauth.json']);
  assert.equal(remote.drive_id, 'test-backup-id');
  const fromDrive = file('restored with OAuth');
  restore(remote, fromDrive);
  const restoredOAuth = path.join(fromDrive, 'drive-oauth.json');
  assert.deepEqual(JSON.parse(fs.readFileSync(restoredOAuth, 'utf8')), oauth);
  if (process.platform !== 'win32') {
    for (const name of ['taisto.sqlite', 'taisto-secrets.key', 'taisto.env', 'drive-oauth.json']) {
      assert.equal(fs.statSync(path.join(fromDrive, name)).mode & 0o777, 0o600);
    }
  }
});
