import React from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n";
import { useAuth } from "./ProtectedApp";

export default function Settings({ active, children }) {
  const { t } = useI18n();
  const auth = useAuth();
  const admin = auth.authenticated && auth.role === "admin";
  const sections = [
    ["devicesSection", [
      ["matriisit", "matrices"],
      admin && ["projector", "projector"],
      ["diagrams", "diagrams"],
      ["con-groups", "outputGroups", "output-groups"],
      ["oletustilat", "defaults"],
      ["timers", "timers"],
      ["locks", "locks"]
    ]],
    ["administration", [
      admin && ["users", "users"],
      ["audit-logs", "auditLog"],
      ["translations", "translations"]
    ]],
    ["integrations", [
      ["api-key", "apiKeys"],
      admin && ["telegram", "telegram"],
      ["drive-backup", "driveBackups"]
    ]]
  ];
  const [expanded, setExpanded] = React.useState(false);
  const current = sections.flatMap(([, items]) => items).find(item => item && item[0] === active);
  return <div className="taisto-settings-layout">
    <nav className="taisto-settings-nav" aria-label={t("settings")}>
      <button type="button" className="taisto-settings-toggle" aria-expanded={expanded}
        aria-controls="settings-links" onClick={() => setExpanded(!expanded)}>
        {t("settings")}{current && " / " + t(current[1])}
      </button>
      <div id="settings-links" className={expanded ? "is-open" : ""}>
        {sections.map(([title, items]) => <section key={title}>
          <h2 className="taisto-eyebrow">{t(title)}</h2>
          {items.filter(Boolean).map(([id, label, route = id]) =>
            <Link key={id} to={`/settings/${route}`} aria-current={active === id ? "page" : undefined}
              onClick={() => setExpanded(false)}>{t(label)}</Link>
          )}
        </section>)}
      </div>
    </nav>
    <main>{children}</main>
  </div>;
}
