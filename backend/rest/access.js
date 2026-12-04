import { authenticateRestApiKey, getRestApiKeyAvailability, recordRestApiKeyUse } from "../TaistoService";
import { restOperatorPermissions } from "../apiKeyPermissions";
import { getSessionIdentity } from "../auth";

export function requestApiKey(req) {
  const header = req.get("x-api-key");
  if (header !== undefined) return header;
  const authorization = req.get("authorization") || "";
  const bearer = /^Bearer(?:\s+(.*))?$/i.exec(authorization);
  return bearer ? (bearer[1] || "").trim() : undefined;
}

const deny = (res, status, message, permission) => res.status(status).json({
  error: { message, ...(permission && { permission }) }
});
const userActor = identity => ({ type: "user", id: String(identity.id || ""), name: identity.username });

export function createRestAccessMiddleware({ requestIdentity }) {
  return async (req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    try {
      const operation = restOperatorPermissions.find(([, , method, path]) => req.method === method && path.test(req.path));
      const presented = requestApiKey(req);
      let key = null;
      if (presented !== undefined) {
        key = authenticateRestApiKey(presented);
        if (!key) {
          req.auditActor = { type: "invalid_api_key", id: "", name: "Invalid API key" };
          return deny(res, 401, "Invalid API key");
        }
        req.auditActor = { type: "api_key", id: key.id, name: key.name };
      }
      // API keys and anonymous mode can only perform explicitly listed operator actions.
      if (!operation) {
        if (key) return deny(res, 403, "Administrator authentication is required for this operation");
        const identity = await requestIdentity(req);
        req.auditActor = identity ? userActor(identity) : { type: "unauthenticated", id: "", name: "" };
        if (identity?.role !== "admin") {
          return deny(res, identity ? 403 : 401, "Administrator authentication is required for this operation");
        }
        // A cross-origin form can submit a simple POST with browser credentials, but not JSON.
        if (req.method !== "DELETE" && !req.is("application/json")) return deny(res, 415, "Expected application/json");
        return next();
      }
      const [permission] = operation;
      if (key) {
        if (!key.permissions.includes(permission)) return deny(res, 403, "API key does not have permission for this operation", permission);
        recordRestApiKeyUse(key.id);
        return next();
      }
      const { anonymousActive, configured } = getRestApiKeyAvailability();
      if (anonymousActive) {
        const identity = getSessionIdentity(req);
        req.auditActor = identity ? userActor(identity) : { type: "anonymous", id: "", name: "Anonymous REST access" };
        return next();
      }
      if (!configured) {
        req.auditActor = { type: "unauthenticated", id: "", name: "No API key configured" };
        return deny(res, 503, "REST API key has not been configured");
      }
      req.auditActor = { type: "invalid_api_key", id: "", name: "Missing API key" };
      return deny(res, 401, "Invalid or missing API key");
    } catch (error) {
      if (error.status === 429) return res.set("Retry-After", "60").status(429).json({ error: { message: "Too many authentication attempts" } });
      return next(error);
    }
  };
}
