import path from "path";
import express from "express";
import webpack from "webpack";
import WebpackMiddleware from "webpack-dev-middleware";
import { createTaistoGraphqlHandler } from "./backend/graphql/http";
import React from "react";
import ReactDOMServer from "react-dom/server";

import schema from "./backend/graphql/RootTypes";
import PageFrame from "./js/components/PageFrame";

import {
	listen,
	connectMarix,
	getRestApiKeyStatus,
	createRestApiKey,
	revokeRestApiKey,
	setRestApiKeyEnabled,
	setRestApiKeyPermissions,
	authenticateRestApiKey,
	recordRestApiKeyUse,
	setRestApiKeyName,
	setRestApiKeyExpiration,
	allowAnonymousRestApi,
	disableAnonymousRestApi
} from "./backend/TaistoService";

import { createService } from "./backend/TaistoWebsocketService";
import restRouter from "./backend/rest/router";
import { createRestAccessMiddleware, requestApiKey } from "./backend/rest/access";
import { validApiKeyPermissions, projectorStatusPermission } from "./backend/apiKeyPermissions";
import { auditHttpMutations } from "./backend/audit";
import {
	listAuditLogs,
	getAuditRetentionDays,
	getListWeights,
	saveListWeights,
	listUsers,
	countAdminUsers,
	createUser,
	updateUser,
	deleteUser,
	recordUserLogin,
	getTelegramConfig,
	saveTelegramConfig,
	getProjectorConfig,
	saveProjectorConfig,
	appendAuditLog,
	subscribeAuditLog
} from "./backend/storage/SqliteStorage";
import { createTelegramBot } from "./backend/telegram/bot";
import { createTelegramService } from "./backend/telegram/service";
import { createDriveBackupService, BackupRequestError } from "./backend/drive/service";
import { createProjectorService } from "./backend/projector/service";
import { registerProjectorEndpoints } from "./backend/projector/routes";
import {
	authenticateBasicHeaderAsync,
	authenticateCredentialsAsync,
	defaultLoginUsername,
	expiredSessionCookieHeader,
	getRequestAuthorization,
	getSessionIdentity,
	hasAdministratorAuthentication,
	isAuthenticationRequired,
	sessionCookieHeader,
	revokeRequestSession,
	usesDatabaseUsers
} from "./backend/auth";
import { createAuthThrottle } from "./backend/authThrottle";

// Never turn a missing bootstrap secret or a new volume into an open installation.
// Explicit guest mode cannot override a configured account or password.
if (!hasAdministratorAuthentication() &&
	(usesDatabaseUsers() || process.env.TAISTO_ALLOW_ANONYMOUS !== "true")) {
	throw new Error("Set TAISTO_PASSWORD or configure a database admin before starting Taisto. For an intentionally anonymous installation without users, set TAISTO_ALLOW_ANONYMOUS=true.");
}

const app = express();

var port;
var development = false;

process.argv.forEach(function(arg, index) {
	if (arg === "-p") {
		port = process.argv[index + 1];
	}
	if (arg === "-d") {
		development = true;
	}
});

const APP_PORT = 80;

function safeNext(value) {
	return typeof value === "string" && (value.startsWith("/promode") || value.startsWith("/settings") || /^\/projector\/?(?:[?#]|$)/i.test(value)) ? value : "/";
}

function escapeHtml(value) {
	return String(value || "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

function loginPage(next, error = false) {
	const username = escapeHtml(defaultLoginUsername());
	return `<!doctype html>
<html lang="fi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Kirjaudu sisään – Taisto</title>
  <link rel="icon" type="image/svg+xml" href="/static/taisto-icon.svg">
  <link rel="stylesheet" href="/static/theme-fonts.css?v=1">
  <style>
    * { box-sizing: border-box; }
    :root { color-scheme: light; --ink: #1e293b; --body: #334155; --muted: #59616b; --line: #e4dfd6; --accent: #f8ab3e; --amber-ink: #784000; --heading: "Martel Sans", system-ui, sans-serif; }
    body { margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; padding: 32px 20px; background: #f8f7f4; color: var(--body); font: 16px/1.5 "Work Sans", system-ui, -apple-system, "Segoe UI", sans-serif; }
    .shell { width: min(100%, 1040px); display: grid; grid-template-columns: minmax(0, .95fr) minmax(0, 1.05fr); background: #fff; border: 1px solid var(--line); border-radius: 18px; overflow: hidden; box-shadow: 0 14px 48px #10243a0d; }
    .logo { grid-column: 1 / -1; display: flex; align-items: center; min-height: 84px; padding: 15px 44px; border-bottom: 1px solid var(--line); }
    .logo img { display: block; width: 148px; height: auto; }
    .intro { display: flex; flex-direction: column; justify-content: flex-end; min-height: 508px; padding: 44px; color: #fff; background: url("/static/signal-grid.svg") right top / 100% auto no-repeat, linear-gradient(20deg, #10243a, #19374b); }
    .eyebrow, .login-eyebrow { margin: 0 0 12px; font-size: .75rem; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; }
    .eyebrow { color: #ffd194; }
    .eyebrow::before { content: ""; display: block; width: 30px; height: 2px; margin-bottom: 14px; background: var(--accent); }
    .intro-title { max-width: 380px; margin: 0 0 14px; font: 600 clamp(2rem, 3.8vw, 2.5rem)/1.2 var(--heading); letter-spacing: -.025em; text-wrap: balance; }
    .intro-copy { max-width: 320px; margin: 0; color: #f3efeb; line-height: 1.65; }
    .login { display: flex; flex-direction: column; justify-content: center; min-width: 0; padding: 48px clamp(28px, 6vw, 72px); }
    .login-content { width: 100%; max-width: 360px; margin: 0 auto; }
    .login-eyebrow { color: var(--amber-ink); }
    h1 { margin: 0 0 8px; color: var(--ink); font: 600 2rem/1.25 var(--heading); }
    .description { margin: 0 0 28px; color: var(--muted); }
    label { display: block; margin: 18px 0 7px; font-size: .875rem; font-weight: 600; }
    input, button { display: block; width: 100%; font: inherit; }
    input:not([type="hidden"]) { height: 50px; padding: 11px 14px; color: var(--ink); background: #fff; border: 1px solid #c4cdd4; border-radius: 9px; }
    input:focus-visible, button:focus-visible, a:focus-visible { outline: 3px solid #9a5706; outline-offset: 2px; }
    button { min-height: 50px; margin-top: 26px; padding: 12px 18px; border: 1px solid transparent; border-radius: 9px; color: #10243a; background: var(--accent); font-weight: 600; cursor: pointer; }
    button:hover { background: #f3a12c; border-color: #bc7313; }
    .error { margin: 0 0 18px; padding: 12px 14px; border: 1px solid #f2c3be; border-radius: 2px; color: #a72b22; background: #fff3f1; font-size: .875rem; }
    .back { display: inline-block; margin-top: 24px; color: var(--amber-ink); font-size: .875rem; text-underline-offset: .2em; }
    .back:hover { color: #4a2e17; }
    @media (max-width: 700px) {
      body { display: block; padding: 12px; }
      .shell { margin: 0 auto; grid-template-columns: minmax(0, 1fr); }
      .logo { min-height: 64px; padding: 10px 24px; }
      .logo img { width: 122px; }
      .intro { min-height: 0; padding: 24px; background: linear-gradient(#10243acc, #10243acc), url("/static/signal-grid.svg") right center / cover, #19374b; }
      .eyebrow { margin-bottom: 7px; }
      .eyebrow::before { margin-bottom: 9px; }
      .intro-title { margin-bottom: 7px; font-size: 1.55rem; }
      .intro-copy { font-size: .875rem; }
      .login { padding: 30px 24px 32px; }
      h1 { font-size: 1.75rem; }
      .description { margin-bottom: 20px; }
    }
  </style>
</head>
<body>
  <main class="shell">
    <header class="logo"><img src="/static/taisto.svg" width="148" height="34" alt="Taisto"></header>
    <section class="intro" aria-label="Taisto">
      <div class="intro-content"><p class="eyebrow">Matriisinhallinta</p><h2 class="intro-title">Kaikki näytöt yhdessä paikassa</h2><p class="intro-copy">Vaihda kuvalähteitä ja ohjaa näyttöryhmiä Taistossa.</p></div>
    </section>
    <section class="login" aria-labelledby="login-title">
      <div class="login-content">
        <p class="login-eyebrow">Tervetuloa</p>
        <h1 id="login-title">Kirjaudu sisään</h1>
        <p class="description">Jatka kirjautumalla Taisto-tunnuksellasi.</p>
        ${error ? '<p class="error" role="alert">Virheellinen käyttäjätunnus tai salasana.</p>' : ''}
        <form method="post" action="/login">
          <input type="hidden" name="next" value="${escapeHtml(next)}">
          <label for="username">Käyttäjätunnus</label>
          <input id="username" name="username" autocomplete="username" value="${username}" required autofocus>
          <label for="password">Salasana</label>
          <input id="password" name="password" type="password" autocomplete="current-password" required>
          <button type="submit">Kirjaudu sisään</button>
        </form>
        <a class="back" href="/">← Takaisin etusivulle</a>
      </div>
    </section>
  </main>
</body>
</html>`;
}

async function requestIdentity(req) {
	return getSessionIdentity(req) || await authenticateBasicHeaderAsync(req.get("authorization"));
}

function credentialError(error, res, next) {
	if (error.status === 429) return res.set("Retry-After", "60").status(429).send("Too many authentication attempts. Please try again later.");
	return next(error);
}

async function requireAuthenticated(req, res, next) {
	try {
	if (!isAuthenticationRequired()) return next();
	const identity = await requestIdentity(req);
	if (identity) {
		req.auditActor = { type: "user", id: String(identity.id || ""), name: identity.username };
		return next();
	}
	return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
	} catch (error) { return credentialError(error, res, next); }
}

async function requireAdmin(req, res, next) {
	try {
	if (requestApiKey(req) !== undefined) {
		return res.set("Cache-Control", "no-store").status(403).json({ error: { message: "API keys cannot administer Taisto" } });
	}
	const driveApi = /^\/drive-backup\/(config|run)\/?$/i.test(req.path);
	const projectorApi = /^\/projector\/config\/?$/i.test(req.path);
	const apiKeySettings = /^\/api-key(?:\/|$)/i.test(req.path);
	const apiKeyApi = apiKeySettings && !/^\/api-key\/?$/i.test(req.path);
	const setupSettings = /^\/(users|telegram)(\/|$)/i.test(req.path);
	const setupSettingsApi = setupSettings && !/^\/(users|telegram)\/?$/i.test(req.path);
	if (setupSettings || apiKeySettings) res.set("Cache-Control", "no-store");
	if (!isAuthenticationRequired()) {
		if (driveApi) return res.set("Cache-Control", "no-store").status(403).json({ error: { message: "Configure administrator authentication before using Drive backups" } });
		if (projectorApi || /^\/projector\/?$/i.test(req.path)) return projectorSetupRequired(res, projectorApi);
		if (apiKeySettings) {
			res.status(403);
			return apiKeyApi ? res.json({ error: { message: "Configure administrator authentication before managing API keys" } })
				: res.type("text").send("API-avainten hallinta vaatii ylläpitäjän tunnuksen. Määritä ensin TAISTO_PASSWORD palvelimella.");
		}
		if (setupSettings) {
			req.auditActor = { type: "unauthenticated", id: "", name: "" };
			res.status(403);
			if (setupSettingsApi) return res.json({ error: { message: "Configure administrator authentication with TAISTO_PASSWORD before using these settings" } });
			return res.type("text").send("Käyttäjä- ja Telegram-asetukset vaativat ylläpitäjän kirjautumisen. Määritä ensin TAISTO_PASSWORD palvelimella.");
		}
		return next();
	}
	const identity = await requestIdentity(req);
	if (identity && identity.role === "admin") {
		req.auditActor = { type: "user", id: String(identity.id || ""), name: identity.username };
		return next();
	}
	// These endpoints are JSON-only, even when a browser sends Accept: */*.
	// An expired session must not look like a successful write in the audit log.
	if (driveApi || projectorApi || setupSettingsApi || apiKeyApi) {
		req.auditActor = identity
			? { type: "user", id: String(identity.id || ""), name: identity.username }
			: { type: "unauthenticated", id: "", name: "" };
		return res.set("Cache-Control", "no-store").status(identity ? 403 : 401)
			.json({ error: { message: identity ? "Admin access is required" : "Authentication is required" } });
	}
	if (!identity) {
		req.auditDenied = true;
		return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
	}
	if (req.get("accept") && req.get("accept").includes("application/json")) return res.status(403).json({ error: { message: "Admin access is required" } });
	return res.status(403).send("<!doctype html><html lang=\"fi\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Ei käyttöoikeutta</title><body style=\"font:16px system-ui;padding:40px\"><h1>Ei käyttöoikeutta</h1><p>Asetusten hallinta vaatii admin-oikeuden.</p><a href=\"/\">Palaa etusivulle</a></body></html>");
	} catch (error) { return credentialError(error, res, next); }
}

app.use("/static", express.static("public"));
app.use(express.urlencoded({ extended: false }));
app.use("/api", express.json());
app.use(auditHttpMutations({ getSessionIdentity }));
app.use(createAuthThrottle());

app.get("/downloads/taisto-companion.zip", (req, res) => {
	res.download(
		path.resolve(__dirname, "public", "taisto-companion.zip"),
		"taisto-companion.zip"
	);
});

app.get("/openapi.yaml", (req, res) => res.sendFile(path.resolve(__dirname, "openapi.yaml")));
app.get("/api-docs", (req, res) => res
	.set("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'")
	.sendFile(path.resolve(__dirname, "public", "api-docs.html")));
for (const asset of ["swagger-ui.css", "swagger-ui-bundle.js"]) {
	app.get(`/api-docs/assets/${asset}`, (req, res) => res.sendFile(require.resolve(`swagger-ui-dist/${asset}`)));
}

app.get("/login", (req, res) => {
	if (!isAuthenticationRequired()) return res.redirect(safeNext(req.query.next));
	return res.send(loginPage(safeNext(req.query.next)));
});
app.get("/auth/status", (req, res) => {
	const authorization = getRequestAuthorization(req);
	res.set("Cache-Control", "no-store");
	res.json(authorization);
});
app.use("/me/list-weights", (req, res, next) => {
	res.set("Cache-Control", "no-store");
	const identity = getSessionIdentity(req);
	if (!identity || requestApiKey(req) !== undefined) return res.sendStatus(401);
	res.locals.identity = identity;
	next();
});
app.get("/me/list-weights", (req, res) => {
	res.json(getListWeights(res.locals.identity));
});
const weightedLists = new Set([
	"diagrams", "screens", "matrices", "inputs", "outputs", "groups", "defaults",
	"timers", "users", "apiKeys", "telegramUsers", "projectorInputs"
]);
app.put("/me/list-weights/:list", express.json({ limit: "64kb" }), (req, res) => {
	const weights = req.body;
	if (!weightedLists.has(req.params.list) || !weights || typeof weights !== "object" || Array.isArray(weights) ||
		Object.keys(weights).length > 3000 || !Object.entries(weights).every(([id, weight]) =>
			/^[\w-]{1,80}$/.test(id) && !(id in Object.prototype) && Number.isInteger(weight) && Math.abs(weight) <= 9999)) {
		return res.status(400).json({ error: "Invalid list or weights" });
	}
	saveListWeights(res.locals.identity, req.params.list, weights);
	res.sendStatus(204);
});
app.post("/login", async (req, res, nextError) => {
	try {
	const next = safeNext(req.body.next);
	if (!isAuthenticationRequired()) {
		req.auditSkip = true;
		return res.redirect(next);
	}
	const identity = await authenticateCredentialsAsync(req.body.username, req.body.password);
	if (identity) {
		if (identity.source === "database") recordUserLogin(identity.id, req.ip || (req.socket && req.socket.remoteAddress) || "");
		req.auditActor = { type: "user", id: String(identity.id || ""), name: identity.username };
		const cookie = sessionCookieHeader(identity, req.secure);
		res.set("Set-Cookie", cookie.value);
		return res.redirect(next);
	}
	return res.status(401).send(loginPage(next, true));
	} catch (error) {
		return credentialError(error, res, nextError);
	}
});
app.post("/logout", (req, res) => {
	revokeRequestSession(req);
	res.set("Set-Cookie", expiredSessionCookieHeader(req.secure));
	return res.redirect("/");
});

app.use("/promode", requireAuthenticated);
app.use("/settings", requireAdmin);

function projectorSetupRequired(res, json) {
	res.set("Cache-Control", "no-store").status(403);
	return json ? res.json({ error: { message: "Configure authentication before using the projector" } })
		: res.type("text").send("Tykin hallinta vaatii kirjautumisen. Määritä ensin Taiston ylläpitäjän tunnus.");
}
app.use("/projector", async (req, res, next) => {
	const read = ["GET", "HEAD"].includes(req.method);
	const publicStatus = read && /^\/public-status\/?$/i.test(req.path);
	res.set("Cache-Control", "no-store");
	// Only the page shell and the limited status read are public. A supplied
	// API key must still pass the normal permission check, even on this read.
	if (read && req.path === "/") return next();
	const apiKey = requestApiKey(req);
	if (publicStatus && apiKey === undefined) return next();
	if (!isAuthenticationRequired()) return projectorSetupRequired(res, true);
	try {
		const command = req.method === "POST" && /^\/command\/?$/i.test(req.path);
		const status = publicStatus || (read && /^\/status\/?$/i.test(req.path));
		if ((command || status) && apiKey !== undefined) {
			if (!hasAdministratorAuthentication()) return projectorSetupRequired(res, true);
			const key = authenticateRestApiKey(apiKey);
			if (!key) {
				req.auditActor = { type: "invalid_api_key", id: "", name: "Invalid API key" };
				return res.status(401).json({ error: { message: "Invalid API key" } });
			}
			req.auditActor = { type: "api_key", id: key.id, name: key.name };
			if (status && !key.permissions.includes(projectorStatusPermission)) {
				return res.status(403).json({ error: { message: "API key does not have permission to read projector status", permission: projectorStatusPermission } });
			}
			req.projectorApiKey = key;
			return next();
		}
		const identity = await requestIdentity(req);
		if (!identity) {
			req.auditActor = { type: "unauthenticated", id: "", name: "" };
			return res.status(401).json({ error: { message: "Authentication is required" } });
		}
		req.auditActor = { type: "user", id: String(identity.id || ""), name: identity.username };
		return next();
	} catch (error) { return credentialError(error, res, next); }
});
registerProjectorEndpoints(app, createProjectorService({ getConfig: getProjectorConfig, saveConfig: saveProjectorConfig }), { recordRestApiKeyUse });

const driveBackups = createDriveBackupService();
app.use("/settings/drive-backup", (req, res, next) => {
	res.set("Cache-Control", "no-store");
	if (["PUT", "POST"].includes(req.method) && !req.is("application/json")) {
		return res.status(415).json({ error: { message: "Expected application/json" } });
	}
	return next();
});
function driveEndpoint(handler) {
	return (req, res) => {
		try { handler(req, res); }
		catch (err) {
			if (err instanceof BackupRequestError) return res.status(err.status).json({ error: { message: err.message } });
			return res.status(500).json({ error: { message: "Drive backup settings unavailable" } });
		}
	};
}
app.get("/settings/drive-backup/config", driveEndpoint((req, res) => res.json(driveBackups.status())));
app.put("/settings/drive-backup/config", express.json({ limit: "4kb" }), driveEndpoint((req, res) => res.json(driveBackups.configure(req.body))));
app.post("/settings/drive-backup/run", express.json({ limit: "1kb" }), driveEndpoint((req, res) => {
	driveBackups.run({ id: req.auditActor.id, name: req.auditActor.name, ip: req.ip });
	res.status(202).json({ accepted: true });
}));

function telegramPublicConfig(config) {
	return {
		enabled: config.enabled,
		tokenConfigured: Boolean(config.botToken),
		allowedUserIds: config.allowedUserIds.join(", "),
		allowedUserNames: config.allowedUserNames,
		auditEnabled: config.auditEnabled,
		auditChatId: config.auditChatId
	};
}

app.get("/settings/telegram/config", (req, res) => {
	res.set("Cache-Control", "no-store").json(telegramPublicConfig(getTelegramConfig()));
});
app.get("/settings/telegram/status", (req, res) => {
	res.set("Cache-Control", "no-store").json(telegramBot.getStatus());
});
// Allow an optional 80-character display name for each ID in the bounded allowlist.
app.put("/settings/telegram/config", express.json({ limit: "384kb" }), (req, res) => {
	try {
		const config = saveTelegramConfig(req.body);
		return res.set("Cache-Control", "no-store").json(telegramPublicConfig(config));
	} catch (error) {
		const safeErrors = new Set([
			"Invalid Telegram settings", "Telegram settings exceed the maximum length", "Invalid Telegram bot token",
			"Allowed Telegram user IDs must be positive numeric IDs", "Invalid Telegram user names", "Invalid Telegram audit chat ID",
			"Bot token is required", "Audit chat ID is required"
		]);
		if (safeErrors.has(error.message)) return res.status(400).json({ error: { message: error.message } });
		return res.status(500).json({ error: { message: "Could not save Telegram settings" } });
	}
});

app.get("/settings/users/data", (req, res) => res.json({
	users: listUsers(),
	environmentAdminConfigured: Boolean(process.env.TAISTO_PASSWORD),
	environmentFallbackActive: countAdminUsers() === 0 && Boolean(process.env.TAISTO_PASSWORD)
}));
app.post("/settings/users/data", express.json(), (req, res) => {
	try {
		const firstDatabaseUser = !usesDatabaseUsers();
		const user = createUser(req.body || {});
		if (firstDatabaseUser) {
			const identity = Object.assign({}, user, { source: "database" });
			recordUserLogin(user.id, req.ip || (req.socket && req.socket.remoteAddress) || "");
			const cookie = sessionCookieHeader(identity, req.secure);
			res.set("Set-Cookie", cookie.value);
			req.auditActor = { type: "user", id: String(user.id), name: user.username };
		}
		return res.status(201).json(user);
	} catch (error) {
		const duplicate = String(error.message || "").includes("UNIQUE constraint failed");
		return res.status(duplicate ? 409 : 400).json({ error: { message: duplicate ? "Username already exists" : error.message } });
	}
});
app.patch("/settings/users/data/:id", express.json(), (req, res) => {
	try {
		const user = updateUser(req.params.id, req.body || {}, { allowNoAdmin: Boolean(process.env.TAISTO_PASSWORD) });
		return user ? res.json(user) : res.status(404).json({ error: { message: "User not found" } });
	} catch (error) {
		const duplicate = String(error.message || "").includes("UNIQUE constraint failed");
		return res.status(duplicate ? 409 : 400).json({ error: { message: duplicate ? "Username already exists" : error.message } });
	}
});
app.delete("/settings/users/data/:id", (req, res) => {
	try {
		return deleteUser(req.params.id, { allowNoAdmin: Boolean(process.env.TAISTO_PASSWORD) }) ? res.status(204).end() : res.status(404).json({ error: { message: "User not found" } });
	} catch (error) {
		return res.status(400).json({ error: { message: error.message } });
	}
});

app.get("/settings/api-key/config", (req, res) => res.json(getRestApiKeyStatus()));
app.post("/settings/api-key/config", express.json(), (req, res) => {
	res.status(201).json(createRestApiKey(req.body.name, req.body.expiresInDays));
});
app.patch("/settings/api-key/config/:id", express.json(), (req, res) => {
	const { permissions } = req.body || {};
	if (permissions !== undefined && !validApiKeyPermissions(permissions)) return res.status(400).json({ error: { message: "permissions must be an array of unique, known permissions" } });
	if (typeof req.body?.enabled !== "boolean" && typeof req.body?.name !== "string" && req.body?.expiresAt === undefined && permissions === undefined) return res.status(400).json({ error: { message: "enabled, name, expiresAt or permissions is required" } });
	let key = typeof req.body.enabled === "boolean" ? setRestApiKeyEnabled(req.params.id, req.body.enabled) : null;
	if (typeof req.body.name === "string") key = setRestApiKeyName(req.params.id, req.body.name);
	if (req.body.expiresAt !== undefined) {
		key = setRestApiKeyExpiration(req.params.id, req.body.expiresAt);
		if (key === false) return res.status(400).json({ error: { message: "expiresAt must be an ISO date or empty" } });
	}
	if (permissions !== undefined) key = setRestApiKeyPermissions(req.params.id, permissions);
	if (!key) return res.status(404).json({ error: { message: "API key not found" } });
	return res.json(key);
});
app.delete("/settings/api-key/config/:id", (req, res) => {
	if (!revokeRestApiKey(req.params.id)) return res.status(404).json({ error: { message: "API key not found" } });
	return res.status(204).end();
});
app.post("/settings/api-key/anonymous", express.json(), (req, res) => {
	const anonymousUntil = allowAnonymousRestApi(req.body.durationMinutes);
	if (!anonymousUntil) return res.status(400).json({ error: { message: "durationMinutes must be between 1 and 43200" } });
	return res.json({ anonymousUntil, anonymousActive: true });
});
app.delete("/settings/api-key/anonymous", (req, res) => {
	disableAnonymousRestApi();
	return res.status(204).end();
});

app.get("/settings/audit-logs/data", (req, res) => {
	res.json(Object.assign(listAuditLogs({
		limit: req.query.limit,
		offset: req.query.offset,
		search: req.query.search,
		success: req.query.success,
		actorType: req.query.actorType,
		action: req.query.action,
		from: req.query.from,
		to: req.query.to
	}), {
		retentionDays: getAuditRetentionDays()
	}));
});

app.use("/rest", createRestAccessMiddleware({ requestIdentity }), restRouter);

app.all("/api", createTaistoGraphqlHandler({ schema, isAuthenticationRequired, requestIdentity, requestApiKey }));

const webpackEntry = {
	app: path.resolve(__dirname, "js", "app.js")
};

const webpackModule = {
	rules: [
		{
			test: /\.md$/,
			type: "asset/source"
		},
		{
			test: /\.js$/,
			exclude: /node_modules/,
			use: {
				loader: "babel-loader"
			}
		}
	]
};

const webpackResolve = {
	alias: {
		"@apollo/client/react/hoc": path.resolve(__dirname, "js", "apollo-hoc.js")
	}
};

const webpackOutput = {
	filename: "[name].js",
	path: path.resolve(__dirname, "public"),
	publicPath: "/js/"
};

if (development) {
	const compiler = webpack({
		mode: "development",
		devtool: "eval",
		entry: webpackEntry,
		resolve: webpackResolve,
		module: webpackModule,
		output: webpackOutput
	});
	app.use(
		WebpackMiddleware(compiler, {
			publicPath: webpackOutput.publicPath
		})
	);
	ssr();
} else {
	// const compiler = webpack({
	//     devtool: "cheap-module-source-map",
	//     entry: entry,
	//     module: module,
	//     plugins: [
	//         new webpack.DefinePlugin({
	//             'process.env': {
	//                 'NODE_ENV': JSON.stringify('production')
	//             }
	//         })
	//     ],
	//     output: output
	// });

	// compiler.run(function (err, stats) {

	// });

	app.get("/js/app.js", function(req, res, next) {
		res.sendFile(__dirname + "/public/app.js");
	});
	ssr();
}

function ssr() {
	app.use((req, res) => {
		req.auditSkip = true;
		res.status(200).send(
			`<!doctype html>\n${ReactDOMServer.renderToString(
				<PageFrame content="" state={{}} />
			)}`
		);
	});
}

var server = app.listen(port || APP_PORT, () => {
	console.log("serveri on käynnissä");
});

createService(server);

// The live config is also checked for polling, commands and audit delivery, so
// settings from a restored database cannot activate Telegram without an admin.
const telegramBot = createTelegramBot({
	getConfig: () => hasAdministratorAuthentication() ? getTelegramConfig() : null,
	service: createTelegramService(),
	appendAuditLog
});
subscribeAuditLog(entry => telegramBot.sendAudit(entry));
telegramBot.start();
driveBackups.start();
server.on("close", () => { void driveBackups.stop(); });
server.on("close", () => { void telegramBot.stop(); });
