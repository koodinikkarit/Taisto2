import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchTaisto, taistoUrl } from "../src/taisto-http.js";

test("existing HTTP configurations still work and HTTPS can be selected", () => {
  assert.equal(taistoUrl({}, "/rest/matrices").href, "http://localhost:1337/rest/matrices");
  assert.equal(taistoUrl({ protocol: "https", host: "taisto.example", port: 443 }, "/rest/matrices").href,
    "https://taisto.example/rest/matrices");
  assert.equal(taistoUrl({ protocol: "https", host: "2001:db8::1", port: 8443 }, "/rest/diagrams").host,
    "[2001:db8::1]:8443");
});

test("API key requests only use the configured origin; redirects are not followed", async () => {
  const config = { protocol: "https", host: "taisto.example", port: 443, apiKey: "mock-key" };
  const options = { method: "POST", headers: { "Content-Type": "application/json" }, redirect: "follow" };
  let calls = 0;
  const fake = async (url, request) => {
    calls++;
    assert.equal(url.origin, "https://taisto.example");
    assert.equal(request.redirect, "error");
    assert.equal(request.headers["X-API-Key"], "mock-key");
    assert.equal(request.headers["Content-Type"], "application/json");
    return { ok: true };
  };
  await fetchTaisto(fake, config, "/rest/con-groups/1/execute", options);
  assert.throws(() => fetchTaisto(fake, { ...config, protocol: "file" }, "/rest/matrices"));
  assert.throws(() => fetchTaisto(fake, { ...config, host: "taisto.example/extra" }, "/rest/matrices"));
  assert.throws(() => fetchTaisto(fake, config, "/outside"));
  assert.equal(calls, 1);
});
