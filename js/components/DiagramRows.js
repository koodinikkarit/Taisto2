import { ListWeights, useListOrder } from "./ListOrder";
import React from "react";
import { gql, useQuery } from "@apollo/client";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n";
import { dragWeights, screenName } from "../listOrder";
import DiagramGrip from "./DiagramGrip";
import Icon from "./Icon";

const DIAGRAMS = gql`
  query diagrams {
    diagrams {
      id
      slug
      diagramScreens {
        id
        slug
        conPort { id portNum slug }
      }
    }
  }
`;

export default function DiagramRows({ editing = false }) {
  const { data, loading, error } = useQuery(DIAGRAMS, { fetchPolicy: "cache-and-network" });
  const { t } = useI18n();
  const { sort, save, enabled, weights } = useListOrder();
  const diagrams = data?.diagrams || [];
  const items = sort("diagrams", diagrams);
  const sortable = items.length > 1 && weights;
  function move(from, to) {
    if (enabled && from !== to && to >= 0 && to < items.length) save("diagrams", dragWeights(items, from, to));
  }
  return <>
    {loading && !diagrams.length && <p role="status">{t("refreshing")}</p>}
    {error && <div role="alert" className="alert alert-danger">{t("requestFailed")}</div>}
    {!loading && !error && !diagrams?.length && <div className="taisto-runner-empty">{t("noDiagrams")}</div>}
    <ListWeights list="diagrams" items={items} hint={sortable && t("diagramOrderHint")} />
    <ul className={editing ? "taisto-room-list is-editing" : "taisto-room-list"}>
      {items.map((diagram, index) => {
        const screens = sort("screens", diagram.diagramScreens, screenName);
        return <li key={diagram.id}>
          {sortable && <DiagramGrip name={diagram.slug} enabled={enabled} index={index} move={move} />}
          <Link className="taisto-room" draggable={false} to={`${editing ? "/settings" : ""}/diagram/${encodeURIComponent(diagram.slug)}`}>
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
            {editing ? <span className="taisto-room-edit"><Icon name="edit" size={17} />{t("editDiagram")}</span>
              : <span className="taisto-room-arrow"><Icon name="arrow" /></span>}
          </Link>
        </li>;
      })}
    </ul>
  </>;
}
