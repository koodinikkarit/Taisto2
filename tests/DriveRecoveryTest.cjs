'use strict';
// Disaster recovery drill with a temporary identity. No connection to Google,
// Telegram or real equipment; the original database is completely separate.
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomBytes } = require('node:crypto');
const store = require('../backend/storage/SqliteStorage');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'taisto-recovery-'));
const file = name => path.join(root, name);
const original = file('original');
const restored = file('restored');
const identity = file('test-identity.txt');
const recipient = file('recipient.txt');
const oauth = file('oauth.json');
const run = (binary, args) => execFileSync(binary, args, { stdio: 'pipe', timeout: 30000 }).toString();
const token = '123456789:abcdefghijklmnopqrstuvwxyz_0123456789';
const api = randomBytes(32).toString('base64url');
const password = randomBytes(24).toString('hex');
for (const name of Object.keys(process.env)) if (/^(TAISTO_|BACKUP_)/.test(name)) delete process.env[name];
try {
  run('age-keygen', ['-o', identity]);
  fs.writeFileSync(recipient, run('age-keygen', ['-y', identity]));
  fs.writeFileSync(oauth, JSON.stringify({ client_id: 'test', client_secret: 'secret', refresh_token: 'refresh' }));
  const sqlitePath = path.join(original, 'taisto.sqlite');
  const env = { TAISTO_DATABASE_PATH: sqlitePath, TAISTO_PASSWORD: password,
    BACKUP_AGE_RECIPIENT_FILE: recipient, BACKUP_OAUTH_FILE: oauth };
  Object.assign(process.env, env);
  store.initializeDatabaseStorage({ sqlitePath });
  store.saveDatabase({ restApiKeys: [{ id: 7, key: api }] });
  store.createUser({ username: 'operator', password, role: 'admin' });
  store.saveTelegramConfig({ enabled: true, token, allowedUserIds: '123', auditEnabled: true, auditChatId: '-1001234567890' });
  const result = run(process.execPath, ['-r', './tests/fixtures/mock-drive.cjs', 'scripts/backup.cjs', '--output-dir', file('backups')]);
  const [entry] = store.getBackupHistory();
  assert.deepEqual(entry.contents, {
    archive: ['taisto.sqlite', 'taisto-secrets.key', 'recovery.json'],
    runtime: ['taisto.env', 'backup-info.json', 'audit-recent.json', 'drive-oauth.json', 'drive-age-recipient.txt']
  });
  assert.ok(result.includes(entry.sha256) && entry.trigger === 'cli' && entry.filename.endsWith('.tar.age'));
  store.closeDatabaseStorage();
  for (const name of Object.keys(env)) delete process.env[name];
  fs.mkdirSync(restored, { mode: 0o700 });
  const out = path.join(restored, 'taisto.sqlite');
  run(process.execPath, ['scripts/restore-drive-backup.cjs', '--archive', file('backups/' + entry.filename),
    '--identity', identity, '--sha256', entry.sha256, '--output', out, '--restore-runtime']);
  const read = name => fs.readFileSync(path.join(restored, name), 'utf8');
  assert.deepEqual(JSON.parse(read('backup-info.json')).contents, entry.contents);
  assert.ok(entry.contents.runtime.every(name => fs.existsSync(path.join(restored, name))));
  assert.equal(read('drive-age-recipient.txt').trim(), fs.readFileSync(recipient, 'utf8').trim());
  assert.equal(JSON.parse(read('drive-oauth.json')).refresh_token, 'refresh');
  assert.ok(read('taisto.env').includes('TAISTO_PASSWORD=' + password));
  const recovered = store.initializeDatabaseStorage({ sqlitePath: out });
  assert.equal(store.authenticateUser('operator', password)?.role, 'admin');
  assert.ok(recovered.restApiKeys[0].key === api);
  assert.ok(store.getTelegramConfig().botToken === token);
  console.log('Full age recovery passed: account login, REST key, Telegram, runtime and OAuth');
} finally {
  store.closeDatabaseStorage();
  fs.rmSync(root, { recursive: true, force: true });
}
