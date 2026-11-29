import assert from "assert";
import fs from "fs";
import os from "os";
import path from "path";
import { EventEmitter } from "events";
import { DatabaseSync } from "node:sqlite";
import { auditHttpMutations } from "../backend/audit";
import {
  initializeDatabaseStorage,
  appendAuditLog,
  listAuditLogs,
  closeDatabaseStorage,
  subscribeAuditLog
} from "../backend/storage/SqliteStorage";

const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "taisto-audit-filter-test-"));
const previousRetention = process.env.TAISTO_AUDIT_RETENTION_DAYS;

try {
  // Filtering, not retention, is under test: keep the dated fixtures available.
  process.env.TAISTO_AUDIT_RETENTION_DAYS = "0";
  const sqlitePath = path.join(temporaryDirectory, "taisto.sqlite");
  initializeDatabaseStorage({ sqlitePath });
  appendAuditLog({ createdAt: "2026-08-15T10:00:00.000Z", actorType: "user", actorName: "admin", action: "user.create", path: "/settings/users/data", method: "POST", statusCode: 201, success: true, ipAddress: "127.0.0.1" });
  appendAuditLog({ createdAt: "2026-08-16T10:00:00.000Z", actorType: "api_key", actorName: "companion", action: "con-groups.execute", path: "/rest/con-groups/1/execute", method: "POST", statusCode: 403, success: false, ipAddress: "10.0.0.5" });

  assert.strictEqual(listAuditLogs().total, 2);
  assert.strictEqual(listAuditLogs({ search: "companion" }).total, 1);
  assert.strictEqual(listAuditLogs({ action: "user." }).rows[0].action, "user.create");
  assert.strictEqual(listAuditLogs({ success: "false" }).rows[0].statusCode, 403);
  assert.strictEqual(listAuditLogs({ actorType: "user" }).total, 1);
  assert.strictEqual(listAuditLogs({ from: "2026-08-16T00:00:00.000Z" }).total, 1);
  assert.strictEqual(listAuditLogs({ to: "2026-08-15T23:59:59.999Z" }).total, 1);

  const forwarded = [];
  const unsubscribe = subscribeAuditLog(entry => forwarded.push(entry));
  try {
    const audit = auditHttpMutations();
    const record = (route, statusCode, actorType, options = {}) => {
      const req = { method: "POST", path: route, ip: options.ip || "127.0.0.1", body: { password: "redacted-value" },
        auditActor: { type: actorType, name: actorType }, auditDenied: options.denied };
      const res = new EventEmitter();
      res.statusCode = statusCode;
      audit(req, res, () => {});
      res.emit("finish");
    };
    record(`/rest/${"demo".repeat(256)}?token=excluded`, 401, "invalid_api_key");
    record("/rest/other", 401, "invalid_api_key", { ip: "192.0.2.2" });
    record("/rest/con-groups", 201, "api_key");
    record("/settings/users/data", 302, "unauthenticated", { denied: true });
    const socketDenial = { method: "WEBSOCKET", action: "fixture.command", statusCode: 401, actorType: "websocket",
      success: false, sampledDenial: true, denialSurface: "websocket" };
    assert.ok(appendAuditLog(socketDenial));
    assert.strictEqual(appendAuditLog({ ...socketDenial, ipAddress: "192.0.2.3" }), null);
    const rows = listAuditLogs().rows;
    const sampled = rows.filter(row => row.details.sampledDenial);
    assert.strictEqual(sampled.length, 3, "different targets and IPs share one budget per surface");
    assert.strictEqual(sampled.find(row => row.actorType === "invalid_api_key").path.length, 512);
    assert.strictEqual(sampled.find(row => row.statusCode === 302).success, false);
    assert.ok(sampled.every(row => !JSON.stringify(row).includes("redacted-value")));
    assert.strictEqual(forwarded.length, 1, "only the action event reached the audit subscriber");
    assert.strictEqual(forwarded[0].action, "con-groups.create");
    assert.strictEqual(rows.find(row => row.action === "con-groups.create").details.body.password, "[redacted]");
  } finally { unsubscribe(); }

  // Seed a full denial history directly in the temporary database; exercise the
  // storage budget without repeatedly calling the application or waiting for the window.
  const db = new DatabaseSync(sqlitePath);
  try {
    const old = new Date(Date.now() - 2 * 86400000).toISOString();
    db.prepare(`WITH RECURSIVE fixture(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM fixture WHERE n < 1025)
      INSERT INTO audit_logs (created_at, actor_type, action, method, path, status_code, success, sampled_denial)
      SELECT ?, 'unauthenticated', 'fixture.action', 'POST', '/fixture', 403, 0, 1 FROM fixture`).run(old);
    assert.strictEqual(db.prepare("SELECT count(*) AS total FROM audit_logs WHERE sampled_denial = 1").get().total, 1024);
    assert.strictEqual(db.prepare("SELECT count(*) AS total FROM audit_logs WHERE sampled_denial = 0").get().total, 3);
    process.env.TAISTO_AUDIT_RETENTION_DAYS = "1";
    assert.strictEqual(listAuditLogs({ action: "fixture.action" }).total, 0, "normal date retention also expires denial samples");
  } finally { db.close(); }
  console.log("Audit log filters, sampled denials, forwarding and retention tests passed");
} finally {
  if (previousRetention === undefined) delete process.env.TAISTO_AUDIT_RETENTION_DAYS;
  else process.env.TAISTO_AUDIT_RETENTION_DAYS = previousRetention;
  closeDatabaseStorage();
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
}
