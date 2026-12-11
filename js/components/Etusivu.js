import React from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n";
import Icon from "./Icon";

export default function Etusivu({ diagrams, loading, error }) {
  const { t } = useI18n();
  return <main className="taisto-runner-page">
    <header className="jumbotron">
      <h1>{t("diagrams")}</h1>
      <p>{t("diagramsIntro")}</p>
    </header>
    {loading && <p role="status">{t("refreshing")}</p>}
    {error && <div role="alert" className="alert alert-danger">{t("requestFailed")}</div>}
    {!loading && !error && !diagrams?.length && <div className="taisto-runner-empty">{t("noDiagrams")}</div>}
    <ul className="taisto-room-list">
      {diagrams?.map(diagram => {
        const screens = diagram.diagramScreens || [];
        return <li key={diagram.id}>
          <Link className="taisto-room" to={`/diagram/${encodeURIComponent(diagram.slug)}`}>
            <span className="taisto-tile-icon"><Icon name="diagram" size={25} /></span>
            <div className="taisto-room-name">
              <h2>{diagram.slug}</h2>
              <span>{screens.length} {t(screens.length === 1 ? "oneDisplay" : "manyDisplays")}</span>
            </div>
            <div className="taisto-room-preview">
              {screens.slice(0, 3).map(screen => <span key={screen.id}>
                <Icon name="display" size={16} />
                <span>{screen.conPort?.slug || screen.slug || t("display")}</span>
              </span>)}
              {screens.length > 3 && <span>+{screens.length - 3}</span>}
            </div>
            <span className="taisto-room-arrow"><Icon name="arrow" /></span>
          </Link>
        </li>;
      })}
    </ul>
  </main>;
}
