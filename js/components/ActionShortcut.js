import { useListOrder } from "./ListOrder";
import React from "react";
import { useDispatch, useSelector } from "react-redux";
import { setDiagramVideoConnection } from "../actions/ActionShortcut";
import { useI18n } from "../i18n";
import Icon from "./Icon";

const portLabel = port => [port.portNum, port.slug].filter(value => value != null && value !== "").join(". ");

export default function ActionShortcut({ diagramScreen }) {
  const { t } = useI18n();
  const { sort } = useListOrder();
  const dispatch = useDispatch();
  const { conPort, matrix, cpuPorts = [], id, slug } = diagramScreen;
  const activeId = useSelector(state => state.matrix?.videoConnections?.get(conPort?.id));
  if (!conPort || !matrix) return <div className="alert alert-secondary">{t("displayUnavailable")}</div>;

  const source = matrix.cpuPorts?.find(port => port.id === activeId);
  const titleId = `diagram-title-${id}`;
  const inputId = `diagram-device-${id}`;
  return <article className="taisto-diagram-card" aria-labelledby={titleId}>
    <header className="taisto-diagram-card-header">
      <span className="taisto-tile-icon"><Icon name="display" size={24} /></span>
      <div>
        <div className="taisto-eyebrow">{t("display")} {conPort.portNum}</div>
        <h2 id={titleId}>{conPort.slug || slug || t("display")}</h2>
      </div>
    </header>
    <div className={`taisto-signal${source ? " is-active" : ""}`} role="status">
      <span>{t("currentSource")}</span>
      <strong>{source ? portLabel(source) : t("noSource")}</strong>
    </div>
    <div className="taisto-diagram-card-field">
      <label id={`${inputId}-label`} htmlFor={inputId}>{t("changeSource")}</label>
      <select id={inputId} className="form-control" aria-labelledby={`${inputId}-label ${titleId}`}
        value={cpuPorts.some(port => port.id === activeId) ? activeId : ""}
        disabled={!cpuPorts.length}
        onChange={event => {
          if (event.target.value) dispatch(setDiagramVideoConnection(id, event.target.value));
        }}>
        <option value="" disabled>{t("selectInput")}</option>
        {sort("inputs", cpuPorts).map(port => <option key={port.id} value={port.id}>{portLabel(port)}</option>)}
      </select>
    </div>
  </article>;
}
