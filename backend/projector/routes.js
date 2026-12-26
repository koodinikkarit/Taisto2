import express from "express";
import { projectorCommands, projectorCommandAllowed } from "../apiKeyPermissions";

// Mount only after the settings/admin and projector/operator access checks.
export function registerProjectorEndpoints(app, projector, { recordRestApiKeyUse }) {
	const command = "/projector/command";
	const config = "/settings/projector/config";
	const status = "/projector/status";
	const publicStatus = "/projector/public-status";
	const endpoints = [config, status, publicStatus, command];
	// Share a short-lived promise (including failures) across guest polls.
	// Explicitly allowlist what leaves the server, not the entire device response.
	let guestReading, expiresAt;
	function readPublicStatus() {
		if (!guestReading || Date.now() >= expiresAt) {
			expiresAt = Date.now() + 2000;
			guestReading = projector.status().then(({ enabled, powerOn, currentInput, labels }) => ({
				enabled, powerOn, currentInput,
				labels: currentInput && Object.hasOwn(labels, currentInput) ? { [currentInput]: labels[currentInput] } : {}
			}));
		}
		return guestReading;
	}
	const invalidateAfter = action => async req => {
		const result = await action(req);
		guestReading = null;
		return result;
	};
	const parse = express.json({ limit: "4kb" });
	function json(req, res, next) {
		if (!req.is("application/json")) return res.status(415).json({ error: { message: "Expected application/json" } });
		return parse(req, res, err => err
			? res.status(err.status === 413 ? 413 : 400).json({ error: { message: "Invalid JSON request" } }) : next());
	}
	const reply = action => async (req, res) => {
		try {
			res.json(await action(req));
		} catch (err) {
			const known = [400, 409, 429, 502, 504].includes(err.status);
			res.status(known ? err.status : 500).json({ error: { message: known ? err.message : "Projector service unavailable" } });
		}
	};
	app.all(endpoints, (req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
	app.get(config, reply(() => projector.getSettings()));
	app.put(config, json, reply(invalidateAfter(req => projector.configure(req.body))));
	app.get(publicStatus, reply(readPublicStatus));
	app.get(status, reply(async req => {
		const state = await projector.status();
		const key = req.projectorApiKey;
		return key ? { ...state, allowedCommands: projectorCommands.filter(([id]) => projectorCommandAllowed(key.permissions, id)).map(([id]) => id) } : state;
	}));
	app.post(command, json, (req, res, next) => {
		if (typeof req.body?.command !== "string" || Object.keys(req.body).length !== 1) {
			return res.status(400).json({ error: { message: "Expected a command name only" } });
		}
		const key = req.projectorApiKey;
		if (key) {
			if (!projectorCommandAllowed(key.permissions, req.body.command)) {
				return res.status(403).json({ error: { message: "API key does not have permission for this projector command" } });
			}
			recordRestApiKeyUse(key.id);
		}
		return next();
	}, reply(invalidateAfter(req => projector.command(req.body.command))));
	app.all(endpoints, (req, res) => res.status(405).json({ error: { message: "Method not allowed" } }));
}
