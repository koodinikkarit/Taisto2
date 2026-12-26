import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// A database or JSON export alone must not disclose reusable integration credentials.
const prefix = "taisto:v1:";
const keyBytes = 32;
const ivBytes = 12;
const tagBytes = 16;

export function protectFile(filename, create = false) {
  const { O_RDWR, O_CREAT, O_NOFOLLOW, O_NONBLOCK } = fs.constants;
  let fd;
  try {
    fd = fs.openSync(filename, O_RDWR | (create ? O_CREAT : 0) | O_NOFOLLOW | O_NONBLOCK, 0o600);
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1) throw new Error("Expected a private regular file: " + filename);
    if (process.platform !== "win32" && (stat.mode & 0o777) !== 0o600) fs.fchmodSync(fd, 0o600);
  } catch (error) {
    if (create || error.code !== "ENOENT") throw error;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function loadKey(filename, local, create) {
  if (local && create && !fs.existsSync(filename)) {
    // Never overwrite an existing key, including on concurrent first startup.
    fs.writeFileSync(filename, crypto.randomBytes(keyBytes), { flag: "wx", mode: 0o600, flush: true });
  }
  if (local) protectFile(filename);
  const stat = fs.statSync(filename);
  if (!stat.isFile() || stat.size !== keyBytes) {
    throw new Error("Taisto credential key must be a regular file containing 32 raw bytes.");
  }
  const bytes = fs.readFileSync(filename);
  if (bytes.length !== keyBytes) throw new Error("Invalid Taisto credential key length");
  return bytes;
}

export function createCredentialStore(sqliteFile) {
  const configured = process.env.TAISTO_SECRET_KEY_FILE;
  const filename = configured || path.join(path.dirname(sqliteFile), "taisto-secrets.key");
  if (!path.isAbsolute(filename)) throw new Error("TAISTO_SECRET_KEY_FILE must be absolute");
  const driveKey = process.env.BACKUP_KEY_FILE;
  if (driveKey) {
    const backup = fs.statSync(driveKey, { bigint: true, throwIfNoEntry: false });
    const secret = fs.statSync(filename, { bigint: true, throwIfNoEntry: false });
    if (path.resolve(driveKey) === path.resolve(filename) ||
        (backup && secret && backup.dev === secret.dev && backup.ino === secret.ino)) {
      throw new Error("Drive backups and Taisto credentials require separate keys");
    }
  }
  let key = configured || fs.existsSync(filename) ? loadKey(filename, !configured, false) : null;
  return {
    filename,
    seal(value, context) {
      if (typeof value !== "string" || !value) throw new Error("Invalid Taisto credential");
      if (!key) key = loadKey(filename, true, true);
      const iv = crypto.randomBytes(ivBytes);
      const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from(prefix + context));
      return prefix + Buffer.concat([iv, cipher.update(value, "utf8"), cipher.final(), cipher.getAuthTag()]).toString("base64url");
    },
    open(value, context) {
      if (typeof value !== "string" || !value.startsWith(prefix)) throw new Error("Expected an encrypted Taisto credential");
      const data = Buffer.from(value.slice(prefix.length), "base64url");
      if (data.length <= ivBytes + tagBytes || prefix + data.toString("base64url") !== value) {
        throw new Error("Invalid encrypted Taisto credential");
      }
      try {
        if (!key) key = loadKey(filename, true, false);
        const decipher = crypto.createDecipheriv("aes-256-gcm", key, data.subarray(0, ivBytes), { authTagLength: tagBytes });
        decipher.setAAD(Buffer.from(prefix + context));
        decipher.setAuthTag(data.subarray(-tagBytes));
        return Buffer.concat([decipher.update(data.subarray(ivBytes, -tagBytes)), decipher.final()]).toString("utf8");
      } catch {
        throw new Error("Cannot read Taisto credentials. Restore the original taisto-secrets.key or check TAISTO_SECRET_KEY_FILE.");
      }
    },
    close() { key?.fill(0); }
  };
}
