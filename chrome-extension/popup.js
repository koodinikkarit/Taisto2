"use strict";

const $ = id => document.getElementById(id);
const settings = $("settings");
const controls = $("controls");
const notice = $("notice");
const diagramSelect = $("diagram");
const screens = $("screens");
const connection = $("connection-state");
const liveStatuses = new Map();
let baseUrl = "";
let apiKey = "";
let collections = [];
let view = "diagrams";
const views = {
  diagrams: { url: "/rest/diagrams", last: "lastDiagramId", label: "Kaavio", heading: "Näytöt", empty: "Taistossa ei ole kaavioita." },
  groups: { url: "/rest/con-groups", last: "lastGroupId", label: "Näyttöryhmä", heading: "Ryhmän ohjaus", empty: "Taistossa ei ole näyttöryhmiä." }
};
let generation = 0;
const pendingPorts = new Set();
let refreshInFlight = false;
const projectorInputs = [
  ["input1", "input_video", "Video"], ["input2", "input_a", "Tulo A"],
  ["input3", "input_b", "Tulo B"], ["input4", "input_c", "Tulo C"], ["input5", "input_d", "Tulo D"]
];
let projectorState = null;
let projectorRead = null;
let projectorConfirmation = null;
const projectorKeyHint = "Valitse avaimelle tykin tilan luku ja tarvittavat ohjausoikeudet Taiston API-avainasetuksissa.";

function showNotice(message, error = false) {
  notice.textContent = message;
  notice.className = `notice${error ? " error" : ""}`;
  notice.hidden = !message;
}

function setConnection(message, offline = false) {
  connection.textContent = message;
  connection.classList.toggle("offline", offline);
  connection.classList.toggle("online", !offline && message === "Taisto tavoitettu");
}

function settingsOpen(open) {
  settings.hidden = !open;
  $("settings-toggle").setAttribute("aria-expanded", String(open));
}

function updateBusyControls() {
  const busy = pendingPorts.size > 0;
  $("refresh").disabled = busy;
  $("projector-refresh").disabled = busy || !apiKey || Boolean(projectorRead);
  $("settings-toggle").disabled = busy;
  diagramSelect.disabled = busy || !collections.length;
  for (const name of ["diagrams", "groups", "projector"]) $(`view-${name}`).disabled = busy;
  settings.querySelectorAll("input, button").forEach(element => { element.disabled = busy; });
}

function normalizeServer(raw) {
  let url;
  try { url = new URL(raw.trim()); } catch (_) { throw new Error("Anna kelvollinen Taiston osoite, esimerkiksi http://192.168.1.10:1337."); }
  if (!(["http:", "https:"].includes(url.protocol)) || url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("Käytä HTTP- tai HTTPS-osoitetta ilman polkua, käyttäjätunnusta tai lisäparametreja.");
  }
  return url.origin;
}

function hostPattern(origin) {
  const url = new URL(origin);
  // Chrome host-permission patterns do not include the port.
  return `${url.protocol}//${url.hostname}/*`;
}

async function apiRequest(origin, resource, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(`${origin}${resource}`, {
      ...options,
      signal: controller.signal,
      credentials: "omit",
      cache: "no-store",
      redirect: "error"
    });
    if (!response.ok) {
      const message = response.status === 401 ? "API-avain on virheellinen, vanhentunut tai pois käytöstä."
        : response.status === 403 ? "API-avaimella ei ole oikeutta tähän toimintoon."
        : response.status === 503 ? "Taistoon ei ole määritetty API-avainta eikä anonyymi kirjoitus ole käytössä."
          : `Taisto palautti virheen ${response.status}.`;
      throw Object.assign(new Error(message), { httpStatus: response.status });
    }
    return await response.json();
  } finally { clearTimeout(timeout); }
}

function messageForError(error) {
  if (error && error.name === "AbortError") return "Yhteys aikakatkaistiin. Tarkista palvelin ja verkko.";
  if (error && error.name === "SyntaxError") return "Osoitteessa ei vastaa Taiston rajapinta.";
  if (error instanceof TypeError) return "Yhteyttä Taistoon ei saatu. Tarkista osoite, verkkoyhteys ja Chromen verkkoluvat.";
  return (error && error.message) || "Yhteys Taistoon epäonnistui.";
}

function addElement(parent, tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  parent.appendChild(element);
  return element;
}

function projectorMessage(message, tone = "") {
  const element = $("projector-message");
  element.textContent = message;
  element.className = `screen-status ${tone}`;
  element.hidden = !message;
}

function projectorLabel(state, input) {
  const label = state.labels?.[input[0]];
  return typeof label === "string" && label.trim() ? label : input[2];
}

function powerAction(state) {
  if (state?.powerOn === true) return [state.canPowerOff && canControlProjector(state, "power_off") ? "power_off" : "power_toggle", "Sammuta", "Sammutetaanko tykki?"];
  if (state?.powerOn === false) return [state.canPowerOn && canControlProjector(state, "power_on") ? "power_on" : "power_toggle", "Käynnistä", "Käynnistetäänkö tykki?"];
  if (!canControlProjector(state, "power_toggle")) {
    if (state?.canPowerOn && canControlProjector(state, "power_on")) return ["power_on", "Käynnistä", "Virtatila ei ole tiedossa. Käynnistetäänkö tykki?"];
    if (state?.canPowerOff && canControlProjector(state, "power_off")) return ["power_off", "Sammuta", "Virtatila ei ole tiedossa. Sammutetaanko tykki?"];
  }
  return ["power_toggle", "Vaihda virtatilaa", "Virtatila ei ole tiedossa. Vaihdetaanko tykin virtatilaa silti?"];
}

function canControlProjector(state, command) {
  return Array.isArray(state?.allowedCommands) && state.allowedCommands.includes(command);
}

function renderProjector() {
  const state = projectorState;
  const ready = state?.enabled === true;
  const busy = pendingPorts.has("projector");
  $("projector-controls").hidden = !ready;
  const power = powerAction(state);
  const confirmation = ready && projectorConfirmation?.[0] === power[0] && projectorConfirmation[1] === power[1];
  if (!confirmation) projectorConfirmation = null;
  $("projector-confirmation").hidden = !confirmation;
  const input = $("projector-input");
  const selected = projectorInputs.find(item => item[0] === input.value);
  $("projector-power").disabled = !ready || busy || confirmation || !canControlProjector(state, power[0]);
  input.disabled = !ready || busy || confirmation || input.children.length < 2;
  $("projector-apply").disabled = input.disabled || !selected || selected[0] === state?.currentInput;
  $("projector-freeze").disabled = !ready || busy || confirmation || !canControlProjector(state, "freeze");
  $("projector-blank").disabled = !ready || busy || confirmation || !canControlProjector(state, "picture_blank");
  for (const name of ["confirm", "cancel"]) $(`projector-${name}`).disabled = !confirmation || busy;
  if (!ready) return;
  $("projector-power-state").textContent = state.powerOn === true ? "Päällä" : state.powerOn === false ? "Sammutettu" : "Ei tiedossa";
  const active = projectorInputs.find(item => item[0] === state.currentInput);
  $("projector-active-input").textContent = active ? projectorLabel(state, active) : state.currentInput || "Ei tiedossa";
  $("projector-power").textContent = power[1];
  $("projector-confirmation-text").textContent = power[2];
  $("projector-confirm").textContent = power[0] === "power_toggle" ? "Vahvista" : power[1];
}

function updateProjectorInputs(state) {
  const input = $("projector-input");
  const available = projectorInputs.filter(item => canControlProjector(state, item[1]));
  if (input.children.length !== available.length + 1 ||
      available.some((item, index) => input.children[index + 1]?.value !== item[0])) {
    const previous = input.value;
    input.replaceChildren();
    addElement(input, "option", "", "Valitse lähde").value = "";
    for (const item of available) addElement(input, "option").value = item[0];
    input.value = available.some(item => item[0] === previous) ? previous : "";
  }
  for (const [index, item] of available.entries()) {
    input.children[index + 1].textContent = projectorLabel(state, item);
  }
}

function projectorError(error) {
  if (error.httpStatus === 401 || error.httpStatus === 403) return `${error.message} ${projectorKeyHint}`;
  if (error.httpStatus === 404 || error.name === "SyntaxError") return "Taiston palvelin ei tue tykin ohjausta lisäosasta. Päivitä palvelin.";
  if (error.httpStatus === 409) return "Tykin ohjaus on pois käytöstä tai komentoa ei ole määritetty.";
  if (error.httpStatus === 429) return "Odota hetki ennen seuraavaa komentoa.";
  if (error.httpStatus === 502 || error.httpStatus === 504) return "Taisto ei saanut tykiltä vastausta. Tarkista tykin yhteys.";
  return messageForError(error);
}

async function refreshProjector(origin, currentGeneration, { keepMessage = false } = {}) {
  if (!apiKey || projectorRead?.generation === currentGeneration) return;
  const read = { generation: currentGeneration };
  projectorRead = read;
  updateBusyControls();
  try {
    const state = await apiRequest(origin, "/projector/status", { headers: { "x-api-key": apiKey } });
    if (projectorRead !== read || generation !== currentGeneration) return;
    if (typeof state?.enabled !== "boolean" || !Array.isArray(state.allowedCommands)) throw new SyntaxError("Invalid projector status");
    projectorState = state;
    updateProjectorInputs(state);
    setConnection("Taisto tavoitettu");
    if (!state.enabled) projectorMessage("Ota tykin ohjaus käyttöön Taiston asetuksissa.");
    else if (!state.allowedCommands.length) projectorMessage("Avaimella voi lukea tykin tilan, mutta ei ohjata tykkiä.");
    else if (!keepMessage) projectorMessage("");
    renderProjector();
  } catch (error) {
    if (projectorRead !== read || generation !== currentGeneration) return;
    projectorState = null;
    renderProjector();
    if (error.httpStatus) setConnection("Taisto tavoitettu");
    else setConnection("Tilan haku epäonnistui", true);
    projectorMessage(projectorError(error), "error");
  } finally {
    if (projectorRead === read) {
      projectorRead = null;
      updateBusyControls();
    }
  }
}

async function sendProjector(command) {
  if (view !== "projector" || controls.hidden || !settings.hidden || !apiKey || !projectorState?.enabled ||
      pendingPorts.size || projectorConfirmation || !canControlProjector(projectorState, command)) return;
  const origin = baseUrl;
  const currentGeneration = generation;
  projectorRead = null; // A read begun before the command must not overwrite its result.
  pendingPorts.add("projector");
  updateBusyControls();
  renderProjector();
  projectorMessage("Lähetetään komentoa…");
  try {
    const result = await apiRequest(origin, "/projector/command", {
      method: "POST",
      headers: { "x-api-key": apiKey, "content-type": "application/json" },
      body: JSON.stringify({ command })
    });
    if (result?.accepted !== true) throw new Error("Taisto ei vahvistanut komentoa.");
    projectorMessage("Komento lähetetty.", "success");
  } catch (error) {
    projectorMessage(projectorError(error), "error");
  } finally {
    await refreshProjector(origin, currentGeneration, { keepMessage: true });
    pendingPorts.delete("projector");
    updateBusyControls();
    renderProjector();
  }
}

function portLabel(port, fallback) {
  if (!port) return fallback;
  const name = port.slug || fallback;
  return port.portNum === null || port.portNum === undefined ? name : `${port.portNum}. ${name}`;
}

function updateCurrent(element, data) {
  if (data.status === "connected" && data.cpuPort) {
    element.textContent = portLabel(data.cpuPort, "Nimetön lähde");
  } else if (data.status === "mixed") {
    element.textContent = "Näytöillä eri lähteitä tai osa tiloista ei ole tiedossa";
  } else if (data.status === "disconnected") {
    element.textContent = "Ei kytkentää";
  } else {
    element.textContent = "Ei tiedossa";
  }
}

async function updateScreen(origin, readStatus, current, inputId) {
  const status = await readStatus(origin, inputId);
  if (current.isConnected) updateCurrent(current, status);
  return status;
}

function createRoutingCard({ name, portNumber, selectId, members, route, sourcePorts }, origin, currentGeneration) {
  const originKey = apiKey;
  const card = addElement(screens, "article", "screen");
  const title = addElement(card, "div", "screen-heading");
  if (portNumber != null) {
    const number = addElement(title, "span", "port-number", String(portNumber));
    number.setAttribute("aria-label", `Lähtöportti ${portNumber}`);
  }
  addElement(title, "h2", "", name);
  if (members) {
    if (members.length) {
      const list = addElement(card, "ul", "member-list");
      list.setAttribute("aria-label", "Ryhmän näytöt");
      for (const port of members) addElement(list, "li", "", portLabel(port, "Nimetön näyttö"));
    } else addElement(card, "p", "muted small", "Ryhmään ei ole määritetty näyttöjä.");
  }
  const currentLine = addElement(card, "div", "current");
  addElement(currentLine, "span", "current-label", "Viimeksi tunnettu lähde");
  const current = addElement(currentLine, "strong", "", "Haetaan…");

  if (!route) {
    current.textContent = members ? "Ei tiedossa" : "Lähtöporttia ei ole määritetty";
    return;
  }
  const { key, requestPath, commandBody, readStatus } = route;
  if (readStatus) {
    if (!liveStatuses.has(key)) liveStatuses.set(key, { readStatus, elements: [] });
    liveStatuses.get(key).elements.push(current);
  } else current.textContent = "Ei tiedossa";
  const actions = addElement(card, "div", "screen-actions");
  const picker = addElement(actions, "div", "source-picker");
  const label = addElement(picker, "label", "", "Uusi lähde");
  label.htmlFor = selectId;
  const select = addElement(picker, "select");
  select.id = selectId;
  const blank = addElement(select, "option", "", "Valitse lähde");
  blank.value = "";
  const options = sourcePorts;
  for (const port of options) {
    const option = addElement(select, "option", "", portLabel(port, "Nimetön lähde"));
    option.value = String(port.id);
  }
  const button = addElement(actions, "button", "button primary", "Vaihda");
  button.type = "button";
  button.setAttribute("aria-label", `Vaihda lähde: ${name}`);
  const hasSelection = () => options.some(port => String(port.id) === select.value);
  const updateButton = () => { button.disabled = !hasSelection() || pendingPorts.has(key); };
  select.disabled = !options.length || pendingPorts.has(key);
  select.addEventListener("change", updateButton);
  updateButton();
  const statusText = addElement(card, "div", "screen-status", options.length ? "" : "Sallittuja lähteitä ei ole.");
  statusText.setAttribute("role", "status");
  statusText.setAttribute("aria-live", "polite");

  button.addEventListener("click", async () => {
    if (origin !== baseUrl || generation !== currentGeneration || !card.isConnected) return;
    const inputId = select.value;
    if (!hasSelection()) {
      statusText.textContent = "Valitse ensin lähde.";
      statusText.className = "screen-status error";
      return;
    }
    if (pendingPorts.has(key)) return;
    pendingPorts.add(key);
    updateBusyControls();
    button.disabled = true;
    select.disabled = true;
    statusText.className = "screen-status";
    statusText.textContent = "Lähetetään vaihtoa…";
    let commandSent = false;
    try {
      const headers = { "Content-Type": "application/json" };
      if (originKey) headers["X-API-Key"] = originKey;
      await apiRequest(origin, requestPath, {
        method: "POST", headers, body: JSON.stringify(commandBody(inputId))
      });
      commandSent = true;
      if (generation !== currentGeneration || !card.isConnected) return;
      statusText.textContent = "Komento lähetetty. Odotetaan tilavahvistusta…";
      const deadline = Date.now() + 15000;
      let confirmed = false;
      while (Date.now() < deadline && generation === currentGeneration && card.isConnected) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        const result = await updateScreen(origin, readStatus, current, inputId);
        if (result.status === "connected" && result.cpuPort && String(result.cpuPort.id) === inputId) { confirmed = true; break; }
      }
      if (generation !== currentGeneration || !card.isConnected) return;
      statusText.className = confirmed ? "screen-status success" : "screen-status error";
      statusText.textContent = confirmed ? "Viimeksi tunnettu tila vastaa valintaa; laitteen kuittausta ei voi varmistaa." : "Vahvistusta ei saatu. Tarkista matriisin yhteys ja päivitä tila.";
    } catch (error) {
      if (generation === currentGeneration && card.isConnected) {
        statusText.className = "screen-status error";
        statusText.textContent = commandSent ? `Komento lähetettiin, mutta tilaa ei saatu: ${messageForError(error)}` : messageForError(error);
        if (commandSent) setConnection("Yhteys tai tilan haku epäonnistui", true);
      }
    } finally {
      pendingPorts.delete(key);
      updateBusyControls();
      if (card.isConnected) { select.disabled = !options.length; updateButton(); }
    }
  });

  if (readStatus) updateScreen(origin, readStatus, current).catch(() => {
    if (current.isConnected) {
      current.textContent = "Tilan haku epäonnistui";
      setConnection("Yhteys tai tilan haku epäonnistui", true);
    }
  });
}

const ports = value => Array.isArray(value) ? value.filter(port => port && port.id != null) : [];

function createScreen(screen, currentGeneration) {
  const con = screen.conPort;
  const path = con?.id != null && `/rest/con-ports/${encodeURIComponent(con.id)}/video-connection`;
  createRoutingCard({
    name: con?.slug || screen.slug || "Näyttö", portNumber: con?.portNum, selectId: `input-${screen.id}`,
    sourcePorts: ports(screen.cpuPorts),
    route: path && { key: `screen:${con.id}`, requestPath: path,
      commandBody: cpuPort => ({ cpuPort }), readStatus: origin => apiRequest(origin, path) }
  }, baseUrl, currentGeneration);
}

function createGroup(group, members, currentGeneration) {
  const path = `/rest/con-groups/${encodeURIComponent(group.id)}`;
  const sources = ports(group.cpuPorts);
  createRoutingCard({
    name: group.slug || "Nimetön näyttöryhmä", selectId: `group-input-${group.id}`, members, sourcePorts: sources,
    route: members.length > 0 && { key: `group:${group.id}`, requestPath: `${path}/execute`,
      commandBody: cpuPortId => ({ cpuPortId }),
      readStatus: sources.length ? async (origin, inputId = sources[0].id) => {
        const data = await apiRequest(origin, `${path}/status?cpuPortId=${encodeURIComponent(inputId)}`);
        return {
          cpuPort: data.currentCpuPort,
          status: data.currentInputStatus === "single" ? "connected" : data.currentInputStatus
        };
      } : null
    }
  }, baseUrl, currentGeneration);
}

function renderScreens() {
  generation++;
  const currentGeneration = generation;
  screens.replaceChildren();
  liveStatuses.clear();
  const selection = collections.find(item => String(item.id) === diagramSelect.value);
  const items = view === "groups" ? ports(selection?.conPorts) :
    (Array.isArray(selection?.diagramScreens) ? selection.diagramScreens.filter(Boolean) : []);
  $("screen-count").textContent = items.length === 1 ? "1 näyttö" : `${items.length} näyttöä`;
  if (!selection) return;
  if (view === "groups") createGroup(selection, items, currentGeneration);
  else if (!items.length) addElement(screens, "div", "empty", "Kaaviossa ei ole näyttöjä.");
  else for (const screen of items) createScreen(screen, currentGeneration);
}

async function loadView() {
  const currentGeneration = ++generation;
  const origin = baseUrl;
  if (!origin) { settingsOpen(true); showNotice("Määritä Taiston osoite aloittaaksesi."); return; }
  showNotice("");
  const active = views[view];
  controls.hidden = false;
  $("open-taisto").href = origin + "/";
  $("open-projector").href = origin + "/projector";
  $("route-controls").hidden = !active;
  $("projector-panel").hidden = Boolean(active);
  if (!active) {
    projectorState = null;
    projectorConfirmation = null;
    $("projector-input").replaceChildren();
    renderProjector();
    updateBusyControls();
    if (!apiKey) {
      projectorMessage(`Lisää lisäosan asetuksiin API-avain. ${projectorKeyHint}`);
      return;
    }
    setConnection("Yhdistetään…");
    projectorMessage("Haetaan tykin tilaa…");
    return refreshProjector(origin, currentGeneration);
  }
  $("route-picker-label").textContent = active.label;
  $("route-heading").textContent = active.heading;
  setConnection("Yhdistetään…");
  diagramSelect.disabled = true;
  try {
    const data = await apiRequest(origin, active.url);
    if (generation !== currentGeneration || origin !== baseUrl) return;
    if (!Array.isArray(data)) throw new Error("Taisto palautti virheellisen luettelon.");
    const saved = await chrome.storage.local.get(active.last);
    if (generation !== currentGeneration || origin !== baseUrl) return;
    collections = data.filter(item => item && item.id != null);
    const previous = diagramSelect.value || String(saved[active.last] || "");
    diagramSelect.replaceChildren();
    for (const item of collections) {
      const option = addElement(diagramSelect, "option", "", item.slug || (view === "groups" ? "Nimetön näyttöryhmä" : "Nimetön kaavio"));
      option.value = String(item.id);
    }
    if (collections.length) {
      diagramSelect.value = collections.some(item => String(item.id) === previous) ? previous : String(collections[0].id);
    }
    setConnection("Taisto tavoitettu");
    renderScreens();
    if (!collections.length) addElement(screens, "div", "empty", active.empty);
    updateBusyControls();
  } catch (error) {
    if (generation !== currentGeneration || origin !== baseUrl) return;
    collections = [];
    diagramSelect.replaceChildren();
    renderScreens();
    setConnection("Ei yhteyttä", true);
    showNotice(messageForError(error), true);
    if (view === "diagrams") settingsOpen(true);
  }
}

for (const name of ["diagrams", "groups", "projector"]) {
  $(`view-${name}`).addEventListener("click", () => {
    if (view === name || pendingPorts.size) return;
    view = name;
    for (const item of ["diagrams", "groups", "projector"]) $(`view-${item}`).setAttribute("aria-pressed", String(view === item));
    collections = [];
    diagramSelect.replaceChildren();
    renderScreens();
    return loadView();
  });
}

$("settings-toggle").addEventListener("click", () => settingsOpen(settings.hidden));
$("cancel-settings").addEventListener("click", () => settingsOpen(false));
$("refresh").addEventListener("click", () => loadView());
$("projector-refresh").addEventListener("click", () => {
  if (view === "projector" && !controls.hidden && !pendingPorts.size) return refreshProjector(baseUrl, generation);
});
$("projector-input").addEventListener("change", renderProjector);
$("projector-apply").addEventListener("click", () => {
  const input = projectorInputs.find(item => item[0] === $("projector-input").value);
  if (input && input[0] !== projectorState?.currentInput) return sendProjector(input[1]);
});
$("projector-power").addEventListener("click", () => {
  if (!projectorState?.enabled || pendingPorts.size) return;
  const action = powerAction(projectorState);
  if (!canControlProjector(projectorState, action[0])) return;
  projectorConfirmation = action;
  renderProjector();
  $("projector-cancel").focus();
});
$("projector-cancel").addEventListener("click", () => {
  projectorConfirmation = null;
  renderProjector();
  $("projector-power").focus();
});
$("projector-confirm").addEventListener("click", () => {
  const confirmation = projectorConfirmation;
  projectorConfirmation = null;
  const action = powerAction(projectorState);
  if (confirmation?.[0] === action[0] && confirmation[1] === action[1]) return sendProjector(action[0]);
  renderProjector();
});
$("projector-freeze").addEventListener("click", () => sendProjector("freeze"));
$("projector-blank").addEventListener("click", () => sendProjector("picture_blank"));
$("server-url").addEventListener("input", () => {
  // Never silently reuse a previously entered secret for a different server.
  if (apiKey && $("api-key").value === apiKey) $("api-key").value = "";
});
diagramSelect.addEventListener("change", () => {
  if (views[view]) chrome.storage.local.set({ [views[view].last]: diagramSelect.value });
  renderScreens();
});

settings.addEventListener("submit", async event => {
  event.preventDefault();
  let origin;
  try { origin = normalizeServer($("server-url").value); }
  catch (error) { showNotice(error.message, true); return; }
  const key = $("api-key").value.trim();
  try {
    // Request is called directly from the user's submit gesture.
    const permission = chrome.permissions.request({ origins: [hostPattern(origin)] });
    // Retire the old controls immediately, before permission or storage awaits.
    generation++;
    controls.hidden = true;
    screens.replaceChildren();
    liveStatuses.clear();
    const granted = await permission;
    if (!granted) {
      if (baseUrl) await loadView();
      showNotice("Taiston osoitteen verkkolupa tarvitaan yhteyttä varten.", true);
      settingsOpen(true);
      return;
    }
    await chrome.storage.local.set({ serverUrl: origin, lastDiagramId: "", lastGroupId: "" });
    if (key) await chrome.storage.session.set({ taistoAuth: { origin, key } });
    else await chrome.storage.session.remove("taistoAuth");
    generation++;
    baseUrl = origin;
    apiKey = key;
    $("server-url").value = origin;
    settingsOpen(false);
    await loadView();
  } catch (error) { showNotice(messageForError(error), true); }
});

async function initialize() {
  try {
    const [local, session] = await Promise.all([chrome.storage.local.get(["serverUrl"]), chrome.storage.session.get("taistoAuth")]);
    if (local.serverUrl) baseUrl = normalizeServer(local.serverUrl);
    if (session.taistoAuth && session.taistoAuth.origin === baseUrl && typeof session.taistoAuth.key === "string") apiKey = session.taistoAuth.key;
    $("server-url").value = baseUrl;
    $("api-key").value = apiKey;
    await loadView();
  } catch (error) { settingsOpen(true); showNotice(messageForError(error), true); }
}

initialize();

setInterval(async () => {
  if (!baseUrl || controls.hidden || !settings.hidden || refreshInFlight) return;
  const origin = baseUrl;
  const currentGeneration = generation;
  if (view === "projector") {
    if (apiKey && !pendingPorts.size) return refreshProjector(origin, currentGeneration, { keepMessage: Boolean(projectorState) });
    return;
  }
  refreshInFlight = true;
  try {
    const results = await Promise.all(Array.from(liveStatuses, async ([key, { readStatus, elements }]) => {
      if (pendingPorts.has(key)) return null;
      try {
        const status = await readStatus(origin);
        if (generation === currentGeneration && origin === baseUrl) {
          for (const element of elements) if (element.isConnected) updateCurrent(element, status);
        }
        return true;
      } catch (_) {
        if (generation === currentGeneration && origin === baseUrl) {
          for (const element of elements) if (element.isConnected) element.textContent = "Tilan haku epäonnistui";
        }
        return false;
      }
    }));
    if (generation === currentGeneration && origin === baseUrl) {
      if (results.includes(false)) setConnection("Yhteys tai tilan haku epäonnistui", true);
      else if (results.includes(true)) setConnection("Taisto tavoitettu");
    }
  } finally { refreshInFlight = false; }
}, 5000);
