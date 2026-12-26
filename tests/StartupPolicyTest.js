import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { closeDatabaseStorage, createUser, initializeDatabaseStorage, updateUser } from "../backend/storage/SqliteStorage";

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taisto-startup-"));
const sqlitePath = path.join(directory, "test.sqlite");

function startup(password, anonymous, expected) {
  // Intercept the listen call itself, never opening an actual service port.
  const result = spawnSync(process.execPath, ["-r", "@babel/register", "-e", `
    require("node:http").Server.prototype.listen = () => process.exit(42);
    require("./app.js");
  `], {
    cwd: path.resolve(__dirname, ".."), encoding: "utf8", timeout: 20000,
    env: { ...process.env, NODE_ENV: "production", TAISTO_DATABASE_PATH: sqlitePath,
      TAISTO_JSON_DATABASE_PATH: path.join(directory, "missing.json"),
      TAISTO_PASSWORD: password, TAISTO_ALLOW_ANONYMOUS: anonymous }
  });
  assert.equal(result.status, expected ? 42 : 1, result.stderr);
  if (!expected) assert.match(result.stderr, /TAISTO_PASSWORD/);
}

try {
  startup("", "", false);
  startup("", "yes", false);
  startup("   ", "true", false);
  startup("", "true", true);
  startup("test-password", "", true);
  initializeDatabaseStorage({ sqlitePath });
  const admin = createUser({ username: "test-admin", password: "example-password", role: "admin" });
  closeDatabaseStorage();
  startup("", "", true);
  initializeDatabaseStorage({ sqlitePath });
  updateUser(admin.id, { role: "user" }, { allowNoAdmin: true });
  closeDatabaseStorage();
  startup("", "true", false);
  startup("test-password", "", true);
  console.log("Startup admin, fallback and explicit anonymous policy passed");
} finally {
  closeDatabaseStorage();
  fs.rmSync(directory, { recursive: true, force: true });
}
