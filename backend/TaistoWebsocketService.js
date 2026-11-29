
import {
	NEW_KWM_CONNECTION,
	NEW_VIDEO_CONNECTION,
	NEW_VIDEO_CONNECTIONS,
	NEW_KWM_CONNECTIONS
} from "../js/constants/actionconstants";

import {
	db,
	on,
	getVideoConnections,
	getKwmConnections
} from "./TaistoService";

import { Server as SocketIOServer } from "socket.io";
import { appendAuditLog } from "./storage/SqliteStorage";
import { getRequestAuthorization } from "./auth";
import { acceptsSocketOrigin, createMatrixStateRefresher, registerSocketHandlers, syncMatrixClient } from "./socketHandlers";

const auditSocketMutation = (socket, authorization, action, target, details, statusCode) => {
	try {
		const identity = authorization.authenticated && authorization.required ? authorization : null;
		const success = statusCode === 200;
		appendAuditLog({
			actorType: identity ? "user" : "websocket",
			actorId: identity ? String(identity.id || "") : "",
			actorName: identity ? identity.username : "Taisto WebSocket client",
			action,
			target,
			method: "WEBSOCKET",
			path: "/socket.io",
			statusCode,
			success,
			sampledDenial: !success && (!identity || statusCode === 403),
			denialSurface: "websocket",
			ipAddress: socket.handshake && socket.handshake.address ? socket.handshake.address : "",
			details
		});
	} catch (error) {
		console.error("WebSocket audit log write failed", error);
	}
};

export const createService = (server) => {
	const io = new SocketIOServer(server, { maxHttpBufferSize: 16 * 1024 });
	// Check polling requests and WebSocket upgrades, not only new handshakes.
	io.engine.use((request, _response, next) => next(acceptsSocketOrigin(request) ? undefined : new Error("Unexpected socket origin")));
	const refreshMatrix = createMatrixStateRefresher();
	on(NEW_VIDEO_CONNECTIONS, videoConnections => io.emit(NEW_VIDEO_CONNECTIONS, videoConnections));
	on(NEW_KWM_CONNECTIONS, kwmConnections => io.emit(NEW_KWM_CONNECTIONS, kwmConnections));
	on(NEW_VIDEO_CONNECTION, (con, cpu) => io.emit(NEW_VIDEO_CONNECTION, {
		con,
		cpu
	}));
	on(NEW_KWM_CONNECTION, (cpu, con) => io.emit(NEW_KWM_CONNECTION, {
		cpu,
		con
	}));
	on("TURN_OFF_CON_PORT", con => io.emit("CON_PORT_TURN_OFF", con));
	on("TURN_OFF_CPU_PORT", cpu => io.emit("CPU_PORT_TURN_OFF", cpu));
	on("MATRIX_CONNECTION_STATE_CHANGED", (reason, id, ip, port) => io.emit("MATRIX_CONNECTION_STATE_CHANGED", reason, id, ip, port));
	io.on("connection", function (socket) {
		registerSocketHandlers(socket, { getDatabase: () => db, getAuthorization: getRequestAuthorization, audit: auditSocketMutation, refreshMatrix });
		syncMatrixClient(socket, db.matrixs, getVideoConnections(), getKwmConnections(), refreshMatrix);
	});
}
