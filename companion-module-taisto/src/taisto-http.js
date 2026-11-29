import { isIP } from "node:net";

export function taistoUrl(config, resource) {
  const protocol = config.protocol || "http"; // Existing installations retain their transport.
  if (protocol !== "https" && protocol !== "http") throw new Error("Select HTTP or HTTPS for Taisto");
  const address = String(config.host || "localhost").trim();
  const plain = address.startsWith("[") && address.endsWith("]") ? address.slice(1, -1) : address;
  const ip = isIP(plain);
  if (!ip && (address.length > 253 || !address.split(".").every(label =>
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)
  ))) throw new Error("Enter a Taisto hostname or IP address, without a scheme or path");
  const host = ip === 6 ? "[" + plain + "]" : plain;
  const port = Number(config.port || 1337);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid Taisto port");
  if (typeof resource !== "string" || !resource.startsWith("/rest/") || resource.includes("\\")) {
    throw new Error("Invalid Taisto REST resource");
  }
  const url = new URL(resource, `${protocol}://${host}:${port}`);
  if (!url.pathname.startsWith("/rest/")) throw new Error("Invalid Taisto REST resource");
  return url;
}

export function fetchTaisto(fetchImpl, config, resource, options = {}) {
  const url = taistoUrl(config, resource);
  const headers = { ...(options.headers || {}) };
  const apiKey = String(config.apiKey || "").trim();
  if (apiKey) headers["X-API-Key"] = apiKey;
  return fetchImpl(url, { ...options, headers, redirect: "error" });
}
