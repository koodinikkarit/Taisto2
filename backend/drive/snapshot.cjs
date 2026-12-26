const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const { DatabaseSync, backup } = require('node:sqlite');
const { Worker, isMainThread, workerData } = require('node:worker_threads');
const { spawn, execFile } = require('node:child_process');
const exec = require('node:util').promisify(execFile);
const { makeRecovery, verifyRecovery, runtimeFiles, sha256 } = require('./recovery.cjs');
const { openCredential } = require('../storage/credentialCipher.cjs');
const DATABASE = 'taisto.sqlite';
const SECRET = 'taisto-secrets.key';
const MANIFEST = 'recovery.json';

// Versioned wire format: magic | IV | ciphertext | GCM tag. Magic and IV
// together are the authenticated header; no credential is stored in it.
const ARCHIVE_MAGIC = Buffer.from('TAISTO-SQLITE\x01', 'ascii');
const AGE_MAGIC = Buffer.from('age-encryption.org/v1\n', 'ascii');
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = ARCHIVE_MAGIC.length + IV_BYTES;
const HEADROOM = 256n * 1024n * 1024n;

async function requireFreeSpace(directory, needed) {
  const stat = await fsp.statfs(directory, { bigint: true });
  // frsize is the unit of the block counts where supplied. Older Node 24
  // versions expose only bsize. Use space available to the current user.
  const available = stat.bavail * (stat.frsize || stat.bsize);
  if (available < needed + HEADROOM) throw new Error('Insufficient free disk space for backup or restore (256 MiB reserve required)');
}

async function estimateSnapshotSize(sqlitePath) {
  const db = await fsp.stat(sqlitePath, { bigint: true });
  if (!db.isFile() || db.size < 100n) throw new Error('Missing or empty SQLite database');
  try {
    // The WAL can contain newly added pages not yet present in the database
    // file. Counting the full WAL is deliberately a conservative upper bound.
    return db.size + (await fsp.stat(sqlitePath + '-wal', { bigint: true })).size;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return db.size;
  }
}

async function readExactly(handle, length, position) {
  const buffer = Buffer.alloc(length);
  for (let n = 0; n < length;) {
    const { bytesRead } = await handle.read(buffer, n, length - n, position + n);
    if (!bytesRead) throw new Error('Unexpected end of file');
    n += bytesRead;
  }
  return buffer;
}

async function readKey(keyPath, local = false) {
  const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK } = fs.constants;
  const handle = await fsp.open(keyPath, O_RDONLY | O_NONBLOCK | (local ? O_NOFOLLOW : 0));
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size !== 32 || (local && stat.nlink !== 1)) throw new Error('Backup key must contain exactly 32 raw bytes');
    return await readExactly(handle, 32, 0);
  } finally {
    await handle.close();
  }
}

async function withPrivateDirectory(parent, callback) {
  const dir = await fsp.mkdtemp(path.join(parent, '.taisto-drive-'));
  try {
    await fsp.chmod(dir, 0o700);
    return await callback(dir);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
}

function checkIntegrity(db) {
  const result = db.prepare('PRAGMA integrity_check(1)').get();
  if (!result || result.integrity_check !== 'ok') throw new Error('SQLite integrity check failed');
}

// Verify the key against the frozen database, not the live instance (which
// may still have the original key cached after an on-disk replacement).
function checkCredentials(db, key) {
  const hasTable = db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?");
  if (hasTable.get('rest_api_keys')) {
    for (const { id, api_key } of db.prepare('SELECT id, api_key FROM rest_api_keys').iterate()) {
      openCredential(key, api_key, 'api:' + id);
    }
  }
  if (hasTable.get('telegram_settings')) {
    const token = db.prepare('SELECT bot_token FROM telegram_settings WHERE id=1').get()?.bot_token;
    if (token) openCredential(key, token, 'telegram');
  }
}

async function stageCredentialKey(database, sqlitePath, dir, backupKey) {
  const configured = process.env.TAISTO_SECRET_KEY_FILE;
  const filename = configured || path.join(path.dirname(path.resolve(sqlitePath)), SECRET);
  if (!path.isAbsolute(filename)) throw new Error('TAISTO_SECRET_KEY_FILE must be absolute');
  let secret;
  try {
    try { secret = await readKey(filename, !configured); }
    catch (error) {
      // Taisto creates the default key lazily on the first saved credential.
      if (configured || error.code !== 'ENOENT') throw error;
    }
    if (secret && backupKey?.equals(secret)) throw new Error('Use separate backup and credential keys');
    const db = new DatabaseSync(database, { readOnly: true });
    try { checkCredentials(db, secret); } finally { db.close(); }
    if (!secret) return false;
    await fsp.writeFile(path.join(dir, SECRET), secret, { flag: 'wx', mode: 0o600 });
    return true;
  } finally { secret?.fill(0); }
}

async function snapshotDatabase(sqlitePath, output) {
  const source = new DatabaseSync(sqlitePath, { readOnly: true });
  try {
    // Online backup reads the committed state, including uncheckpointed WAL.
    await backup(source, output);
  } finally {
    source.close();
  }
  const copy = new DatabaseSync(output);
  try {
    // The archive must restore as a standalone file, without WAL sidecars.
    copy.exec('PRAGMA journal_mode = DELETE');
    checkIntegrity(copy);
  } finally {
    copy.close();
  }
}

function runSnapshotWorker(sqlitePath, output) {
  // The synchronous integrity scan must not block live matrix control.
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, { workerData: { job: 'taisto-drive-snapshot', sqlitePath, output }, execArgv: [] });
    worker.once('error', reject);
    worker.once('exit', code => code === 0 ? resolve() : reject(new Error('SQLite snapshot worker failed')));
  });
}

async function runToFile(command, args, output) {
  // Only release the temporary output once the native tool has exited successfully.
  const file = await fsp.open(output, 'wx', 0o600);
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(command, args, {
        env: { ...process.env, TAR_OPTIONS: '' },
        stdio: ['ignore', file.fd, 'ignore'], windowsHide: true, timeout: 30 * 60 * 1000
      });
      child.once('error', () => reject(new Error('Cannot start ' + command + '; install the ' + command + ' CLI')));
      child.once('close', code => code === 0 ? resolve() : reject(new Error(command + ' failed; check the file and key')));
    });
  } finally { await file.close(); }
}

async function withEncryptedSnapshot({ sqlitePath, keyPath, recipientPath, recovery }, callback) {
  if (Boolean(keyPath) === Boolean(recipientPath)) throw new Error('Specify exactly one backup encryption method');
  const key = keyPath ? await readKey(keyPath) : null;
  try {
    return await withPrivateDirectory(os.tmpdir(), async dir => {
      let plain = path.join(dir, DATABASE);
      const size = await estimateSnapshotSize(sqlitePath);
      const overhead = bytes => recipientPath ? 1024n + (bytes / 65536n + 1n) * 16n : BigInt(HEADER_BYTES + TAG_BYTES);
      await requireFreeSpace(dir, 2n * size + overhead(size));
      await fsp.writeFile(plain, '', { flag: 'wx', mode: 0o600 });
      await runSnapshotWorker(sqlitePath, plain);
      const bundled = await stageCredentialKey(plain, sqlitePath, dir, key);
      const recipient = recipientPath ? await readRecipient(recipientPath) : null;
      const members = [DATABASE];
      const info = { bundled, contents: { archive: members, runtime: [] } };
      if (bundled || recovery) {
        if (bundled) members.push(SECRET);
        if (recovery) {
          const record = await makeRecovery(plain, bundled, recipient, recovery);
          // Use the exact tar members and restore outputs from this run. Only
          // their names, never the recovery record itself, go into history.
          members.push(MANIFEST);
          info.contents.runtime = Object.keys(runtimeFiles(record));
          record.metadata.contents = info.contents;
          const json = JSON.stringify(record);
          if (Buffer.byteLength(json) > 2 * 1024 * 1024) throw new Error('Recovery manifest too large');
          await fsp.writeFile(path.join(dir, MANIFEST), json, { flag: 'wx', mode: 0o600 });
          info.schemaVersion = record.metadata.schemaVersion;
          info.auditCount = record.metadata.auditCount;
        }
        await requireFreeSpace(dir, (await fsp.stat(plain, { bigint: true })).size + 3n * 1024n * 1024n);
        const bundle = path.join(dir, 'snapshot.tar');
        await runToFile('tar', ['-cf', '-', '-C', dir, ...members], bundle);
        for (const name of members) await fsp.unlink(path.join(dir, name));
        plain = bundle;
      }
      const archive = plain + (recipientPath ? '.age' : '.enc');
      // The live database (or other consumers of this disk) may have grown.
      const bytes = (await fsp.stat(plain, { bigint: true })).size;
      await requireFreeSpace(dir, bytes + overhead(bytes));
      if (recipientPath) {
        await runToFile('age', ['-r', recipient, plain], archive);
      } else {
        await encryptLegacy(plain, archive, key);
      }
      await fsp.unlink(plain);
      return callback(archive, info);
    });
  } finally { key?.fill(0); }
}

async function readRecipient(filename) {
  const handle = await fsp.open(filename, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > 64) throw new Error('Expected one public age recipient');
    const value = await handle.readFile('utf8');
    if (!/^age1[023456789acdefghjklmnpqrstuvwxyz]{58}(?:\r?\n)?$/.test(value)) throw new Error('Invalid public age recipient');
    return value.trim();
  } finally { await handle.close(); }
}

async function encryptLegacy(plain, archive, key) {
  const iv = crypto.randomBytes(IV_BYTES);
  const header = Buffer.concat([ARCHIVE_MAGIC, iv]);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(header);
  await fsp.writeFile(archive, header, { flag: 'wx', mode: 0o600 });
  await pipeline(fs.createReadStream(plain), cipher, fs.createWriteStream(archive, { flags: 'a' }));
  await fsp.appendFile(archive, cipher.getAuthTag());
}

async function decryptLegacy(archivePath, stage, key) {
  const handle = await fsp.open(archivePath, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size < HEADER_BYTES + 100 + TAG_BYTES) throw new Error('Not a Taisto backup');
    const header = await readExactly(handle, HEADER_BYTES, 0);
    if (!header.subarray(0, ARCHIVE_MAGIC.length).equals(ARCHIVE_MAGIC)) throw new Error('Unsupported Taisto backup format');
    const tag = await readExactly(handle, TAG_BYTES, stat.size - TAG_BYTES);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, header.subarray(ARCHIVE_MAGIC.length), { authTagLength: TAG_BYTES });
    decipher.setAAD(header);
    decipher.setAuthTag(tag);
    await pipeline(handle.createReadStream({ start: HEADER_BYTES, end: stat.size - TAG_BYTES - 1, autoClose: false }),
      decipher, fs.createWriteStream(stage, { flags: 'wx', mode: 0o600 }));
  } finally {
    await handle.close();
  }
}

async function restoreFiles(stage, destination, dir, restoreRuntime) {
  const file = await fsp.open(stage, 'r');
  let sqlite;
  try {
    sqlite = (await readExactly(file, 16, 0)).equals(Buffer.from('SQLite format 3\0'));
    if (!sqlite && !(await readExactly(file, 5, 257)).equals(Buffer.from('ustar'))) {
      throw new Error('Unsupported Taisto backup payload');
    }
  } finally { await file.close(); }
  const database = sqlite ? stage : path.join(dir, DATABASE);
  const secret = path.join(dir, SECRET);
  let record, bundled = false;
  const outputs = [];
  if (!sqlite) {
    // Never let tar create paths from an archive. Only read fixed, unique members.
    const options = { windowsHide: true, timeout: 1800000, maxBuffer: 2 * 1024 * 1024,
      env: { ...process.env, TAR_OPTIONS: '' } };
    const listing = await exec('tar', ['-tf', stage], options);
    const members = listing.stdout.trimEnd().split(/\r?\n/);
    if (!members.includes(DATABASE) || new Set(members).size !== members.length ||
        members.some(name => ![DATABASE, SECRET, MANIFEST].includes(name))) {
      throw new Error('Invalid Taisto backup files');
    }
    await requireFreeSpace(dir, (await fsp.stat(stage, { bigint: true })).size);
    bundled = members.includes(SECRET);
    if (members.includes(MANIFEST)) {
      const json = await exec('tar', ['-xOf', stage, MANIFEST], options);
      try { record = JSON.parse(json.stdout); }
      catch { throw new Error('Invalid Taisto recovery manifest'); }
    } else if (!bundled) throw new Error('Missing Taisto credential key');
    if (bundled) {
      await runToFile('tar', ['-xOf', stage, SECRET], secret);
      outputs.push(SECRET);
    }
    await runToFile('tar', ['-xOf', stage, DATABASE], database);
    if ((await fsp.stat(database)).size < 100) throw new Error('Empty database in Taisto backup');
  }
  const db = new DatabaseSync(database, { readOnly: true });
  try {
    checkIntegrity(db);
    if (!sqlite) {
      const key = bundled ? await readKey(secret, true) : null;
      try { checkCredentials(db, key); } finally { key?.fill(0); }
    }
  } finally { db.close(); }
  if (record) await verifyRecovery(record, database, bundled);
  if (restoreRuntime) {
    if (!record) throw new Error('No runtime data in this legacy backup; omit --restore-runtime');
    for (const [name, data] of Object.entries(runtimeFiles(record))) {
      await fsp.writeFile(path.join(dir, name), data, { mode: 0o600, flag: 'wx' });
      outputs.push(name);
    }
  }
  // link() is exclusive. Publish the DB last, and roll back only the files
  // created by this invocation if any sibling name is already in use.
  const created = [];
  try {
    for (const name of outputs) {
      const target = path.join(path.dirname(destination), name);
      await fsp.link(path.join(dir, name), target);
      created.push(target);
    }
    await fsp.link(database, destination);
  } catch (error) {
    for (const target of created) await fsp.unlink(target);
    throw error;
  }
  return destination;
}

async function restoreBackup({ archivePath, keyPath, identityPath, outputPath, restoreRuntime = false, expectedSha256 }) {
  const destination = path.resolve(outputPath);
  if (path.basename(destination).toLowerCase() === SECRET) throw new Error('Choose a separate SQLite filename');
  // Refuse existing destinations and orphaned sidecars. link() below also
  // prevents replacing a destination created while decryption was running.
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    try { await fsp.lstat(destination + suffix); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    throw new Error('Restore requires a new SQLite filename without existing sidecars');
  }
  if (Boolean(keyPath) === Boolean(identityPath)) throw new Error('Specify exactly one recovery key or age identity');
  if (expectedSha256 !== undefined && (!/^[\da-f]{64}$/i.test(expectedSha256) ||
      expectedSha256.toLowerCase() !== await sha256(archivePath))) throw new Error('Encrypted backup SHA-256 mismatch');
  const archive = await fsp.stat(archivePath);
  if (!archive.isFile() || archive.size < 100) throw new Error('Not a Taisto backup');
  await requireFreeSpace(path.dirname(destination), BigInt(archive.size));
  const key = keyPath ? await readKey(keyPath) : null;
  try {
    return await withPrivateDirectory(path.dirname(destination), async dir => {
      const stage = path.join(dir, 'restore.sqlite');
      if (identityPath) {
        await runToFile('age', ['-d', '-i', path.resolve(identityPath), path.resolve(archivePath)], stage);
      } else {
        await decryptLegacy(archivePath, stage, key);
      }
      if ((await fsp.stat(stage)).size < 100) throw new Error('Not a SQLite database');
      // Only open authenticated plaintext as a database; never publish an
      // unverified or partial file to the operator's destination.
      return restoreFiles(stage, destination, dir, restoreRuntime);
    });
  } finally {
    key?.fill(0);
  }
}

if (!isMainThread && workerData && workerData.job === 'taisto-drive-snapshot') {
  snapshotDatabase(workerData.sqlitePath, workerData.output).catch(error => {
    // Report failure through the worker's error event, not via stdout/stderr.
    process.nextTick(() => { throw error; });
  });
}

module.exports = { ARCHIVE_MAGIC, AGE_MAGIC, withEncryptedSnapshot, restoreBackup, requireFreeSpace };
