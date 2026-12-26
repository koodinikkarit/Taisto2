import { ListWeights, withListOrder } from "./ListOrder";
import React from "react";
import Settings from "./Settings";
import { apiKeyPermissionGroups } from "../../backend/apiKeyPermissions";

function KeyPermissions({ entry, save }) {
  const saved = entry.permissions || [];
  const [draft, setDraft] = React.useState(null);
  const [pending, setPending] = React.useState(false);
  const [confirmed, setConfirmed] = React.useState(false);
  const [initiallyOpen] = React.useState(() => saved.length === 0);
  const selected = new Set(draft || saved);
  const changed = selected.size !== saved.length || saved.some(id => !selected.has(id));
  const toggle = (id, checked) => {
    if (checked) selected.add(id); else selected.delete(id);
    setDraft([...selected]);
    setConfirmed(false);
  };
  const persist = async () => {
    setPending(true);
    try {
      if (await save([...selected])) {
        setDraft(null);
        setConfirmed(true);
      }
    } finally { setPending(false); }
  };
  return <details style={{ marginTop: "12px", paddingTop: "9px", borderTop: "1px solid var(--taisto-border)" }} open={initiallyOpen}>
    <summary style={{ cursor: "pointer", fontWeight: 650 }}>Oikeudet ({saved.length})</summary>
    <p className="text-muted" style={{ margin: "8px 0" }}>Valitse vain toiminnot, joita integraatio tarvitsee. Ylläpitäjän toimintoja ei voi antaa API-avaimelle.</p>
    <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginBottom: "10px" }}>
      {apiKeyPermissionGroups.map(group => <fieldset key={group.title} disabled={pending} style={{ flex: "1 1 240px", background: "var(--taisto-subtle)", borderRadius: "var(--taisto-radius)", padding: "10px" }}>
        <legend style={{ fontSize: "1rem", fontWeight: 650 }}>{group.title}</legend>
        {group.items.map(([id, label]) => <label key={id} style={{ display: "block", margin: "3px 0" }}>
          <input type="checkbox" checked={selected.has(id)} onChange={event => toggle(id, event.target.checked)} /> {label}
        </label>)}
      </fieldset>)}
    </div>
    <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
      <button type="button" className="btn btn-primary" disabled={!changed || pending} onClick={persist}>{pending ? "Tallennetaan…" : "Tallenna oikeudet"}</button>
      {changed && <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => setDraft(null)}>Peruuta</button>}
      {confirmed && <span role="status">Oikeudet tallennettu.</span>}
    </div>
  </details>;
}

const formatFinnishLocalTime = value => value
  ? new Date(value).toLocaleString("fi-FI", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
  : "";

const toLocalDateTimeInput = value => {
  if (!value) return "";
  const date = new Date(value);
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
};

const keyName = entry => entry.savedName ?? entry.name ?? "";

class ApiKeySettings extends React.Component {
  constructor(props) {
    super(props);
    this.state = { loading: true, keys: [], error: "", copiedId: "", durationMinutes: "60", anonymousActive: false, anonymousUntil: "", newKeyName: "", newKeyValidity: "30" };
  }

  componentDidMount() {
    this.load();
  }

  load() {
    fetch("/settings/api-key/config", { credentials: "same-origin" })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("API-avaimia ei voitu hakea.")))
      .then(status => this.setState({ loading: false, keys: status.keys || [], anonymousActive: status.anonymousActive, anonymousUntil: status.anonymousUntil || "", error: "" }))
      .catch(error => this.setState({ loading: false, error: error.message }));
  }

  create() {
    fetch("/settings/api-key/config", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: this.state.newKeyName, expiresInDays: this.state.newKeyValidity }) })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("API-avainta ei voitu luoda.")))
      .then(key => this.setState(state => ({ keys: state.keys.concat(key), newKeyName: "", error: "" })))
      .catch(error => this.setState({ error: error.message }));
  }

  remove(id) {
    if (!window.confirm("Poistetaanko tämä API-avain? Sitä käyttävät integraatiot lakkaavat toimimasta.")) return;
    fetch(`/settings/api-key/config/${id}`, { method: "DELETE", credentials: "same-origin" })
      .then(response => response.ok ? this.setState(state => ({ keys: state.keys.filter(key => key.id !== id), copiedId: "", error: "" })) : Promise.reject(new Error("API-avainta ei voitu poistaa.")))
      .catch(error => this.setState({ error: error.message }));
  }

  copy(entry) {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(entry.key).then(() => this.setState({ copiedId: entry.id }));
  }

  setKeyOption(entry, option) {
    return fetch(`/settings/api-key/config/${entry.id}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(option)
    })
      .then(response => response.ok ? response.json() : Promise.reject(new Error(option.permissions ? "API-avaimen oikeuksia ei voitu tallentaa." : "API-avaimen tilaa ei voitu muuttaa.")))
      .then(updated => {
        this.setState(state => ({ keys: state.keys.map(key => key.id === updated.id ? { ...key, ...option } : key), error: "" }));
        return true;
      })
      .catch(error => { this.setState({ error: error.message }); return false; });
  }

  saveName(entry) {
    fetch(`/settings/api-key/config/${entry.id}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: entry.name })
    })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("API-avaimen nimeä ei voitu tallentaa.")))
      .then(updated => this.setState(state => ({ keys: state.keys.map(key => key.id === updated.id ? updated : key), error: "" })))
      .catch(error => this.setState({ error: error.message }));
  }

  saveExpiration(entry, expiresAt) {
    const utcExpiration = expiresAt ? new Date(expiresAt).toISOString() : "";
    fetch(`/settings/api-key/config/${entry.id}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expiresAt: utcExpiration })
    })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("Voimassaoloaikaa ei voitu tallentaa.")))
      .then(updated => this.setState(state => ({ keys: state.keys.map(key => key.id === updated.id ? updated : key), error: "" })))
      .catch(error => this.setState({ error: error.message }));
  }

  allowAnonymous() {
    fetch("/settings/api-key/anonymous", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ durationMinutes: Number(this.state.durationMinutes) })
    })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("Anonyymiä käyttöä ei voitu sallia.")))
      .then(status => this.setState({ anonymousActive: true, anonymousUntil: status.anonymousUntil, error: "" }))
      .catch(error => this.setState({ error: error.message }));
  }

  disableAnonymous() {
    fetch("/settings/api-key/anonymous", { method: "DELETE", credentials: "same-origin" })
      .then(response => response.ok ? this.setState({ anonymousActive: false, anonymousUntil: "", error: "" }) : Promise.reject(new Error("Anonyymiä käyttöä ei voitu katkaista.")))
      .catch(error => this.setState({ error: error.message }));
  }

  render() {
    return <Settings active="api-key">
      <div style={{ maxWidth: "920px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap", marginBottom: "20px" }}>
          <div><h1 style={{ marginBottom: "6px" }}>REST API-avaimet</h1><p style={{ color: "var(--taisto-muted)", margin: 0 }}>Valitse jokaiselle avaimelle sallitut toiminnot. Uudella avaimella ei ole oikeuksia ennen kuin ne tallennetaan.</p></div>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}><input className="form-control" style={{ width: "220px" }} maxLength="80" placeholder="Avaimen nimi" value={this.state.newKeyName} onChange={event => this.setState({ newKeyName: event.target.value })} /><select className="form-control" style={{ width: "170px" }} value={this.state.newKeyValidity} onChange={event => this.setState({ newKeyValidity: event.target.value })}><option value="">Ei vanhene</option><option value="1">1 päivä</option><option value="7">1 viikko</option><option value="30">30 päivää</option><option value="90">90 päivää</option><option value="365">1 vuosi</option></select><button className="btn btn-primary" onClick={() => this.create()}>Luo uusi API-avain</button></div>
        </div>
        {this.state.error && <div className="alert alert-danger">{this.state.error}</div>}
        <div className="card" style={{ marginBottom: "18px" }}><div className="card-block">
          <h2 style={{ marginTop: 0 }}>Anonyymi muutospääsy</h2>
          <p style={{ color: "var(--taisto-muted)" }}>Salli matriisin käyttötoiminnot määräajaksi ilman avainta. Tämä ei salli asetusten muuttamista eikä tykin ohjausta.</p>
          {this.state.anonymousActive ? <div style={{ display: "flex", justifyContent: "space-between", gap: "14px", alignItems: "center", flexWrap: "wrap" }}>
            <div className="alert alert-warning" style={{ margin: 0 }}>Anonyymi käyttö on sallittu {formatFinnishLocalTime(this.state.anonymousUntil)} asti.</div>
            <button className="btn btn-danger" onClick={() => this.disableAnonymous()}>Katkaise nyt</button>
          </div> : <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
            <select className="form-control" style={{ width: "190px" }} value={this.state.durationMinutes} onChange={event => this.setState({ durationMinutes: event.target.value })}><option value="15">15 minuuttia</option><option value="60">1 tunti</option><option value="240">4 tuntia</option><option value="1440">1 päivä</option><option value="10080">1 viikko</option><option value="43200">30 päivää</option></select>
            <button className="btn btn-warning" onClick={() => this.allowAnonymous()}>Salli anonyymisti</button>
          </div>}
        </div></div>
        {this.state.loading ? <div className="card"><div className="card-block">Ladataan…</div></div> : this.state.keys.length === 0 ?
          <div className="alert alert-info">API-avaimia ei ole. REST-muutospyynnöt estetään, kunnes luot avaimen.</div> :
          <div className="list-group"><ListWeights list="apiKeys" items={this.state.keys} name={keyName} />{this.props.sort("apiKeys", this.state.keys, keyName).map(entry => <div className="list-group-item" key={entry.id} style={{ display: "block", opacity: entry.enabled === false ? .58 : 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "14px", alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: "240px" }}><div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}><input className="form-control" style={{ minHeight: "36px" }} maxLength="80" value={entry.name || ""} onChange={event => this.setState(state => ({ keys: state.keys.map(key => key.id === entry.id ? { ...key, savedName: keyName(key), name: event.target.value } : key) }))} /><button className="btn btn-secondary" onClick={() => this.saveName(entry)}>Tallenna nimi</button></div><code style={{ display: "block", padding: "9px", background: "var(--taisto-subtle)", borderRadius: "var(--taisto-radius)", wordBreak: "break-all" }}>{entry.key}</code><div style={{ display: "flex", gap: "8px", alignItems: "center", marginTop: "8px", flexWrap: "wrap" }}><label style={{ margin: 0 }}>Voimassa:</label><input type="datetime-local" className="form-control" style={{ width: "220px", minHeight: "36px" }} value={toLocalDateTimeInput(entry.expiresAt)} onChange={event => this.setState(state => ({ keys: state.keys.map(key => key.id === entry.id ? Object.assign({}, key, { expiresAt: event.target.value }) : key) }))} /><button className="btn btn-secondary" onClick={() => this.saveExpiration(entry, entry.expiresAt || "")}>Tallenna</button>{entry.expiresAt && <button className="btn btn-default" onClick={() => this.saveExpiration(entry, "")}>Ei vanhene</button>}</div><small style={{ display: "block", color: entry.expiresAt && new Date(entry.expiresAt).getTime() <= Date.now() ? "#b42318" : "var(--taisto-muted)" }}>Luotu {formatFinnishLocalTime(entry.createdAt)} · {entry.expiresAt ? (new Date(entry.expiresAt).getTime() <= Date.now() ? "Vanhentunut" : `Vanhenee ${formatFinnishLocalTime(entry.expiresAt)}`) : "Ei vanhene"}</small><small style={{ display: "block", marginTop: "3px", color: "var(--taisto-text)" }}>Käyttökertoja {Number(entry.useCount || 0)} · {entry.lastUsedAt ? `Viimeksi käytetty ${formatFinnishLocalTime(entry.lastUsedAt)}` : "Ei ole käytetty"}</small></div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}><label style={{ margin: 0 }}><input type="checkbox" checked={entry.enabled !== false} onChange={event => this.setKeyOption(entry, { enabled: event.target.checked })} /> Käytössä</label><button className="btn btn-secondary" onClick={() => this.copy(entry)}>{this.state.copiedId === entry.id ? "Kopioitu" : "Kopioi"}</button><button className="btn btn-outline-danger" onClick={() => this.remove(entry.id)}>Poista</button></div>
            </div>
            <KeyPermissions entry={entry} save={permissions => this.setKeyOption(entry, { permissions })} />
          </div>)}</div>}
        <div className="card" style={{ marginTop: "18px" }}><div className="card-block"><h2 style={{ marginTop: 0 }}>Käyttö ja tallennus</h2><pre style={{ marginBottom: "16px", whiteSpace: "pre-wrap" }}>curl -H "X-API-Key: TAISTO_API_KEY" -H "Content-Type: application/json" ...</pre><p style={{ margin: 0, color: "var(--taisto-muted)" }}>Avaimet ja niiden käyttötiedot tallennetaan SQLite-tietokannan <code>rest_api_keys</code>-tauluun. Tietokanta on paikallisesti polussa <code>database/taisto.sqlite</code> ja Dockerissa polussa <code>/usr/src/database/taisto.sqlite</code>. Avaimet tallennetaan salattuina. Ylläpitäjä voi tarkastella niitä tällä sivulla. Varmista salausavain erillään tietokannasta.</p></div></div>
      </div>
    </Settings>;
  }
}

export default withListOrder(ApiKeySettings);
