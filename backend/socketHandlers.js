import {
	NEW_VIDEO_CONNECTIONS,
	NEW_KWM_CONNECTIONS,
	SET_DIAGRAM_VIDEO_CONNECTION,
	SET_VIDEO_CONNECTION,
	SET_KWM_CONNECTION,
	TURN_OFF_VIDEO_CONNECTION,
	TURN_OFF_KWM_CONNECTION
} from "../js/constants/actionconstants";
import { MATRIX_CONNECTION_STATES } from "../js/constants/matrix";

export function acceptsSocketOrigin(request) {
	const { host, origin, "sec-fetch-site": fetchSite } = request.headers;
	if (fetchSite === "cross-site" || fetchSite === "same-site") return false;
	// Same-origin polling and non-browser clients do not always send Origin.
	if (origin === undefined) return true;
	if (typeof origin !== "string" || !/^https?:\/\/[^/?#@\s\\]+$/i.test(origin) ||
		typeof host !== "string" || !/^[^/?#@\s\\]+$/.test(host)) return false;
	try {
		const url = new URL(origin);
		// Preserve Host at the proxy; HTTPS can be terminated there. Do not trust
		// client-supplied forwarding headers to decide which browser origins to allow.
		return url.host === new URL(`${url.protocol}//${host}`).host;
	} catch (_) {
		return false;
	}
}

// All browser joins and manual refreshes share this budget for each matrix.
export function createMatrixStateRefresher(now = () => performance.now()) {
	const lastRequest = new WeakMap();
	return matrix => {
		const time = now();
		if (time - (lastRequest.get(matrix) ?? -Infinity) < 1000) return;
		lastRequest.set(matrix, time);
		matrix.requestAllStates();
	};
}

// A (re)joining browser may have missed previously broadcast state. Send the
// cached routes now, even when another browser already requested a fresh read.
export function syncMatrixClient(socket, matrices, videoConnections, kwmConnections, refreshMatrix) {
	const states = {};
	matrices.forEach(matrix => { states[String(matrix.id)] = matrix.connectionState; });
	socket.emit(MATRIX_CONNECTION_STATES, states);
	socket.emit(NEW_VIDEO_CONNECTIONS, videoConnections);
	socket.emit(NEW_KWM_CONNECTIONS, kwmConnections);
	matrices.forEach(refreshMatrix);
}

// IDs originate from the database and may arrive as either numbers or strings.
const portId = value => {
	if (typeof value !== "number" && (typeof value !== "string" || !/^\d{1,16}$/.test(value))) return null;
	const id = Number(value);
	return Number.isSafeInteger(id) && id > 0 ? id : null;
};


const fieldId = (value, field) => value && typeof value === "object" && !Array.isArray(value) ? portId(value[field]) : null;
const denialStatus = authorization => !authorization.required ? 0 :
	!authorization.authenticated ? 401 : ["user", "admin"].includes(authorization.role) ? 0 : 403;

export function registerSocketHandlers(socket, { getDatabase, getAuthorization, audit, refreshMatrix }) {
	function mutation(event, action, resolve, publicDiagram = false) {
		socket.on(event, value => {
			// A cookie held by a persistent connection is not proof that its
			// session is still valid. Recheck expiry, revocation and role here.
			const authorization = getAuthorization(socket.request);
			const denied = publicDiagram ? 0 : denialStatus(authorization);
			if (denied) return audit(socket, authorization, action, "", {}, denied);
			const { target, details, execute } = resolve(getDatabase(), value);
			if (execute) execute();
			audit(socket, authorization, action, target, details, execute ? 200 : 400);
		});
	}

	function connectPorts(video) {
		return (db, value) => {
			const con = fieldId(value, "con"), cpu = fieldId(value, "cpu");
			const conPort = db.conPorts.get(con), cpuPort = db.cpuPorts.get(cpu);
			const valid = conPort && cpuPort && conPort.matrixId === cpuPort.matrixId && db.matrixs.has(conPort.matrixId);
			return {
				target: video ? `con-port/${con ?? "invalid"}` : `cpu-port/${cpu ?? "invalid"}`,
				details: video ? { cpuPortId: cpu } : { conPortId: con },
				execute: valid && (video ? () => conPort.setValue(cpu) : () => cpuPort.setValue(con))
			};
		};
	}
	function turnOffPort(video) {
		return (db, value) => {
			const id = portId(value);
			const port = (video ? db.conPorts : db.cpuPorts).get(id);
			return {
				target: `${video ? "con-port" : "cpu-port"}/${id ?? "invalid"}`,
				details: {},
				execute: port && db.matrixs.has(port.matrixId) && (() => port.turnOffPort())
			};
		};
	}

	mutation(SET_VIDEO_CONNECTION, "matrix.video.set", connectPorts(true));
	mutation(SET_KWM_CONNECTION, "matrix.kvm.set", connectPorts(false));
	mutation(TURN_OFF_VIDEO_CONNECTION, "matrix.video.turn_off", turnOffPort(true));
	mutation(TURN_OFF_KWM_CONNECTION, "matrix.kvm.turn_off", turnOffPort(false));
	mutation(SET_DIAGRAM_VIDEO_CONNECTION, "matrix.video.set", (db, value) => {
		const screenId = fieldId(value, "screenId"), cpu = fieldId(value, "cpu");
		const screen = db.diagramScreens.get(screenId);
		const conPort = screen && db.conPorts.get(screen.conPortId), cpuPort = db.cpuPorts.get(cpu);
		const allowed = conPort && cpuPort && conPort.matrixId === screen.matrixId && cpuPort.matrixId === screen.matrixId &&
			db.matrixs.has(screen.matrixId) && db.diagrams.has(screen.diagramId) &&
			db.diagramScreenCpuPorts.some(link => link.diagramScreenId === screenId && link.cpuPortId === cpu);
		return {
			target: `con-port/${conPort ? screen.conPortId : "invalid"}`,
			details: { diagramScreenId: screenId, cpuPortId: cpu },
			execute: allowed && (() => conPort.setValue(cpu))
		};
	}, true);

	socket.on("REQUEST_ALL_STATES", value => {
		const matrixId = portId(value);
		if (matrixId === null || denialStatus(getAuthorization(socket.request))) return;
		const matrix = getDatabase().matrixs.get(matrixId);
		if (matrix) refreshMatrix(matrix);
	});
}
