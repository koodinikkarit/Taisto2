'use strict';

// Intentionally independent of the app bootstrap: pre-update must copy the
// existing schema before the new image can run a single migration.
const path = require('node:path');
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const { randomUUID } = require('node:crypto');
const { parseArgs } = require('node:util');
const { DatabaseSync } = require('node:sqlite');
const { withEncryptedSnapshot, requireFreeSpace } = require('../backend/drive/snapshot.cjs');
const { uploadBackup } = require('../backend/drive/upload.cjs');
const { sha256 } = require('../backend/drive/recovery.cjs');
const { ensureHistory, recordBackup } = require('../backend/storage/backupHistory.cjs');

const usage = 'node scripts/backup.cjs [--output-dir DIR] [--trigger cli|pre-update|post-update] [--app-version VERSION]';

async function saveLocal(file, outputDir, filename) {
  const bytes = (await fs.stat(file)).size;
  await requireFreeSpace(outputDir, BigInt(bytes));
  const destination = path.join(outputDir, filename);
  const digest = await sha256(file);
  // Never publish a partial archive, even on a full disk or concurrent run.
  const temp = await fs.mkdtemp(path.join(outputDir, '.taisto-save-'));
  const stage = path.join(temp, 'archive');
  try {
    await fs.copyFile(file, stage, constants.COPYFILE_EXCL);
    await fs.chmod(stage, 0o600);
    const copy = await fs.open(stage, 'r+');
    try { await copy.sync(); } finally { await copy.close(); }
    if (await sha256(stage) !== digest) throw new Error('Local backup verification failed');
    await fs.link(stage, destination);
    if (process.platform !== 'win32') {
      const dir = await fs.open(outputDir, 'r');
      try { await dir.sync(); } finally { await dir.close(); }
    }
    return { sha256: digest, bytes };
  } finally { await fs.rm(temp, { recursive: true, force: true }); }
}

function destinationFor(sqlitePath) {
  const db = new DatabaseSync(sqlitePath, { readOnly: true });
  try {
    if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='drive_backup' AND type='table'").get()) return {};
    return db.prepare('SELECT enabled, folder_id AS folderId FROM drive_backup WHERE id=1').get() || {};
  } finally { db.close(); }
}

function record(sqlitePath, receipt) {
  const db = new DatabaseSync(sqlitePath, { timeout: 5000 });
  try {
    db.exec('BEGIN IMMEDIATE');
    ensureHistory(db);
    recordBackup(db, { ...receipt, timestamp: new Date().toISOString() });
    db.exec('COMMIT');
  } finally { db.close(); }
}

async function main() {
  const { values } = parseArgs({ options: {
    'output-dir': { type: 'string' }, 'app-version': { type: 'string' },
    trigger: { type: 'string', default: 'cli' }, help: { type: 'boolean' }
  } });
  if (values.help) return console.log(usage);
  const trigger = values.trigger;
  const appVersion = values['app-version'] || require('../package.json').version;
  if (!['cli', 'pre-update', 'post-update'].includes(trigger) || !/^[\w.+-]{1,80}$/.test(appVersion)) throw new Error(usage);
  const sqlitePath = path.resolve(process.env.TAISTO_DATABASE_PATH || 'database/taisto.sqlite');
  const outputDir = path.resolve(values['output-dir'] || path.join(path.dirname(sqlitePath), 'backups'));
  const { BACKUP_KEY_FILE: keyPath, BACKUP_AGE_RECIPIENT_FILE: recipientPath, BACKUP_OAUTH_FILE: oauthPath } = process.env;
  if (Boolean(keyPath) === Boolean(recipientPath)) throw new Error('Specify BACKUP_AGE_RECIPIENT_FILE or BACKUP_KEY_FILE');
  const db = await fs.lstat(sqlitePath);
  if (!db.isFile() || db.nlink !== 1) throw new Error('Expected a regular database file');
  const { enabled, folderId } = destinationFor(sqlitePath);
  await fs.mkdir(outputDir, { mode: 0o700, recursive: true });
  const dir = await fs.lstat(outputDir);
  if (!dir.isDirectory() || (process.platform !== 'win32' && (dir.mode & 0o077))) throw new Error('Use a private backup directory (0700)');
  const filename = 'taisto-' + trigger + '-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID() +
    (recipientPath ? '.tar.age' : '.tar.enc');
  const recovery = { trigger, appVersion, oauthPath };
  const entry = { filename, trigger, appVersion, error: 'Snapshot or encryption failed' };
  try {
    await withEncryptedSnapshot({ sqlitePath, keyPath, recipientPath, recovery }, async (filePath, info) => {
      Object.assign(entry, info, await saveLocal(filePath, outputDir, filename));
      console.log(filename, entry.bytes, 'bytes; SHA-256:', entry.sha256, 'schema:', entry.schemaVersion);
      entry.error = 'Drive upload or verification failed; check credentials and folder access';
      if (enabled && !folderId) throw new Error('Missing Drive folder');
      if (folderId) {
        if (!oauthPath) throw new Error('Missing OAuth file for configured Drive folder');
        const uploaded = await uploadBackup({ filePath, filename, folderId, oauthPath });
        if (uploaded.sha256 !== entry.sha256 || uploaded.size !== entry.bytes) throw new Error('Drive copy mismatch');
        entry.driveId = uploaded.id;
        console.log('Drive upload verified');
      }
      entry.error = '';
    });
  } finally {
    // Never update a pre-migration DB if snapshot creation itself failed.
    if (entry.sha256) record(sqlitePath, entry);
  }
}
main().catch(error => { console.error('Backup failed:', error.message); process.exitCode = 1; });
