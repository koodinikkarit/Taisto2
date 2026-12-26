import React from "react";
import { useI18n } from "../i18n";
import DiagramRows from "./DiagramRows";

export default function Etusivu() {
  const { t } = useI18n();
  return <main className="taisto-runner-page">
    <header className="jumbotron">
      <h1>{t("diagrams")}</h1>
      <p>{t("diagramsIntro")}</p>
    </header>
    <DiagramRows />
  </main>;
}
