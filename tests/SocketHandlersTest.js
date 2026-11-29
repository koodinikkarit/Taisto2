import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { acceptsSocketOrigin, createMatrixStateRefresher, registerSocketHandlers, syncMatrixClient } from "../backend/socketHandlers";
import { createSessionToken, getRequestAuthorization, revokeRequestSession, sessionCookieName } from "../backend/auth";
import { closeDatabaseStorage, createUser, initializeDatabaseStorage, updateUser } from "../backend/storage/SqliteStorage";
import { MATRIX_CONNECTION_STATES } from "../js/constants/matrix";
import {
  NEW_KWM_CONNECTIONS, NEW_VIDEO_CONNECTIONS, SET_DIAGRAM_VIDEO_CONNECTION, SET_VIDEO_CONNECTION,
  SET_KWM_CONNECTION, TURN_OFF_VIDEO_CONNECTION, TURN_OFF_KWM_CONNECTION
} from "../js/constants/actionconstants";

const sameOrigin = headers => acceptsSocketOrigin({ headers });
assert.equal(sameOrigin({ host: "localhost:1337" }), true);
assert.equal(sameOrigin({ host: "localhost:1337", origin: "http://localhost:1337", "sec-fetch-site": "same-origin" }), true);
assert.equal(sameOrigin({ host: "taisto.example", origin: "https://taisto.example" }), true, "a TLS proxy can preserve Host");
assert.equal(sameOrigin({ host: "[::1]:1337", origin: "http://[::1]:1337" }), true);
assert.equal(sameOrigin({ host: "localhost:1337", origin: "http://localhost:1338" }), false);
assert.equal(sameOrigin({ host: "taisto.example", origin: "https://other.example", "x-forwarded-host": "other.example" }), false);
assert.equal(sameOrigin({ host: "taisto.example", origin: "null" }), false);
assert.equal(sameOrigin({ host: "taisto.example", "sec-fetch-site": "cross-site" }), false);
assert.equal(sameOrigin({ host: "taisto.example", "sec-fetch-site": "same-site" }), false);

const socket = new EventEmitter();
const calls = [], audits = [];
const conPort = (matrixId, id) => ({ matrixId, setValue: cpu => calls.push(["video", id, cpu]), turnOffPort: () => calls.push(["video-off", id]) });
const cpuPort = (matrixId, id) => ({ matrixId, setValue: con => calls.push(["kvm", id, con]), turnOffPort: () => calls.push(["kvm-off", id]) });
const database = {
  conPorts: new Map([[1, conPort(3, 1)], [9, conPort(4, 9)], [10, conPort(5, 10)]]),
  cpuPorts: new Map([[2, cpuPort(3, 2)], [6, cpuPort(3, 6)], [8, cpuPort(4, 8)], [11, cpuPort(5, 11)]]),
  matrixs: new Map([[3, { requestAllStates: () => calls.push(["refresh", 3]) }], [4, { requestAllStates: () => calls.push(["refresh", 4]) }]]),
  diagrams: new Map([[12, {}]]),
  diagramScreens: new Map([[7, { matrixId: 3, diagramId: 12, conPortId: 1 }]]),
  diagramScreenCpuPorts: [{ diagramScreenId: 7, cpuPortId: 2 }, { diagramScreenId: 7, cpuPortId: 8 }]
};
const anonymous = { required: true, authenticated: false };
const operator = { required: true, authenticated: true, role: "user" };
let authorization = anonymous, time = 0;
const refreshMatrix = createMatrixStateRefresher(() => time);
registerSocketHandlers(socket, { getDatabase: () => database, getAuthorization: () => authorization,
  audit: (...args) => audits.push(args), refreshMatrix });
const lastStatus = () => audits.at(-1).at(-1);

function rawControls() {
  socket.emit(SET_VIDEO_CONNECTION, { con: "1", cpu: 2 });
  socket.emit(SET_KWM_CONNECTION, { con: 1, cpu: "2" });
  socket.emit(TURN_OFF_VIDEO_CONNECTION, "1");
  socket.emit(TURN_OFF_KWM_CONNECTION, 2);
  socket.emit("REQUEST_ALL_STATES", "3");
}
const expected = [["video", 1, 2], ["kvm", 2, 1], ["video-off", 1], ["kvm-off", 2], ["refresh", 3]];

rawControls();
assert.deepEqual(calls, []);
assert.deepEqual(audits.map(args => args.at(-1)), [401, 401, 401, 401]);
authorization = { required: true, authenticated: true, role: "viewer" };
rawControls();
assert.deepEqual(calls, []);
assert.equal(lastStatus(), 403);

authorization = operator;
for (const value of [undefined, null, false, [], {}, { con: null, cpu: "2" }, { con: "1garbage", cpu: "2" }, { con: "1", cpu: {} }, { con: [], cpu: "2" }]) {
  socket.emit(SET_VIDEO_CONNECTION, value);
  assert.equal(lastStatus(), 400);
  socket.emit(SET_KWM_CONNECTION, value);
  assert.equal(lastStatus(), 400);
}
for (const value of [undefined, null, {}, [], "1garbage", -1, 1.5]) {
  socket.emit(TURN_OFF_VIDEO_CONNECTION, value);
  assert.equal(lastStatus(), 400);
  socket.emit(TURN_OFF_KWM_CONNECTION, value);
  assert.equal(lastStatus(), 400);
  socket.emit("REQUEST_ALL_STATES", value);
}
socket.emit(SET_VIDEO_CONNECTION, { con: 1, cpu: 8 });
assert.equal(lastStatus(), 400);
socket.emit(SET_KWM_CONNECTION, { con: 9, cpu: 2 });
assert.equal(lastStatus(), 400);
socket.emit(SET_VIDEO_CONNECTION, { con: 10, cpu: 11 });
assert.equal(lastStatus(), 400, "both ports exist, but their matrix was removed");
socket.emit(SET_KWM_CONNECTION, { con: 1, cpu: 99 });
assert.equal(lastStatus(), 400);
socket.emit(TURN_OFF_VIDEO_CONNECTION, 10);
assert.equal(lastStatus(), 400);
socket.emit(TURN_OFF_KWM_CONNECTION, 11);
assert.equal(lastStatus(), 400);
assert.deepEqual(calls, []);

rawControls();
assert.deepEqual(calls.splice(0), expected);
assert.equal(lastStatus(), 200);
socket.emit("REQUEST_ALL_STATES", "3");
assert.deepEqual(calls, [], "repeated refreshes share a per-matrix budget");

authorization = anonymous;
time += 1000;
rawControls();
assert.deepEqual(calls, [], "an already connected client loses privileges when its session ends");
assert.equal(lastStatus(), 401);

for (const value of [null, { screenId: 999, cpu: 2 }, { screenId: 7, cpu: 6 }, { screenId: 7, cpu: 8 }]) {
  socket.emit(SET_DIAGRAM_VIDEO_CONNECTION, value);
  assert.equal(lastStatus(), 400);
}
assert.deepEqual(calls, []);
socket.emit(SET_DIAGRAM_VIDEO_CONNECTION, { screenId: "7", cpu: "2" });
assert.deepEqual(calls.splice(0), [["video", 1, 2]]);
assert.equal(lastStatus(), 200);
database.diagramScreenCpuPorts.shift();
socket.emit(SET_DIAGRAM_VIDEO_CONNECTION, { screenId: 7, cpu: 2 });
assert.equal(lastStatus(), 400, "removing a source takes effect for connected browsers");
database.diagramScreenCpuPorts.push({ diagramScreenId: 7, cpuPortId: 2 });
database.diagrams.delete(12);
socket.emit(SET_DIAGRAM_VIDEO_CONNECTION, { screenId: 7, cpu: 2 });
assert.equal(lastStatus(), 400, "an orphaned screen is not a public control");
assert.deepEqual(calls, []);

authorization = { required: false, authenticated: true, role: "anonymous" };
rawControls();
assert.deepEqual(calls.splice(0), expected);
authorization = { required: true, authenticated: true, role: "admin" };
time += 1000;
rawControls();
assert.deepEqual(calls.splice(0), expected);

const emitted = [];
const joiningClient = { emit: (...args) => emitted.push(args) };
const devices = new Map([
  [3, { id: 3, connectionState: "CONNECTED", requestAllStates: () => emitted.push(["refresh", 3]) }],
  [4, { id: 4, connectionState: "DISCONNECTED", requestAllStates: () => emitted.push(["refresh", 4]) }]
]);
syncMatrixClient(joiningClient, devices, { 1: "2" }, { 2: "1" }, refreshMatrix);
assert.deepEqual(emitted.splice(0), [
  [MATRIX_CONNECTION_STATES, { 3: "CONNECTED", 4: "DISCONNECTED" }],
  [NEW_VIDEO_CONNECTIONS, { 1: "2" }], [NEW_KWM_CONNECTIONS, { 2: "1" }], ["refresh", 3], ["refresh", 4]
]);
devices.delete(3);
devices.get(4).connectionState = "CONNECTED";
syncMatrixClient(joiningClient, devices, { 9: "8" }, {}, refreshMatrix);
assert.deepEqual(emitted.splice(0), [[MATRIX_CONNECTION_STATES, { 4: "CONNECTED" }], [NEW_VIDEO_CONNECTIONS, { 9: "8" }],
  [NEW_KWM_CONNECTIONS, {}]], "the next browser receives all cached state without repeating the refresh");
syncMatrixClient(joiningClient, new Map(), {}, {}, refreshMatrix);
assert.deepEqual(emitted, [[MATRIX_CONNECTION_STATES, {}], [NEW_VIDEO_CONNECTIONS, {}], [NEW_KWM_CONNECTIONS, {}]]);

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taisto-socket-auth-"));
try {
  initializeDatabaseStorage({ sqlitePath: path.join(directory, "auth.sqlite") });
  createUser({ username: "admin", password: "socket-test-admin-password" });
  const user = createUser({ username: "operator", password: "socket-test-user-password", role: "user" });
  const cookie = expiresAt => `${sessionCookieName}=${createSessionToken({ ...user, source: "database" }, expiresAt)}`;
  const request = { headers: { cookie: cookie() } };
  const connected = Object.assign(new EventEmitter(), { request });
  registerSocketHandlers(connected, { getDatabase: () => database, getAuthorization: getRequestAuthorization,
    audit: (...args) => audits.push(args), refreshMatrix });

  const route = () => connected.emit(SET_VIDEO_CONNECTION, { con: 1, cpu: 2 });
  route();
  assert.deepEqual(calls.splice(0), [["video", 1, 2]]);
  assert.equal(audits.at(-1)[1].id, user.id);
  revokeRequestSession(request);
  route();
  assert.equal(lastStatus(), 401, "logout revokes an already-connected operator's cookie");
  assert.deepEqual(calls, []);

  request.headers.cookie = cookie(Date.now() - 1);
  route();
  assert.equal(lastStatus(), 401);
  assert.deepEqual(calls, []);

  request.headers.cookie = cookie();
  route();
  assert.deepEqual(calls.splice(0), [["video", 1, 2]]);
  updateUser(user.id, { password: "changed-test-password" });
  route();
  assert.equal(lastStatus(), 401, "a password change revokes an already-connected operator's cookie");
  assert.deepEqual(calls, []);
} finally {
  closeDatabaseStorage();
  fs.rmSync(directory, { recursive: true, force: true });
}
console.log("Socket controls, origin checks, public diagrams, route snapshots and refresh limits passed");
