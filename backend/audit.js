import { appendAuditLog } from "./storage/SqliteStorage";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const REDACTED_FIELD = /password|secret|token|authorization|api.?key|(^|_)key$/i;
const DENIAL_STATUSES = new Set([401, 403, 429]);

function sanitize(value, depth = 0, budget = { remaining: 128 }) {
  if (depth > 5 || --budget.remaining < 0) return "[truncated]";
  if (Array.isArray(value)) {
    const result = [];
    for (const item of value.slice(0, 100)) {
      if (budget.remaining <= 0) break;
      result.push(sanitize(item, depth + 1, budget));
    }
    return result;
  }
  if (value && typeof value === "object") {
    const result = Object.create(null);
    for (const key of Object.keys(value).slice(0, 100)) {
      if (budget.remaining <= 0) break;
      if (REDACTED_FIELD.test(key)) {
        budget.remaining--;
        result[key.slice(0, 120)] = "[redacted]";
      } else {
        result[key.slice(0, 120)] = sanitize(value[key], depth + 1, budget);
      }
    }
    return result;
  }
  if (typeof value === "string") return value.slice(0, 1000);
  return value;
}

function graphqlAction(req) {
  const operation = req.graphqlOperation;
  if (!operation || operation.operation !== "mutation") return null;
  const action = operation.fields.find(field => field !== "__typename");
  return action ? `graphql.${action}` : null;
}

function restAction(req) {
  const parts = req.path.toLowerCase().split("/").filter(Boolean);
  if (parts[0] === "rest") parts.shift();
  const resource = parts[0] || "request";
  if (parts[parts.length - 1] === "execute") return `${resource}.execute`;
  const operation = { POST: "create", PATCH: "update", PUT: "replace", DELETE: "delete" }[req.method] || req.method.toLowerCase();
  return `${resource}.${operation}`;
}

function settingsAction(req) {
  const path = req.path.toLowerCase();
  if (path.includes("/drive-backup")) return path.endsWith("/run") || path.endsWith("/run/") ? "drive_backup.request" : "drive_backup.configure";
  if (path.includes("/telegram")) return "telegram.settings_update";
  if (path.includes("/users")) {
    if (req.method === "POST") return "user.create";
    if (req.method === "PATCH") return "user.update";
    if (req.method === "DELETE") return "user.delete";
  }
  if (path.includes("/anonymous")) return req.method === "DELETE" ? "api_access.anonymous_disable" : "api_access.anonymous_enable";
  if (req.method === "POST") return "api_key.create";
  if (req.method === "PATCH") return "api_key.update";
  if (req.method === "DELETE") return "api_key.delete";
  return `settings.${req.method.toLowerCase()}`;
}

export function auditHttpMutations({ getSessionIdentity } = {}) {
  return (req, res, next) => {
    res.on("finish", () => {
      try {
        if (req.auditSkip || SAFE_METHODS.has(req.method)) return;
        const originalPath = (req.originalUrl || req.path || "").split("?")[0];
        const isGraphqlPath = /^\/api\/?$/i.test(originalPath);
        let action = null;
        let denialSurface;
        if (/^\/projector\/command\/?$/i.test(originalPath)) { action = "projector.command"; denialSurface = "projector"; }
        else if (/^\/settings\/projector\/config\/?$/i.test(originalPath)) { action = "projector.configure"; denialSurface = "projector"; }
        else if (/^\/rest(?:\/|$)/i.test(originalPath)) { action = restAction(req); denialSurface = "rest"; }
        else if (isGraphqlPath) { action = graphqlAction(req); denialSurface = "graphql"; }
        else if (/^\/settings\/(?:api-key|users|telegram|drive-backup)(?:\/|$)/i.test(originalPath)) { action = settingsAction(req); denialSurface = "settings"; }
        else if (/^\/login\/?$/i.test(originalPath)) { action = "authentication.login"; denialSurface = "login"; }
        if (!action) return;

        const identity = !req.auditActor && getSessionIdentity ? getSessionIdentity(req) : null;
        const success = !req.auditDenied && !req.auditGraphqlFailed && res.statusCode >= 200 && res.statusCode < 400;
        const actor = req.auditActor || (identity ? {
          type: "user",
          id: String(identity.id || ""),
          name: identity.username
        } : {
          type: success ? "web" : "unauthenticated",
          id: "",
          name: success ? "Taisto web client" : ""
        });
        const hasCredentials = actor.type === "user" || actor.type === "api_key";
        const sampledDenial = !success && (!hasCredentials || req.auditDenied || DENIAL_STATUSES.has(res.statusCode));
        const safeBody = sampledDenial ? null : action === "projector.command"
          ? { command: typeof req.body?.command === "string" && /^(?:power_(?:toggle|on|off)|freeze|picture_blank|input_(?:video|[abcd]))$/.test(req.body.command) ? req.body.command : null }
          : action === "projector.configure" || action.startsWith("drive_backup.") ? {} : action === "telegram.settings_update"
          ? { enabled: Boolean(req.body && req.body.enabled), auditEnabled: Boolean(req.body && req.body.auditEnabled), tokenProvided: Boolean(req.body && req.body.token) }
          : isGraphqlPath ? {
            query: `[${action}]`, graphqlFields: req.graphqlOperation.fields,
            variables: sanitize(req.body?.variables)
          } : sanitize(req.body || {});
        appendAuditLog({
          actorType: actor.type,
          actorId: actor.id,
          actorName: actor.name,
          action,
          target: originalPath,
          method: req.method,
          path: originalPath,
          statusCode: res.statusCode,
          success,
          sampledDenial,
          denialSurface,
          ipAddress: req.ip || (req.socket && req.socket.remoteAddress) || "",
          details: { body: safeBody }
        });
      } catch (error) {
        console.error("Audit log write failed", error);
      }
    });
    next();
  };
}
