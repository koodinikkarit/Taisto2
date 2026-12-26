const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { withEncryptedSnapshot, restoreBackup } = require('../backend/drive/snapshot.cjs');

async function main() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'taisto-drive-age-'));
  const file = name => path.join(dir, name);
  const run = (binary, args, input) => execFileSync(binary, args, { input, stdio: 'pipe', timeout: 15000 });
  const sqlitePath = file('live.sqlite'), archivePath = file('backup.sqlite.age');
  const recipientPath = file('recipient.txt'), identityPath = file('identity.txt');
  const keyPath = file('legacy.key'), otherIdentity = file('other.txt');
  const outputPath = file('restored.sqlite');
  const secret = 'fixture that should only appear in the decrypted database';
  const configuredKey = process.env.TAISTO_SECRET_KEY_FILE;
  delete process.env.TAISTO_SECRET_KEY_FILE;
  let live;
  try {
    run('age-keygen', ['-o', identityPath]);
    run('age-keygen', ['-o', otherIdentity]);
    const recipient = run('age-keygen', ['-y', identityPath]).toString().trim();
    await fs.writeFile(recipientPath, recipient + '\n');
    await fs.writeFile(keyPath, randomBytes(32), { mode: 0o600 });
    live = new DatabaseSync(sqlitePath);
    live.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; CREATE TABLE test(event TEXT, data BLOB); PRAGMA wal_checkpoint(TRUNCATE)');
    // Keep an uncheckpointed row and enough bytes to span multiple age chunks.
    live.prepare('INSERT INTO test VALUES (?, ?)').run(secret, randomBytes(128 * 1024));

    let staging;
    await withEncryptedSnapshot({ sqlitePath, recipientPath }, async encrypted => {
      assert.match(encrypted, /\.sqlite\.age$/);
      staging = path.dirname(encrypted);
      assert.deepEqual(await fs.readdir(staging), [path.basename(encrypted)]);
      await fs.copyFile(encrypted, archivePath);
    });
    await assert.rejects(fs.stat(staging), { code: 'ENOENT' });
    const archive = await fs.readFile(archivePath);
    assert.ok(archive.toString('ascii', 0, 22).startsWith('age-encryption.org/v1\n'));
    assert.ok(!archive.includes(secret));

    // Both Taisto and the standalone native tool must open exactly the same bytes.
    const native = run('age', ['-d', '-i', identityPath, archivePath]);
    await restoreBackup({ archivePath, identityPath, outputPath });
    assert.deepEqual(await fs.readFile(outputPath), native);
    const restored = new DatabaseSync(outputPath, { readOnly: true });
    try { assert.equal(restored.prepare('SELECT event FROM test').get().event, secret); }
    finally { restored.close(); }
    await assert.rejects(restoreBackup({ archivePath, identityPath, outputPath }));
    assert.deepEqual(await fs.readFile(outputPath), native);

    const external = file('native.sqlite.age'), cliOut = file('cli output.sqlite');
    run('age', ['-r', recipient, '-o', external, outputPath]);
    run(process.execPath, [path.resolve(__dirname, '../scripts/restore-drive-backup.cjs'),
      '--archive', external, '--identity', identityPath, '--output', cliOut]);
    assert.deepEqual(await fs.readFile(cliOut), native);

    const invalid = file('invalid.txt');
    await fs.writeFile(invalid, 'age1invalid');
    for (const options of [{ recipientPath: invalid }, { recipientPath: identityPath }, { recipientPath, keyPath }]) {
      let uploaded = false;
      await assert.rejects(withEncryptedSnapshot({ sqlitePath, ...options }, () => { uploaded = true; }));
      assert.equal(uploaded, false);
    }

    const damaged = file('damaged.sqlite.age'), notSqlite = file('plain.sqlite.age');
    archive[archive.length - 1] ^= 0xff;
    await fs.writeFile(damaged, archive);
    run('age', ['-r', recipient, '-o', notSqlite], Buffer.alloc(1024, 65));
    const fresh = file('new.sqlite');
    for (const options of [{ identityPath: otherIdentity }, { archivePath: damaged }, { archivePath: notSqlite }, { keyPath }]) {
      await assert.rejects(restoreBackup({ archivePath, identityPath, outputPath: fresh, ...options }));
      await assert.rejects(fs.stat(fresh), { code: 'ENOENT' });
    }

    // An explicitly mounted key takes precedence. Recovery needs only the archive and age identity.
    const mountedKey = file('custom secret.key'), credentialKey = randomBytes(32);
    await fs.writeFile(file('taisto-secrets.key'), randomBytes(32), { mode: 0o600 });
    await fs.writeFile(mountedKey, credentialKey, { mode: 0o600 });
    process.env.TAISTO_SECRET_KEY_FILE = mountedKey;
    const bundle = file('backup.tar.age');
    await withEncryptedSnapshot({ sqlitePath, recipientPath }, async encrypted => {
      assert.match(encrypted, /\.tar\.age$/);
      assert.deepEqual(await fs.readdir(path.dirname(encrypted)), [path.basename(encrypted)]);
      await fs.copyFile(encrypted, bundle);
    });
    delete process.env.TAISTO_SECRET_KEY_FILE;
    await fs.unlink(mountedKey);
    const bytes = await fs.readFile(bundle);
    assert.ok(!bytes.includes(credentialKey) && !bytes.includes(secret));
    const tar = run('age', ['-d', '-i', identityPath, bundle]);
    assert.deepEqual(run('tar', ['-tf', '-'], tar).toString().trim().split(/\r?\n/).sort(), ['taisto-secrets.key', 'taisto.sqlite']);
    const recovered = file('recovered/custom.sqlite'), restoredKey = file('recovered/taisto-secrets.key');
    await fs.mkdir(path.dirname(recovered), { mode: 0o700 });
    await assert.rejects(restoreBackup({ archivePath: bundle, identityPath: otherIdentity, outputPath: recovered }));
    assert.deepEqual(await fs.readdir(path.dirname(recovered)), []);
    run(process.execPath, [path.resolve(__dirname, '../scripts/restore-drive-backup.cjs'),
      '--archive', bundle, '--identity', identityPath, '--output', recovered]);
    assert.deepEqual(await fs.readFile(recovered), native);
    assert.deepEqual(await fs.readFile(restoredKey), credentialKey);
    if (process.platform !== 'win32') assert.equal((await fs.stat(restoredKey)).mode & 0o777, 0o600);
    assert.ok(!(await fs.readdir(dir)).some(name => name.startsWith('.taisto-drive-')));
    console.log('Drive age backup, native interoperability and authenticated restore tests passed');
  } finally {
    if (configuredKey === undefined) delete process.env.TAISTO_SECRET_KEY_FILE;
    else process.env.TAISTO_SECRET_KEY_FILE = configuredKey;
    live?.close();
    await fs.rm(dir, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
