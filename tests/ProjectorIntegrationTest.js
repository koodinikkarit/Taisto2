import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const listen = async server => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
};
const close = server => new Promise(resolve => server.close(resolve));

async function run() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "taisto-projector-http-"));
  const requests = [];
  const device = http.createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    requests.push({ method: req.method, path: req.url, body: JSON.parse(body) });
    const check = requests.at(-1).body.req.type === "get";
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(check ? { current_power_is_on: false, current_input: "input2", label: { input1: "Private input", input2: "Demo HDMI" } } : {}));
  });
  let child, base, logs = "";
  async function start(password) {
    const reservation = net.createServer();
    const port = await listen(reservation);
    await close(reservation);
    base = "http://127.0.0.1:" + port;
    child = spawn(process.execPath, ["-r", "@babel/register", "app.js", "-p", String(port)], {
      cwd: path.resolve(__dirname, ".."), stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, NODE_ENV: "production", TAISTO_USER: "operator-admin", TAISTO_PASSWORD: password,
        TAISTO_ALLOW_ANONYMOUS: String(!password),
        TAISTO_JSON_DATABASE_PATH: path.join(dir, "missing.json"), TAISTO_DATABASE_PATH: path.join(dir, "test.sqlite") }
    });
    child.stdout.on("data", b => { logs += b; });
    child.stderr.on("data", b => { logs += b; });
    for (const end = Date.now() + 15000; Date.now() < end && child.exitCode === null; await delay(40)) {
      try { if ((await fetch(base + "/auth/status")).ok) return; } catch { /* starting */ }
    }
    throw new Error("Test app did not start: " + logs);
  }
  async function stop() {
    if (child && child.exitCode === null && !child.signalCode) {
      const exited = once(child, "exit"); child.kill(); await exited;
    }
    child = null;
  }
  const config = "/settings/projector/config", status = "/projector/status", command = "/projector/command";
  const publicStatus = "/projector/public-status";
  const disabled = { enabled: false, powerOn: null, currentInput: null, labels: {} };
  const visible = { enabled: true, powerOn: false, currentInput: "input2", labels: { input2: "Demo HDMI" } };
  const keyConfig = "/settings/api-key/config";
  const call = (method, route, cookie, data, key) => fetch(base + route, {
    method, redirect: "manual", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...(key ? { "x-api-key": key } : {}) },
    body: data === undefined ? undefined : JSON.stringify(data)
  });
  const cookieOf = res => res.headers.get("set-cookie").split(";")[0];
  async function login(username, password) {
    const res = await fetch(base + "/login", { method: "POST", redirect: "manual",
      body: new URLSearchParams({ username, password, next: "/projector" }) });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "/projector");
    return cookieOf(res);
  }
  try {
    const port = await listen(device);
    await start("");
    for (const route of [config, status, "/settings/projector"]) assert.equal((await call("GET", route)).status, 403);
    assert.equal((await call("GET", "/projector")).status, 200);
    assert.deepEqual(await (await call("GET", publicStatus)).json(), disabled);
    assert.equal((await call("POST", command, "", { command: "power_toggle" })).status, 403);
    assert.equal((await call("POST", keyConfig, "", { name: "Anonymous key" })).status, 403);
    assert.equal((await call("GET", keyConfig)).status, 403);
    const adminGraphql = await call("POST", "/api", "", { query: 'mutation { removeMatrix(id: "999") }' }, "test-key");
    assert.equal(adminGraphql.status, 403, "a key cannot authorize GraphQL administration even in legacy anonymous setup");
    await stop();
    await start("bootstrap-pass");
    for (const route of [config, status]) assert.equal((await call("GET", route)).status, 401);
    for (const method of ["GET", "HEAD"]) assert.equal((await call(method, "/projector")).status, 200);
    assert.equal((await call("GET", "/settings/projector")).status, 302);
    assert.equal((await call("POST", publicStatus, "", { command: "power_toggle" })).status, 401);
    assert.deepEqual(await (await call("GET", publicStatus)).json(), disabled);
    const bootstrap = await login("operator-admin", "bootstrap-pass");
    const create = (cookie, username, role) => call("POST", "/settings/users/data", cookie, { username, password: "example-pass", role });
    const first = await create(bootstrap, "admin", "admin");
    assert.equal(first.status, 201);
    const admin = cookieOf(first);
    assert.equal((await create(admin, "operator", "user")).status, 201);
    const user = await login("operator", "example-pass");
    const settings = await (await call("GET", config, admin)).json();
    assert.equal(settings.enabled, false);
    assert.equal((await (await call("GET", status, user)).json()).enabled, false);
    assert.equal((await call("POST", command, user, {command: "freeze"})).status, 409);
    assert.equal((await call("GET", config, user)).status, 403);
    const next = {...settings, enabled: true, host: "127.0.0.1", port, path: "/cgi-bin/web.cgi"};
    assert.equal((await call("PUT", config, user, next)).status, 403);
    assert.equal((await call("PUT", config, admin, next)).status, 200);
    assert.equal(requests.length, 0, "saving settings must not operate the device");

    const guest = await call("GET", publicStatus);
    assert.equal(guest.status, 200);
    assert.equal(guest.headers.get("cache-control"), "no-store");
    assert.deepEqual(await guest.json(), visible);
    assert.deepEqual(await (await call("GET", publicStatus + "/")).json(), visible);
    assert.equal(requests.length, 1, "guest polls share one read");
    assert.equal((await call("GET", status)).status, 401);
    assert.equal((await call("GET", publicStatus, "", undefined, "invalid")).status, 401);
    const feedback = await call("GET", status, user);
    assert.equal(feedback.status, 200);
    assert.equal(feedback.headers.get("cache-control"), "no-store");
    const state = await feedback.json();
    assert.equal(state.powerOn, false);
    assert.equal(state.currentInput, "input2");
    assert.equal(state.labels.input2, "Demo HDMI");
    assert.equal(state.labels.input1, "Private input");
    assert.equal(state.host, undefined);
    assert.deepEqual(requests[0], {method:"POST", path:next.path, body:{req:{type:"get", category:"control", lang:"en"}}});
    assert.equal((await call("POST", command, "", {command:"input_b"})).status, 401);
    assert.equal((await fetch(base + command, {method:"POST",headers:{cookie:user},body:new URLSearchParams({command:"freeze"})})).status, 415);
    assert.equal((await call("POST", command, user, {command:"freeze", host:"unused"})).status, 400);
    assert.equal((await call("POST", command, user, {command:"not_a_preset"})).status, 400);
    const sent = await call("POST", command, user, {command:"input_b"});
    assert.equal(sent.status, 200);
    assert.equal((await sent.json()).accepted, true);
    const afterCommand = requests.length;
    assert.deepEqual(await (await call("GET", publicStatus)).json(), visible);
    assert.equal(requests.length, afterCommand + 1, "commands invalidate the guest reading");
    assert.equal((await call("POST", command, user, {command:"input_a"})).status, 429);

    const created = await call("POST", keyConfig, admin, { name: "Chrome projector" });
    assert.equal(created.status, 201);
    const api = await created.json();
    const pathToKey = `${keyConfig}/${api.id}`;
    const patchKey = (fields, cookie = admin) => call("PATCH", pathToKey, cookie, fields);
    assert.deepEqual(api.permissions, []);
    assert.equal((await call("GET", publicStatus, user, undefined, api.key)).status, 403);
    assert.equal((await call("GET", status, "", undefined, api.key)).status, 403);
    assert.equal((await call("POST", command, "", { command: "freeze" }, api.key)).status, 403);
    assert.equal((await patchKey({ permissions: ["projector.status"] }, user)).status, 403);
    assert.equal((await patchKey({ permissions: ["projector.status", "admin"] })).status, 400);
    assert.equal((await patchKey({ permissions: ["projector.status", "projector.status"] })).status, 400);
    assert.deepEqual((await (await patchKey({ permissions: ["projector.status"] })).json()).permissions, ["projector.status"]);
    assert.deepEqual((await (await call("GET", status, "", undefined, api.key)).json()).allowedCommands, []);
    assert.deepEqual(await (await call("GET", publicStatus, "", undefined, api.key)).json(), visible);
    assert.equal((await call("POST", command, "", { command: "freeze" }, api.key)).status, 403);
    assert.equal((await patchKey({ permissions: ["projector.status", "projector.freeze"] })).status, 200);
    assert.deepEqual((await (await call("GET", status, "", undefined, api.key)).json()).allowedCommands, ["freeze"]);
    assert.equal((await call("POST", command, "", { command: "picture_blank" }, api.key)).status, 403);
    assert.equal((await call("GET", "/projector", "", undefined, api.key)).status, 200);
    assert.equal((await call("GET", config, "", undefined, api.key)).status, 403);
    assert.equal((await call("POST", "/settings/api-key/anonymous", admin, { durationMinutes: 5 })).status, 200);
    assert.equal((await call("POST", command, "", { command: "freeze" })).status, 401, "anonymous REST does not grant projector access");
    await delay(2000);
    assert.equal((await call("POST", command, "", {command: "freeze"}, api.key)).status, 200);
    assert.equal((await (await call("GET", keyConfig, admin)).json()).keys.find(key => key.id === api.id).useCount, 1,
      "status polling does not change the command usage count");
    assert.equal((await patchKey({ enabled: false })).status, 200);
    assert.equal((await call("GET", status, "", undefined, api.key)).status, 401);
    assert.equal((await patchKey({ enabled: true, expiresAt: "2000-01-01T00:00:00Z" })).status, 200);
    assert.equal((await call("GET", status, "", undefined, api.key)).status, 401);
    assert.equal((await patchKey({ permissions: [], expiresAt: "" })).status, 200);
    assert.equal((await call("GET", status, "", undefined, api.key)).status, 403);
    assert.deepEqual(requests.filter(r => r.body.req.type === "send"), [
      { method:"POST", path:next.path, body:{req:{type:"send",category:"control"},param:{category:"4054",code:"2C"}} },
      { method:"POST", path:next.path, body:{req:{type:"send",category:"control"},param:{category:"855A",code:"67"}} }
    ]);
    const audit = await (await call("GET", "/settings/audit-logs/data?action=projector", admin)).json();
    assert.ok(audit.rows.some(r => r.action === "projector.configure" && r.actorName === "admin" && r.success));
    assert.ok(audit.rows.some(r => r.action === "projector.command" && r.actorName === "operator" && r.success
      && r.details.body.command === "input_b" && /127\.0\.0\.1$/.test(r.ipAddress)));
    assert.ok(audit.rows.some(r => r.action === "projector.command" && r.actorType === "api_key" &&
      r.actorName === "Chrome projector" && r.success && r.details.body.command === "freeze"));
    assert.ok(!JSON.stringify(audit).includes(api.key));
    console.log("Projector HTTP integration passed: admin setup, operator controls, device feedback, cooldown and audit");
  } finally {
    await stop();
    await close(device);
    await fs.rm(dir, {recursive:true, force:true});
  }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
