import React from "react";
import packageInfo from "../../package.json";
import buildInfo from "../build-info";

export default function AppVersion() {
  return <small className="taisto-version">
    v{packageInfo.version} · {buildInfo.id}
  </small>;
}
