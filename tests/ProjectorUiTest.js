// Run after npm run build. Uses an installed Chromium browser, not an actual projector.
const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { promisify } = require("node:util");

function browserPath() {
  const paths = [
    process.env.CHROME_BIN,
    ...[process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA]
      .filter(Boolean).flatMap(base => ["Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe"].map(exe => path.join(base, exe))),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"
  ];
  const browser = paths.find(file => file && fs.existsSync(file));
  if (!browser) throw new Error("Set CHROME_BIN to an installed Chrome/Chromium executable to run this UI test.");
  return browser;
}

// This fixture executes inside the browser before the production application bundle.
function fixture() {
  localStorage.setItem("taisto-language", "fi");
  window.io = () => ({ on() {}, emit() {} });
  const config = { enabled: false, host: "test-projector.invalid", port: 8001, path: "/cgi-bin/web.cgi",
    powerCategory: "4054", powerToggleCode: "15", powerOnCategory: "", powerOffCategory: "", powerOnCode: "", powerOffCode: "" };
  const status = { enabled: false, powerOn: true, currentInput: "input2", labels: { input2: "Camera" }, canPowerOn: false, canPowerOff: false };
  const apiKey = { id: "demo", key: "test-only", name: "Test", enabled: true, permissions: [] };
  const mode = location.search.slice(1);
  const guest = mode === "guest" || mode === "anonymous";
  if (mode) status.enabled = true;
  let publicReads = 0, privateReads = 0, expired = false;
  let savedPermissions;
  let offline = false, confirmPower = false, confirmations = 0;
  const commands = [], saves = [];
  window.confirm = () => { confirmations++; return confirmPower; };
  window.fetch = async (url, init = {}) => {
    if (url === "/auth/status") return Response.json(guest
      ? { authenticated: mode === "anonymous", required: mode !== "anonymous", role: "anonymous", source: "anonymous" }
      : { authenticated: true, required: true, role: mode === "expired" ? "user" : "admin", username: "test" });
    if (url === "/projector/public-status") {
      publicReads++;
      const { enabled, powerOn, currentInput, labels } = status;
      return Response.json({ enabled, powerOn, currentInput, labels });
    }
    if (url === "/projector/status") {
      privateReads++;
      if (expired || guest) return Response.json({}, { status: 401 });
      return offline ? Response.json({}, { status: 502 }) : Response.json(status);
    }
    if (url === "/projector/command" && init.method === "POST") {
      commands.push(JSON.parse(init.body)); return Response.json({ accepted: true });
    }
    if (url === "/settings/projector/config") {
      if (init.method === "PUT") { saves.push(JSON.parse(init.body)); Object.assign(config, saves.at(-1)); }
      return Response.json(config);
    }
    if (url === "/settings/api-key/config") return Response.json({ keys: [apiKey] });
    if (url === "/settings/api-key/config/demo" && init.method === "PATCH") {
      savedPermissions = JSON.parse(init.body).permissions;
      apiKey.permissions = savedPermissions;
      return Response.json(apiKey);
    }
    throw new Error("Unexpected fixture request: " + url);
  };
  // Make the production polling/cooldown intervals advance quickly.
  const realTimeout = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms, ...args) => realTimeout(fn, [2000, 5000, 10000].includes(ms) ? 180 : ms, ...args);
  const query = selector => document.querySelector(selector);
  const findButton = label => [...document.querySelectorAll("main button")].find(b => b.textContent === label);
  const check = (value, msg) => { if (!value) throw new Error(msg); };
  const wait = async (fn, label) => {
    for (let i = 0; i < 300; i++) {
      const value = fn();
      if (value) return value;
      await new Promise(resolve => realTimeout(resolve, 10));
    }
    throw new Error("Timed out: " + label);
  };
  window.addEventListener("load", async () => {
    try {
      if (location.pathname === "/settings/api-key") {
        const summary = await wait(() => query("main details summary"), "API key permission editor");
        check(summary.textContent === "Oikeudet (0)", "new keys start without rights");
        const label = [...document.querySelectorAll("main fieldset label")].find(node => node.textContent.trim() === "Kytke video");
        check(label && !label.querySelector("input").checked, "video permission starts unchecked");
        label.click();
        check(!savedPermissions, "a draft does not change permissions before saving");
        findButton("Tallenna oikeudet").click();
        await wait(() => summary.textContent === "Oikeudet (1)", "updated permission count");
        check(savedPermissions.join("/") === "video.connect", "only the selected permission is saved");
        document.getElementById("outcome").textContent = "PASS";
        return;
      }
      if (guest || mode === "expired") {
        if (mode === "expired") {
          await wait(() => findButton("Sammuta"), "signed-in operator controls");
          expired = true;
        }
        await wait(() => publicReads && query("main .taisto-runner-active-input strong")?.textContent === "Camera", "public input");
        check(query("nav a[href='/projector']")?.textContent === "Tykki", "projector link must remain visible");
        check(query("main .taisto-runner-status")?.textContent === "Päällä", "guest sees power");
        check(!query("main button, main details, a[href='/settings/projector']"), "no guest controls or projector configuration");
        check(!!query("main a[href='/login?next=%2Fprojector']") === (mode !== "anonymous"), "sign in link only when enabled");
        status.powerOn = false;
        await wait(() => query("main .taisto-runner-status")?.textContent === "Pois päältä", "public polling");
        check(!commands.length && (!guest || !privateReads), "guest view must not use private endpoints");
        document.getElementById("outcome").textContent = "PASS";
        return;
      }
      await wait(() => query("main [role=status] a[href='/settings/projector']"), "disabled projector settings link");
      check(!query("main button") && !commands.length, "disabled projector must not expose controls or send commands");
      status.enabled = true;
      await wait(() => query("button[aria-pressed=true]")?.textContent === "Camera", "reported input label");
      check(query("button[aria-pressed=true]").disabled, "current input cannot be resent");
      check([...document.querySelectorAll("button[aria-pressed]")].map(b => b.textContent).join("/") === "Camera/Tulo B/Tulo C/Tulo D/Video", "inputs should be alphabetical by displayed name, including default labels");
      check(findButton("Sammuta") && !findButton("Käynnistä"), "powered-on projector offers to turn off");
      status.powerOn = false;
      await wait(() => findButton("Käynnistä") && !findButton("Sammuta"), "powered-off projector offers to turn on");
      status.powerOn = null;
      await wait(() => findButton("Vaihda virtatilaa"), "unknown power state keeps the neutral label");
      status.powerOn = true;
      const power = await wait(() => findButton("Sammuta"), "reported power is back on");
      check(commands.length === 0, "status polling must not send a command");
      power.click();
      check(confirmations === 1 && commands.length === 0, "cancel must not change power");
      confirmPower = true; power.click(); power.click();
      await wait(() => commands.length === 1, "accepted power command");
      check(confirmations === 2 && commands[0].command === "power_toggle", "one confirmed click sends exactly one named toggle");
      offline = true;
      await wait(() => query("main [role=alert]"), "poll failure replaces the previous state");
      check(!query("main button") && !query("main button[aria-pressed=true]"), "offline page must not show stale controls");
      status.enabled = false; offline = false;
      const settings = await wait(() => query("main [role=status] a[href='/settings/projector']"), "recovered disabled device");
      settings.click();
      const enabled = await wait(() => query("main input[type=checkbox]"), "admin projector form");
      check(!enabled.checked && query("main input[type=number]").value === "8001", "form loads the saved config");
      enabled.click();
      query("main details").open = true;
      check(query("input[name=powerToggleCode]").value === "15", "default toggle code");
      for (const [field, value] of [["powerOnCategory", "855A"], ["powerOnCode", "11"]]) {
        const input = query('input[name="' + field + '"]');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
      query("main button[type=submit]").click();
      await wait(() => saves.length === 1, "admin configuration save");
      check(saves[0].enabled && saves[0].port === 8001 && commands.length === 1, "configuration changes must not trigger hardware commands");
      check(saves[0].powerOnCategory === "855A" && saves[0].powerOnCode === "11", "persist model-specific power settings");
      document.getElementById("outcome").textContent = "PASS";
    } catch (err) { document.getElementById("outcome").textContent = "FAIL: " + err.message; }
  });
}

async function main() {
  const browser = browserPath();
  const bundle = fs.readFileSync(path.resolve(__dirname, "../public/app.js"));
  const page = '<!doctype html><meta charset="utf-8"><div id="root"></div><output id="outcome">PENDING</output><script>(' +
    fixture.toString() + ')()</script><script src="/static/app.js"></script>';
  const server = http.createServer((req, res) => {
    if (req.url.split("?")[0] === "/projector" || req.url === "/settings/api-key") { res.setHeader("Content-Type", "text/html; charset=utf-8"); res.end(page); }
    else if (req.url === "/static/app.js") { res.setHeader("Content-Type", "text/javascript"); res.end(bundle); }
    else { res.writeHead(404).end(); }
  });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "taisto-projector-ui-"));
  try {
    await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
    for (const route of ["/projector", "/projector?guest", "/projector?anonymous", "/projector?expired", "/settings/api-key"]) {
      const { stdout } = await promisify(execFile)(browser, [
      "--headless", "--disable-gpu", "--disable-extensions", "--disable-background-networking",
      "--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage", "--user-data-dir=" + profile,
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--dump-dom", "--virtual-time-budget=15000",
        "http://127.0.0.1:" + server.address().port + route
      ], { windowsHide: true, timeout: 30000 });
      assert.equal(stdout.match(/<output id="outcome">([^<]+)<\/output>/)?.[1], "PASS", `browser smoke test for ${route}`);
    }
    console.log("Projector and API key UI smoke tests passed");
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
