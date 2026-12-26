const { parseArgs } = require('node:util');
const { restoreBackup } = require('../backend/drive/snapshot.cjs');

const usage = 'Usage: node scripts/restore-drive-backup.cjs --archive FILE (--key FILE | --identity AGE_FILE) --output NEW_SQLITE [--sha256 HEX] [--restore-runtime]';

async function main() {
  const { values } = parseArgs({ options: {
    'restore-runtime': { type: 'boolean' }, sha256: { type: 'string' },
    archive: { type: 'string' }, key: { type: 'string' }, identity: { type: 'string' }, output: { type: 'string' }, help: { type: 'boolean' }
  } });
  if (values.help) { console.log(usage); return; }
  if (!values.archive || Boolean(values.key) === Boolean(values.identity) || !values.output) throw new Error(usage);
  await restoreBackup({ archivePath: values.archive, keyPath: values.key, identityPath: values.identity,
    outputPath: values.output, restoreRuntime: values['restore-runtime'], expectedSha256: values.sha256 });
  console.log('SQLite backup authenticated, checked and restored to the new output file.');
  if (values['restore-runtime']) console.log('Private runtime files written beside the database. Keep them outside version control.');
}

main().catch(error => { console.error('Restore failed:', error.message); process.exitCode = 1; });
