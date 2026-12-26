import React from "react";
import Settings from "./Settings";
import CreateDiagram from "./CreateDiagram";
import DiagramRows from "./DiagramRows";
import Icon from "./Icon";
import { useI18n } from "../i18n";

export default function DiagramList() {
  const { t } = useI18n();
  const [creating, setCreating] = React.useState(false);
  const createButton = React.useRef(null);
  const closeForm = () => {
    setCreating(false);
    createButton.current?.focus();
  };

  return <Settings active="diagrams">
    <header className="taisto-settings-heading">
      <h1>{t("diagrams")}</h1>
      <button ref={createButton} type="button" className="btn btn-primary" aria-expanded={creating}
        onClick={() => setCreating(!creating)}>
        <Icon name="plus" size={18} />{t("newDiagram")}
      </button>
    </header>
    {creating && <CreateDiagram onClose={closeForm} />}
    <DiagramRows editing />
  </Settings>;
}
