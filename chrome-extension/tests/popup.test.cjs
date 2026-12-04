const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

class Element {
  constructor(tag = "div") {
    this.tagName = tag.toLowerCase();
    this.children = [];
    this.handlers = {};
    this.value = "";
    this.textContent = "";
    this.hidden = false;
    this.disabled = false;
    this.isConnected = true;
    this.classList = { toggle() {} };
  }
  appendChild(child) {
    this.children.push(child);
    child.isConnected = this.isConnected;
    return child;
  }
  replaceChildren(...children) {
    const disconnect = item => { item.isConnected = false; item.children.forEach(disconnect); };
    this.children.forEach(disconnect);
    this.children = [];
    this.value = "";
    children.forEach(child => this.appendChild(child));
  }
  addEventListener(type, callback) { this.handlers[type] = callback; }
  setAttribute() {}
  focus() {}
  querySelectorAll() { return []; }
  dispatch(type) { return this.handlers[type]({ preventDefault() {} }); }
}

const ids = ["settings", "controls", "notice", "diagram", "screens", "connection-state", "settings-toggle", "cancel-settings", "refresh", "server-url", "api-key", "open-taisto",
  "route-controls", "route-picker-label", "route-heading", "screen-count", "projector-panel", "open-projector", "view-diagrams", "view-groups", "view-projector",
  ...["refresh", "message", "controls", "power-state", "active-input", "power", "confirmation", "confirmation-text", "cancel", "confirm", "input", "apply", "freeze", "blank"].map(name => `projector-${name}`)];
const nodes = Object.fromEntries(ids.map(id => [id, new Element(id === "diagram" ? "select" : "div")]));
nodes.settings.hidden = true;
nodes.controls.hidden = true;
const document = { getElementById: id => nodes[id], createElement: tag => new Element(tag) };

function area(initial) {
  const data = { ...initial };
  return {
    async get(keys) {
      const names = Array.isArray(keys) ? keys : [keys];
      return Object.fromEntries(names.map(key => [key, data[key]]));
    },
    async set(values) { Object.assign(data, values); },
    async remove(key) { delete data[key]; }
  };
}

const calls = [];
let grant;
let permissionOrigins;
const chrome = {
  storage: {
    local: area({ serverUrl: "http://a.test:1337", lastDiagramId: "room" }),
    session: area({ taistoAuth: { origin: "http://a.test:1337", key: "old-secret" } })
  },
  permissions: { request: ({ origins }) => { permissionOrigins = origins; return new Promise(resolve => { grant = resolve; }); } }
};

let statusReads = 0;
let statusMode = "normal";
let groupRouted = false;
let intervalCallback;
let fakeTime = 0;
const projector = { enabled: true, powerOn: false, currentInput: "input2", labels: { input2: "HDMI-esitys" },
  allowedCommands: ["power_toggle", "input_b", "freeze", "picture_blank"] };
let projectorDenied = false;
const fetchMock = async (url, options = {}) => {
  calls.push({ url, options });
  if (url.endsWith("/projector/status")) {
    return projectorDenied ? { ok: false, status: 401 } : { ok: true, async json() { return { ...projector }; } };
  }
  if (url.endsWith("/projector/command")) {
    const { command } = JSON.parse(options.body);
    if (command === "input_b") projector.currentInput = "input3";
    if (command === "power_toggle") projector.powerOn = !projector.powerOn;
    return { ok: true, async json() { return { accepted: true }; } };
  }
  if (url.startsWith("http://bad.test") && url.endsWith("/rest/diagrams")) return { ok: true, async json() { throw new SyntaxError("server response contains sensitive raw data"); } };
  if (url.endsWith("/rest/diagrams")) return { ok: true, async json() { return [{ id: "room", slug: "Sali", diagramScreens: [{ id: "screen", slug: "Näyttö", conPort: { id: "35", portNum: 1, slug: "Tykki" }, cpuPorts: [{ id: "37", portNum: 2, slug: "Kamera" }] }] }]; } };
  if (url.endsWith("/rest/con-groups")) return { ok: true, async json() { return [{ id: "9", slug: "Sali ja aula",
    conPorts: [{ id: "35", portNum: 1, slug: "Tykki" }, { id: "36", portNum: 2, slug: "Aulan näyttö" }],
    cpuPorts: [{ id: "37", portNum: 2, slug: "Kamera" }]
  }]; } };
  if (url.endsWith("/rest/con-groups/9/execute") && options.method === "POST") {
    groupRouted = true;
    return { ok: true, async json() { return { status: "queued" }; } };
  }
  if (url.endsWith("/rest/con-groups/9/status?cpuPortId=37")) return { ok: true, async json() {
    return groupRouted ? { currentInputStatus: "single", currentCpuPort: { id: "37", portNum: 2, slug: "Kamera" } } :
      { currentInputStatus: "mixed", currentCpuPort: null };
  } };
  if (url.endsWith("/rest/con-ports/35/video-connection") && options.method === "POST") return { ok: true, async json() { return {}; } };
  if (url.endsWith("/rest/con-ports/35/video-connection")) {
    if (statusMode === "failure") throw new TypeError("network error");
    statusReads++;
    if (statusMode === "unknown") return { ok: true, async json() { return { status: "unknown", cpuPort: null }; } };
    return { ok: true, async json() { return statusReads > 1 ? { status: "connected", cpuPort: { id: "37", portNum: 2, slug: "Kamera" } } : { status: "unknown", cpuPort: null }; } };
  }
  throw new Error(`Unexpected request: ${url}`);
};

const context = {
  document, chrome, fetch: fetchMock, URL, AbortController, console, Date: { now: () => fakeTime },
  setInterval(callback) { intervalCallback = callback; },
  setTimeout(callback, ms) { if (ms === 1000) queueMicrotask(() => { fakeTime += ms; callback(); }); return 1; },
  clearTimeout() {}
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "popup.js"), "utf8"), context);

async function flush() { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); }
function findElement(node, matches) {
  if (matches(node)) return node;
  for (const child of node.children) {
    const match = findElement(child, matches);
    if (match) return match;
  }
}
const childTag = (node, tag) => findElement(node, element => element.tagName === tag);

async function run() {
  await flush();
  assert.strictEqual(nodes.diagram.children.length, 1, "diagram list is loaded");
  assert.strictEqual(calls[0].url, "http://a.test:1337/rest/diagrams");
  assert.ok(calls.filter(call => !call.options.method).every(call => !call.options.headers), "reads do not send API keys");
  nodes.diagram.value = "room";
  await nodes.diagram.dispatch("change");
  await flush();
  const card = nodes.screens.children[0];
  const select = childTag(card, "select");
  const button = childTag(card, "button");
  assert.strictEqual(nodes["screen-count"].textContent, "1 näyttö");
  assert.strictEqual(childTag(card, "h2").textContent, "Tykki");
  assert.strictEqual(findElement(card, element => element.className === "port-number").textContent, "1");
  assert.strictEqual(button.disabled, true, "choosing a source is required before switching");
  assert.deepStrictEqual(select.children.map(option => option.value), ["", "37"], "only permitted diagram inputs are listed");
  select.value = "37";
  select.dispatch("change");
  assert.strictEqual(button.disabled, false);
  await button.dispatch("click");
  const post = calls.find(call => call.options.method === "POST");
  assert.strictEqual(post.options.headers["X-API-Key"], "old-secret");
  assert.strictEqual(post.options.body, '{"cpuPort":"37"}');
  assert.strictEqual(post.options.redirect, "error", "redirects must never forward the API key");
  assert.ok(calls.slice(calls.indexOf(post) + 1).some(call => call.url.endsWith("/video-connection") && !call.options.method), "the command must be followed by status confirmation");
  assert.match(card.children.at(-1).textContent, /vastaa valintaa/);
  assert.match(card.children.at(-1).textContent, /kuittausta ei voi varmistaa/);
  statusMode = "unknown";
  await button.dispatch("click");
  assert.match(card.children.at(-1).textContent, /Vahvistusta ei saatu/, "a sent command is not treated as confirmed without matching state");
  statusMode = "failure";
  await intervalCallback();
  assert.match(nodes["connection-state"].textContent, /epäonnistui/, "failed refresh must not leave a green connection indicator");
  statusMode = "normal";
  await intervalCallback();
  assert.match(nodes["connection-state"].textContent, /Taisto tavoitettu/, "a successful refresh restores connectivity status");

  nodes["server-url"].value = "http://b.test:1337";
  nodes["server-url"].dispatch("input");
  assert.strictEqual(nodes["api-key"].value, "", "changing server clears the previously displayed key");
  nodes["api-key"].value = "new-secret";
  const saving = nodes.settings.dispatch("submit");
  assert.deepStrictEqual(Array.from(permissionOrigins), ["http://b.test/*"]);
  assert.strictEqual(nodes.controls.hidden, true, "old controls are hidden before awaiting permission");
  const priorPosts = calls.filter(call => call.options.method === "POST").length;
  await button.dispatch("click");
  assert.strictEqual(calls.filter(call => call.options.method === "POST").length, priorPosts, "detached old controls cannot send a request during origin change");
  grant(true);
  await saving;
  await flush();
  nodes.diagram.value = "room";
  await nodes.diagram.dispatch("change");
  await flush();
  const newCard = nodes.screens.children[0];
  const newSelect = childTag(newCard, "select");
  const newButton = childTag(newCard, "button");
  newSelect.value = "37";
  newSelect.dispatch("change");
  await newButton.dispatch("click");
  const posts = calls.filter(call => call.options.method === "POST");
  assert.strictEqual(posts.at(-1).url, "http://b.test:1337/rest/con-ports/35/video-connection");
  assert.strictEqual(posts.at(-1).options.headers["X-API-Key"], "new-secret");
  assert.ok(posts.filter(call => call.url.startsWith("http://a.test:")).every(call => call.options.headers["X-API-Key"] !== "new-secret"));

  await nodes["view-groups"].dispatch("click");
  await flush();
  const groupCard = nodes.screens.children[0];
  assert.strictEqual(nodes["route-picker-label"].textContent, "Näyttöryhmä");
  assert.strictEqual(nodes["screen-count"].textContent, "2 näyttöä");
  assert.deepStrictEqual(childTag(groupCard, "ul").children.map(item => item.textContent), ["1. Tykki", "2. Aulan näyttö"]);
  assert.match(childTag(groupCard, "strong").textContent, /eri lähteitä/);
  const groupSelect = childTag(groupCard, "select");
  const groupButton = childTag(groupCard, "button");
  assert.deepStrictEqual(groupSelect.children.map(option => option.value), ["", "37"]);
  groupSelect.value = "37";
  groupSelect.dispatch("change");
  await groupButton.dispatch("click");
  const groupPost = calls.find(call => call.url.endsWith("/rest/con-groups/9/execute"));
  assert.strictEqual(groupPost.options.headers["X-API-Key"], "new-secret");
  assert.strictEqual(groupPost.options.body, '{"cpuPortId":"37"}');
  assert.strictEqual(childTag(groupCard, "strong").textContent, "2. Kamera");
  assert.ok(calls.filter(call => call.url.includes("/rest/con-groups") && !call.options.method)
    .every(call => !call.options.headers), "group status is read without credentials");

  const beforeProjector = calls.length;
  await nodes["view-projector"].dispatch("click");
  assert.strictEqual(nodes["route-controls"].hidden, true);
  assert.strictEqual(nodes["projector-panel"].hidden, false);
  assert.strictEqual(nodes["open-projector"].href, "http://b.test:1337/projector");
  assert.strictEqual(nodes["projector-power-state"].textContent, "Sammutettu");
  assert.strictEqual(nodes["projector-active-input"].textContent, "HDMI-esitys");
  assert.strictEqual(nodes["projector-power"].textContent, "Käynnistä");
  assert.strictEqual(calls[beforeProjector].options.headers["x-api-key"], "new-secret");
  assert.strictEqual(calls[beforeProjector].options.redirect, "error");
  await intervalCallback();
  assert.ok(calls.slice(beforeProjector).every(call => call.url.endsWith("/projector/status") && !call.options.method),
    "opening and polling must not send commands");
  await nodes["projector-power"].dispatch("click");
  assert.strictEqual(nodes["projector-confirmation"].hidden, false);
  assert.strictEqual(nodes["projector-confirmation-text"].textContent, "Käynnistetäänkö tykki?");
  await nodes["projector-cancel"].dispatch("click");
  assert.strictEqual(nodes["projector-confirmation"].hidden, true);
  await nodes["projector-power"].dispatch("click");
  projector.powerOn = true;
  await intervalCallback();
  assert.strictEqual(nodes["projector-confirmation"].hidden, true, "a changed power state invalidates a pending toggle confirmation");
  assert.ok(calls.slice(beforeProjector).every(call => !call.options.method), "a cancelled confirmation never sends a command");
  await nodes["projector-power"].dispatch("click");
  assert.strictEqual(nodes["projector-confirmation-text"].textContent, "Sammutetaanko tykki?");
  await nodes["projector-confirm"].dispatch("click");
  assert.strictEqual(nodes["projector-power"].textContent, "Käynnistä");
  nodes["projector-input"].value = "input3";
  nodes["projector-input"].dispatch("change");
  await nodes["projector-apply"].dispatch("click");
  assert.strictEqual(nodes["projector-active-input"].textContent, "Tulo B");
  assert.strictEqual(nodes["projector-apply"].disabled, true);
  await nodes["projector-freeze"].dispatch("click");
  await nodes["projector-blank"].dispatch("click");
  const commands = calls.slice(beforeProjector).filter(call => call.options.method === "POST");
  assert.deepStrictEqual(commands.map(call => JSON.parse(call.options.body).command), ["power_toggle", "input_b", "freeze", "picture_blank"]);
  assert.ok(commands.every(call => call.url === "http://b.test:1337/projector/command" && call.options.headers["x-api-key"] === "new-secret"));
  assert.deepStrictEqual(nodes["projector-input"].children.map(option => option.value), ["", "input3"]);
  projector.allowedCommands = [];
  await intervalCallback();
  assert.strictEqual(nodes["projector-active-input"].textContent, "Tulo B");
  for (const name of ["power", "input", "apply", "freeze", "blank"]) assert.strictEqual(nodes[`projector-${name}`].disabled, true);
  await nodes["projector-freeze"].dispatch("click");
  assert.strictEqual(calls.slice(beforeProjector).filter(call => call.options.method === "POST").length, commands.length);
  projectorDenied = true;
  await intervalCallback();
  assert.strictEqual(nodes["projector-controls"].hidden, true);
  assert.match(nodes["projector-message"].textContent, /Valitse avaimelle tykin tilan luku/);
  await nodes["view-diagrams"].dispatch("click");
  nodes["server-url"].value = "http://bad.test";
  nodes["server-url"].dispatch("input");
  const invalidSave = nodes.settings.dispatch("submit");
  grant(true);
  await invalidSave;
  assert.strictEqual(nodes.notice.textContent, "Osoitteessa ei vastaa Taiston rajapinta.", "invalid JSON must not display raw server content");
  const beforeNoKey = calls.length;
  await nodes["view-projector"].dispatch("click");
  await intervalCallback();
  assert.strictEqual(calls.length, beforeNoKey, "projector access is never attempted anonymously");
  assert.match(nodes["projector-message"].textContent, /Lisää lisäosan asetuksiin API-avain/);
  const html = fs.readFileSync(path.join(__dirname, "..", "popup.html"), "utf8");
  assert.match(html, /<header\b[^>]*>[\s\S]*id="connection-state"[\s\S]*<\/header>/, "the connection badge stays in the top bar");
  console.log("Chrome extension popup tests passed");
}

run().catch(error => { console.error(error); process.exitCode = 1; });
