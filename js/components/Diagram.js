import { ListWeights, useListOrder } from "./ListOrder";
import React from "react";
import { graphql } from "@apollo/client/react/hoc";
import gql from "graphql-tag";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n";
import ActionShortcut from "./ActionShortcut";
import { screenName } from "../listOrder";
import Icon from "./Icon";

function Diagram({ diagram, loading, error }) {
  const { t } = useI18n();
  const { sort } = useListOrder();
  const screens = sort("screens", diagram?.diagramScreens, screenName);
  return <main className="taisto-runner-page">
    <header className="jumbotron">
      <Link to="/" className="taisto-back"><Icon name="back" size={16} />{t("diagrams")}</Link>
      <h1>{diagram?.slug || t("diagram")}</h1>
      {screens.length > 0 && <p>{t("diagramIntro")}</p>}
    </header>
    {loading && <p role="status">{t("refreshing")}</p>}
    {!loading && !diagram && <div role="alert" className="alert alert-danger">{t(error ? "requestFailed" : "diagramMissing")}</div>}
    {diagram && !screens.length && <div className="taisto-runner-empty">{t("noDisplays")}</div>}
    <ListWeights list="screens" items={screens} name={screenName} />
    <ListWeights list="inputs" items={screens.flatMap(screen => screen.cpuPorts || [])} />
    <ul className="taisto-diagram-grid">
      {screens.map(screen => <li key={screen.id}><ActionShortcut diagramScreen={screen} /></li>)}
    </ul>
  </main>;
}

export default graphql(gql`
  query ($slug: String!) {
    diagram: diagramBySlug(slug: $slug) {
      id
      slug
      diagramScreens {
        id
        slug
        conPort { id slug portNum }
        cpuPorts { id slug portNum }
        matrix {
          id
          cpuPorts { id slug portNum }
        }
      }
    }
  }
`, {
  options: props => ({ variables: { slug: props.match.params.slug } }),
  props: ({ data: { diagram, loading, error } }) => ({ diagram, loading, error })
})(Diagram);
