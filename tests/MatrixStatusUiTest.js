import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { applyMiddleware, createStore } from "redux";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import createSocket from "../js/socket";
import reducer from "../js/reducers/Matrix";
import MatrixConnectionStatus from "../js/components/MatrixConnectionStatus";
import { setDiagramVideoConnection } from "../js/actions/ActionShortcut";
import { setVideoConnection, setKwmConnection, turnOffVideoConnection, turnOffKwmConnection } from "../js/actions/Promode";

const socket = new EventEmitter();
const store = createStore(reducer, applyMiddleware(createSocket((...args) => {
  assert.deepEqual(args, [], "use the same origin, including HTTPS and tunneled ports");
  return socket;
})));
const label = id => renderToStaticMarkup(<MatrixConnectionStatus
  code={store.getState().connectionStates.get(id)} t={key => key} />);
assert.match(label("1"), /matrixConnectionUnknown/);

socket.emit("MATRIX_CONNECTION_STATES", { 1: "CONNECTED", 2: "CONNECTING", 3: "DISCONNECTED" });
assert.match(label("1"), />connected</);
assert.match(label("2"), />matrixConnectionConnecting</);
assert.match(label("3"), />disconnected</);
socket.emit("MATRIX_CONNECTION_STATE_CHANGED", "ADDRESS_NOT_FOUND", 2);
assert.match(label("2"), />invalidAddress</);
socket.emit("MATRIX_CONNECTION_STATE_CHANGED", "DISCONNECTED", "1");
assert.match(label("1"), />disconnected</);
socket.emit("MATRIX_CONNECTION_STATE_CHANGED", "CONNECTED", "1");
assert.match(label("1"), />connected</);

// While this browser is offline matrix 2 recovers and matrix 3 is removed.
socket.emit("disconnect", "transport close");
assert.match(label("1"), /matrixConnectionUnknown/);
socket.emit("connect");
assert.match(label("1"), /matrixConnectionUnknown/, "transport recovery is not hardware recovery");
socket.emit("MATRIX_CONNECTION_STATES", { 1: "DISCONNECTED", 2: "CONNECTED" });
assert.match(label("1"), />disconnected</);
assert.match(label("2"), />connected</);
assert.match(label("3"), /matrixConnectionUnknown/);
socket.emit("MATRIX_CONNECTION_STATES", { 2: "CONNECTED" });
assert.equal(store.getState().connectionStates.has("1"), false, "replace, do not merge previous snapshot");

socket.emit("NEW_VIDEO_CONNECTIONS", { 1: "2" });
socket.emit("NEW_KWM_CONNECTIONS", { 2: "1" });
assert.equal(store.getState().videoConnections.get("1"), "2");
assert.equal(store.getState().kwmConnections.get("2"), "1");

const requests = [];
for (const event of ["SET_DIAGRAM_VIDEO_CONNECTION", "SET_VIDEO_CONNECTION", "SET_KWM_CONNECTION", "TURN_OFF_VIDEO_CONNECTION", "TURN_OFF_KWM_CONNECTION"]) {
  socket.on(event, value => requests.push([event, value]));
}
store.dispatch(setDiagramVideoConnection("7", "2"));
store.dispatch(setVideoConnection("1", "2"));
store.dispatch(setKwmConnection("1", "2"));
store.dispatch(turnOffVideoConnection("1"));
store.dispatch(turnOffKwmConnection("2"));
assert.deepEqual(requests, [
  ["SET_DIAGRAM_VIDEO_CONNECTION", { screenId: "7", cpu: "2" }],
  ["SET_VIDEO_CONNECTION", { con: "1", cpu: "2" }],
  ["SET_KWM_CONNECTION", { con: "1", cpu: "2" }],
  ["TURN_OFF_VIDEO_CONNECTION", "1"], ["TURN_OFF_KWM_CONNECTION", "2"]
]);
console.log("Matrix status UI snapshot, live update and reconnect tests passed");
