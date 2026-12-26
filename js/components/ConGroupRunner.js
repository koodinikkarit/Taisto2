import { ListWeights, useListOrder } from "./ListOrder";
import React from "react";
import { gql, useMutation } from "@apollo/client";
import { useI18n } from "../i18n";
import Icon from "./Icon";

const EXECUTE_CON_GROUP = gql`
  mutation executeConGroup($id: String!, $cpuPortId: String!) {
    executeConGroup(id: $id, cpuPortId: $cpuPortId)
  }
`;

const request = async url => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

function groupPortLabel(port) {
  return port.slug ? `${port.portNum}. ${port.slug}` : String(port.portNum);
}

function GroupRow({ group, status, selected, onSelect, onExecute, busy, waiting }) {
  const { t } = useI18n();
  const { sort } = useListOrder();
  const id = `output-group-${group.id}`;
  const count = group.conPorts.length;
  const current = status?.currentInputStatus === "single" && status.currentCpuPort;
  const mixed = status?.currentInputStatus === "mixed";
  const currentLabel = current ? groupPortLabel(current) : mixed ? t("mixedSources")
    : status === undefined && group.cpuPorts.length ? t("refreshing") : t("unknownSource");
  const selectedPort = group.cpuPorts.find(port => String(port.id) === selected);
  const matching = selectedPort && (current || mixed)
    ? status.outputs.filter(output => output.cpuPortId === selected).length : null;

  return <article className="taisto-group" aria-labelledby={id}>
    <div className="taisto-group-controls">
      <header className="taisto-group-name">
        <span className="taisto-tile-icon"><Icon name="layers" size={24} /></span>
        <div>
          <h2 id={id}>{group.slug}</h2>
          <span role="status" className={count > 0 && matching === count ? "is-live" : ""}>
            {matching == null ? `${count} ${t(count === 1 ? "oneDisplay" : "manyDisplays")}`
              : `${matching}/${count} ${t("onSource")}`}
          </span>
        </div>
      </header>
      <div className="taisto-group-source" role="status">
        <span>{t("currentSource")}</span>
        <strong className={current ? "is-live" : mixed ? "is-mixed" : ""}>{currentLabel}</strong>
      </div>
      <div className="taisto-group-choice">
        <label id={`${id}-label`} htmlFor={`output-group-input-${group.id}`}>{t(selected ? "selectedSource" : "newSource")}</label>
        <select id={`output-group-input-${group.id}`} className="form-control" value={selected}
          aria-labelledby={`${id}-label ${id}`} title={selectedPort && groupPortLabel(selectedPort)}
          disabled={!group.cpuPorts.length || busy} onChange={event => onSelect(event.target.value)}>
          <option value="">{t(group.cpuPorts.length ? "selectSource" : "noInputs")}</option>
          {sort("inputs", group.cpuPorts).map(port => <option key={port.id} value={port.id}>{groupPortLabel(port)}</option>)}
        </select>
      </div>
      <button type="button" className="btn btn-primary" disabled={!selectedPort || busy || waiting}
        aria-labelledby={`${id}-execute ${id}`} onClick={onExecute}>
        <Icon name="play" size={16} /><span id={`${id}-execute`}>{t(busy ? "executing" : waiting ? "wait" : "execute")}</span>
      </button>
    </div>
    <div className="taisto-group-details">
      <ul aria-label={t("groupDisplays")}>
        {sort("outputs", group.conPorts).map(port => <li key={port.id}>
          <span>{port.portNum}</span>{port.slug || t("display")}
        </li>)}
      </ul>
    </div>
  </article>;
}

export default function ConGroupRunner() {
  const { t } = useI18n();
  const { sort } = useListOrder();
  const [executeConGroup] = useMutation(EXECUTE_CON_GROUP);
  const [groups, setGroups] = React.useState([]);
  const [selectedInputs, setSelectedInputs] = React.useState({});
  const [statuses, setStatuses] = React.useState({});
  const [executing, setExecuting] = React.useState("");
  const [cooldowns, setCooldowns] = React.useState({});
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const selectedInputsRef = React.useRef(selectedInputs);
  const groupsRef = React.useRef(groups);
  const cooldownsRef = React.useRef({});
  const cooldownTimersRef = React.useRef([]);

  React.useEffect(() => { selectedInputsRef.current = selectedInputs; }, [selectedInputs]);
  React.useEffect(() => () => cooldownTimersRef.current.forEach(clearTimeout), []);

  const refreshStatuses = React.useCallback(async () => {
    const selections = groupsRef.current.map(group => [
      String(group.id),
      selectedInputsRef.current[group.id] || (group.cpuPorts[0] && group.cpuPorts[0].id)
    ]).filter(([, cpuPortId]) => cpuPortId);
    if (!selections.length) return;
    const results = await Promise.all(selections.map(async ([groupId, cpuPortId]) => {
      try {
        const status = await request(`/rest/con-groups/${encodeURIComponent(groupId)}/status?cpuPortId=${encodeURIComponent(cpuPortId)}`);
        return [groupId, status];
      } catch (_) {
        return [groupId, null];
      }
    }));
    setStatuses(current => ({ ...current, ...Object.fromEntries(results) }));
  }, []);

  React.useEffect(() => {
    let active = true;
    request("/rest/con-groups")
      .then(loadedGroups => {
        if (!active) return;
        const nextGroups = Array.isArray(loadedGroups) ? loadedGroups : [];
        groupsRef.current = nextGroups;
        setGroups(nextGroups);
        setLoading(false);
        refreshStatuses();
      })
      .catch(loadError => {
        if (!active) return;
        setError(loadError.message);
        setLoading(false);
      });
    const timer = setInterval(refreshStatuses, 1500);
    return () => { active = false; clearInterval(timer); };
  }, [refreshStatuses]);

  const execute = async group => {
    const cpuPortId = selectedInputs[group.id];
    if (!cpuPortId) return setError(t("selectInput"));
    if (cooldownsRef.current[group.id]) return;
    cooldownsRef.current = { ...cooldownsRef.current, [group.id]: true };
    setCooldowns(cooldownsRef.current);
    cooldownTimersRef.current.push(setTimeout(() => {
      const nextCooldowns = { ...cooldownsRef.current };
      delete nextCooldowns[group.id];
      cooldownsRef.current = nextCooldowns;
      setCooldowns(nextCooldowns);
    }, 2000));
    setExecuting(group.id);
    setError("");
    try {
      const result = await executeConGroup({ variables: { id: String(group.id), cpuPortId: String(cpuPortId) } });
      if (!result.data || result.data.executeConGroup !== true) throw new Error(t("executionFailed"));
      setTimeout(refreshStatuses, 400);
    } catch (executeError) {
      setError(executeError.message);
    } finally {
      setExecuting("");
    }
  };

  return <main className="taisto-runner-page">
    <header className="jumbotron taisto-runner-hero">
      <h1>{t("outputGroups")}</h1>
      <p>{t("outputGroupsIntro")}</p>
    </header>
    {error && <div role="alert" className="alert alert-danger">{error}</div>}
    <ListWeights list="groups" items={groups} />
    <ListWeights list="inputs" items={groups.flatMap(group => group.cpuPorts)} />
    <ListWeights list="outputs" items={groups.flatMap(group => group.conPorts)} />
    <div className="taisto-group-list">
      {sort("groups", groups).map(group => <GroupRow key={group.id} group={group} status={statuses[group.id]}
        selected={selectedInputs[group.id] || ""} onSelect={value => {
          setSelectedInputs(previous => ({ ...previous, [group.id]: value }));
        }}
        busy={executing === group.id} waiting={cooldowns[group.id]} onExecute={() => execute(group)} />)}
    </div>
    {loading && <div className="taisto-runner-empty">{t("refreshing")}</div>}
    {!loading && !groups.length && !error && <div className="taisto-runner-empty">{t("noOutputGroups")}</div>}
  </main>;
}
