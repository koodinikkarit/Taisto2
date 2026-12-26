const crypto = require("node:crypto");

const prefix = "taisto:v1:";
const keyBytes = 32;
const ivBytes = 12;
const tagBytes = 16;

function openCredential(key, value, context) {
  if (typeof value !== "string" || !value.startsWith(prefix)) throw new Error("Expected an encrypted Taisto credential");
  const data = Buffer.from(value.slice(prefix.length), "base64url");
  if (data.length <= ivBytes + tagBytes || prefix + data.toString("base64url") !== value) {
    throw new Error("Invalid encrypted Taisto credential");
  }
  try {
    if (!key) throw new Error("Missing credential key");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, data.subarray(0, ivBytes), { authTagLength: tagBytes });
    decipher.setAAD(Buffer.from(prefix + context));
    decipher.setAuthTag(data.subarray(-tagBytes));
    return Buffer.concat([decipher.update(data.subarray(ivBytes, -tagBytes)), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Cannot read Taisto credentials. Restore the original taisto-secrets.key or check TAISTO_SECRET_KEY_FILE.");
  }
}

module.exports = { prefix, keyBytes, ivBytes, openCredential };
