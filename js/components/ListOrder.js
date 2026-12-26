import React from "react";
import { useAuth } from "./ProtectedApp";
import { useI18n } from "../i18n";
import { itemName, sortItems } from "../listOrder";

const endpoint = "/me/list-weights";
const localKey = "taisto:list-weights:anonymous";
const ListContext = React.createContext({ sort: (_, items, name, key) => sortItems(items, {}, name, key) });
export const useListOrder = () => React.useContext(ListContext);

export function withListOrder(Component) {
  return function SortedList(props) {
    const { sort } = useListOrder();
    return <Component {...props} sort={sort} />;
  };
}

async function loadWeights(local) {
  if (!local) {
    const response = await fetch(endpoint, { cache: "no-store" });
    if (!response.ok) throw new Error();
    return response.json();
  }
  const weights = JSON.parse(localStorage.getItem(localKey) || "{}");
  if (!weights.diagrams) {
    const ids = JSON.parse(localStorage.getItem("taisto:diagram-order:anonymous") || "[]");
    weights.diagrams = Object.fromEntries(ids.map((id, i) => [id, ids.length - i]));
  }
  return weights;
}

export function ListOrderProvider({ children }) {
  const { source, id, username } = useAuth();
  return <Preferences key={source + ":" + (id || username)} source={source}>{children}</Preferences>;
}

function Preferences({ source, children }) {
  const local = source === "anonymous";
  const [weights, setWeights] = React.useState(null);
  const [notice, setNotice] = React.useState({});
  const saving = notice.message === "orderSaving";
  const enabled = weights !== null && !saving;
  React.useEffect(() => {
    if (!source) return;
    let active = true;
    loadWeights(local).then(value => {
      if (active) setWeights(value);
    }).catch(() => { if (active) setNotice({ message: "orderLoadFailed" }); });
    return () => { active = false; };
  }, [source, local]);

  React.useEffect(() => {
    if (!["orderSaved", "orderSavedLocally"].includes(notice.message)) return;
    const timeout = setTimeout(() => setNotice({}), 4000);
    return () => clearTimeout(timeout);
  }, [notice]);

  async function save(list, values) {
    if (!enabled) return false;
    const updated = { ...weights, [list]: values };
    setWeights(updated);
    setNotice({ list, message: "orderSaving" });
    try {
      if (local) {
        localStorage.setItem(localKey, JSON.stringify(updated));
      } else {
        const response = await fetch(endpoint + "/" + list, {
          method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values), keepalive: true
        });
        if (response.status !== 204) throw new Error();
      }
      setNotice({ list, message: local ? "orderSavedLocally" : "orderSaved" });
      return true;
    } catch {
      setWeights(weights);
      setNotice({ list, message: "orderSaveFailed" });
      return false;
    }
  }

  const sort = (list, items, name, key) => sortItems(items, weights?.[list], name, key);
  return <ListContext.Provider value={{ sort, save, weights, enabled, notice }}>{children}</ListContext.Provider>;
}

const labels = {
  groups: "outputGroups", screens: "weightDisplays", inputs: "weightSources",
  outputs: "weightOutputs", projectorInputs: "projectorInput", telegramUsers: "weightTelegram"
};

// Editors can show a subset (e.g. the ports of one matrix). Keep other weights intact.
export function ListWeights({ list, items, name = itemName, hint }) {
  const { weights, enabled, save, sort, notice } = useListOrder();
  const { t } = useI18n();
  const [draft, setDraft] = React.useState(null);
  const panel = React.useRef(null);
  const entries = [...new Map((items || []).map(item => [item.id, item])).values()];
  const current = weights?.[list] || {};
  const weighted = entries.some(item => current[item.id]);
  if (entries.length < 2 && !weighted) return null;
  if (!weights) return notice?.message === "orderLoadFailed" ? <p role="alert">{t(notice.message)}</p> : null;

  const valid = Object.values(draft || {}).every(value => value !== "" && Number.isInteger(+value) && Math.abs(+value) <= 9999);
  async function apply(reset) {
    const next = { ...current };
    for (const { id } of entries) {
      const value = reset ? 0 : Number(draft[id] ?? current[id] ?? 0);
      if (value) next[id] = value;
      else delete next[id];
    }
    if (await save(list, next) && panel.current) panel.current.open = false;
  }
  return <div className="taisto-weights">
    <details ref={panel} onToggle={event => setDraft(event.currentTarget.open ? {} : null)}>
      <summary>{t(labels[list] || list)} · {t(weighted ? "weightedOrder" : "editOrder")}</summary>
      {draft && <div className="taisto-weight-panel">
        <p>{t("weightHint")}</p>
        <div className="taisto-weight-grid">
          {sort(list, entries, name).map(item => <label key={item.id}>
            <span>{item.portNum != null && item.slug ? item.portNum + ". " : ""}{name(item)}</span>
            <input type="number" min="-9999" max="9999" step="1" disabled={!enabled}
              onKeyDown={event => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                if (valid && enabled) apply(false);
              }}
              value={draft[item.id] ?? current[item.id] ?? 0}
              onChange={event => setDraft({ ...draft, [item.id]: event.target.value })} />
          </label>)}
        </div>
        <div className="taisto-weight-actions">
          <button type="button" className="btn btn-primary" disabled={!enabled || !valid} onClick={() => apply(false)}>{t("save")}</button>
          <button type="button" className="btn btn-secondary" disabled={!enabled || !weighted} onClick={() => apply(true)}>{t("resetOrder")}</button>
        </div>
      </div>}
    </details>
    {hint && <span>{hint}</span>}
    {notice.list === list && (!draft || notice.message === "orderSaveFailed" || !enabled) && <span role="status" className={notice.message === "orderSaveFailed" ? "is-error" : ""}>{t(notice.message)}</span>}
  </div>;
}
