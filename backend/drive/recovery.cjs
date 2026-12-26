"use strict";

const fs = require("node:fs/promises");
const { createReadStream } = require("node:fs");
const { createHash } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { backupInfo } = require("../storage/backupHistory.cjs");

// Only the variables needed by a restored Taisto instance. Never copy process.env,
// the age identity, a private backup key or unrelated host credentials.
const settings = ["TAISTO_USER", "TAISTO_PASSWORD", "TAISTO_AUDIT_RETENTION_DAYS", "TAISTO_ALLOW_ANONYMOUS"];

async function sha256(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

async function readOAuth(oauthPath) {
  let credentials;
  try {
    const file = await fs.open(oauthPath, "r");
    try {
      const stat = await file.stat();
      if (!stat.isFile() || stat.size > 64 * 1024) throw new Error();
      credentials = JSON.parse(await file.readFile("utf8"));
    } finally { await file.close(); }
    for (const key of ["client_id", "client_secret", "refresh_token"]) {
      if (typeof credentials[key] !== "string" || !credentials[key].trim()) throw new Error();
    }
  } catch { throw new Error("Google Drive: invalid OAuth credentials file"); }
  const { client_id, client_secret, refresh_token } = credentials;
  return { client_id, client_secret, refresh_token };
}

function environment(source) {
  const values = {};
  for (const name of settings) {
    const value = source[name];
    if (value === undefined || value === "") continue;
    if (typeof value !== "string" || /[\r\n\0]/.test(value)) throw new Error("Cannot represent " + name + " in Docker env file");
    values[name] = value;
  }
  return values;
}

async function makeRecovery(database, bundled, recipient, { trigger, appVersion, oauthPath }) {
  const db = new DatabaseSync(database, { readOnly: true });
  let info, audit;
  try {
    info = backupInfo(db);
    if (!info.schemaVersion) throw new Error("Missing Taisto database schema");
    audit = !info.auditCount ? [] : db.prepare(`SELECT created_at, actor_type, actor_name, action, status_code, success
      FROM audit_logs ORDER BY id DESC LIMIT 200`).all();
  } finally { db.close(); }
  const metadata = { format: 1, createdAt: new Date().toISOString(), trigger, appVersion, ...info,
    bundled, databaseSha256: await sha256(database), encryption: recipient ? "age" : "aes-256-gcm" };
  const runtime = { env: environment(process.env), recipient, oauth: oauthPath ? await readOAuth(oauthPath) : null };
  return { metadata, runtime, audit };
}

async function verifyRecovery(record, database, bundled) {
  const { metadata, runtime, audit } = record;
  if (metadata?.format !== 1 || metadata.bundled !== bundled || !Array.isArray(audit) || !runtime?.env ||
      metadata.databaseSha256 !== await sha256(database)) throw new Error("Invalid Taisto recovery manifest");
  const db = new DatabaseSync(database, { readOnly: true });
  try {
    const { schemaVersion, auditCount } = backupInfo(db);
    if (schemaVersion !== metadata.schemaVersion || auditCount !== metadata.auditCount) {
      throw new Error("Recovery metadata does not match the database");
    }
  } finally { db.close(); }
}

function runtimeFiles({ metadata, runtime, audit }) {
  // Paths are never taken from an archive. Only known env variables can be
  // restored (e.g. a manifest must not inject NODE_OPTIONS into docker run).
  const lines = Object.entries(environment(runtime.env)).map(([k, v]) => k + "=" + v);
  const files = {
    "taisto.env": lines.join("\n") + "\n",
    "backup-info.json": JSON.stringify(metadata, null, 2),
    "audit-recent.json": JSON.stringify(audit, null, 2)
  };
  if (runtime.oauth) {
    const { client_id, client_secret, refresh_token } = runtime.oauth;
    if (![client_id, client_secret, refresh_token].every(v => typeof v === "string" && v.trim())) {
      throw new Error("Invalid OAuth recovery data");
    }
    files["drive-oauth.json"] = JSON.stringify({ client_id, client_secret, refresh_token });
  }
  if (runtime.recipient) {
    if (!/^age1[023456789acdefghjklmnpqrstuvwxyz]{58}$/.test(runtime.recipient)) throw new Error("Invalid age recipient");
    files["drive-age-recipient.txt"] = runtime.recipient + "\n";
  }
  return files;
}

module.exports = { makeRecovery, verifyRecovery, runtimeFiles, readOAuth, sha256 };
