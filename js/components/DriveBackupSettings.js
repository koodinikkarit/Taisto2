import React from "react";
import Settings from "./Settings";
import { useI18n } from "../i18n";

const api = "/settings/drive-backup";
const failureKeys = new Map([
  ["Snapshot or encryption failed", "driveSnapshotFailed"],
  ["OAuth or encryption key file unavailable", "driveMissingFiles"],
  ["Drive upload or verification failed; check credentials and folder access", "driveUploadFailed"]
]);
const formatTime = (value, language) => {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? date.toLocaleString(language === "en" ? "en-GB" : "fi-FI") : "—";
};

const triggerKeys = new Map([
  ["manual", "driveManual"], ["scheduled", "driveScheduled"], ["cli", "driveCli"],
  ["pre-update", "drivePreUpdate"], ["post-update", "drivePostUpdate"], ["legacy", "driveLegacy"]
]);

function ArchiveHash({ hash }) {
  const { t } = useI18n();
  const code = React.useRef(null);
  const [feedback, setFeedback] = React.useState("");
  React.useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 3000);
    return () => clearTimeout(timer);
  }, [feedback]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(hash);
      setFeedback("driveCopied");
    } catch {
      // The Clipboard API may be unavailable on a local HTTP network.
      if (!code.current) return;
      window.getSelection()?.selectAllChildren(code.current);
      setFeedback("driveCopyManually");
    }
  };
  return <div className="taisto-drive-hash">
    <strong>SHA-256</strong>
    <code ref={code}>{hash}</code>
    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={copy} aria-live="polite">
      {t(feedback || "driveCopy")}
    </button>
  </div>;
}

function BackupContents({ contents, bundled }) {
  const { t } = useI18n();
  const { archive, runtime } = contents || {};
  const recorded = Array.isArray(archive) && archive.length > 0;
  const known = bundled ? ["taisto.sqlite", "taisto-secrets.key"] : ["taisto.sqlite"];
  const files = names => <ul>{names.map(name => <li key={name}><code>{name}</code></li>)}</ul>;
  return <div className="taisto-drive-contents">
    <div><strong>{t(recorded ? "driveArchiveFiles" : "driveKnownFiles")}</strong>{files(recorded ? archive : known)}</div>
    {!recorded && <p>{t("driveNoFileList")}</p>}
    {recorded && Array.isArray(runtime) && runtime.length > 0 && <details>
      <summary>{t("driveRuntimeFiles")} ({runtime.length})</summary>
      <p>{t("driveRuntimeHint")}</p>
      {files(runtime)}
    </details>}
  </div>;
}

function BackupHistory({ history = [] }) {
  const { language, t } = useI18n();
  const locale = language === "en" ? "en-GB" : "fi-FI";
  const [expanded, setExpanded] = React.useState(false);
  const limit = 5;
  return <section className="card taisto-drive-history">
    <div className="card-header">
      <strong>{t("driveHistory")}</strong>
      <small>{t("driveHistoryHint")}</small>
    </div>
    {!history.length && <div className="card-block">{t("driveEmptyHistory")}</div>}
    {(expanded ? history : history.slice(0, limit)).map(entry => {
      const { filename, timestamp, trigger, driveId, sha256, bytes, schemaVersion, appVersion, auditCount, bundled, error } = entry;
      const driveLink = /^[\w-]{1,256}$/.test(driveId || "") && !error;
      const local = ["pre-update", "post-update", "cli"].includes(trigger) && Boolean(sha256);
      return <article className="taisto-drive-entry" key={timestamp + ":" + filename}>
        <header>
          <strong>{t(triggerKeys.get(trigger) || "driveLegacy")}</strong>
          <time dateTime={timestamp}>{formatTime(timestamp, language)}</time>
          <span className={error ? "is-failed" : "is-success"}>{t(error ? "failed" : "succeeded")}</span>
        </header>
        {error && <div className="text-danger">{t(failureKeys.get(error) || "driveUnknownFailure")}</div>}
        {(!error || local) && <>
          <div className="taisto-drive-file">
            {local && <strong>{t("driveLocal")}</strong>}
            {driveLink && <a href={"https://drive.google.com/file/d/" + driveId + "/view"} target="_blank" rel="noopener noreferrer">{t("driveOpenFile")} ↗</a>}
            <span>{filename}</span>
          </div>
          <dl className="taisto-drive-facts">
            <div><dt>{t("driveFileSize")}</dt><dd>{bytes > 0 && Number.isSafeInteger(bytes) ? bytes.toLocaleString(locale) + " B" : "—"}</dd></div>
            <div><dt>Taisto</dt><dd>{appVersion || "—"}</dd></div>
            <div><dt>{t("driveSchema")}</dt><dd>{schemaVersion ?? "—"}</dd></div>
            <div><dt>{t("driveAuditCount")}</dt><dd>{auditCount?.toLocaleString(locale) ?? "—"}</dd></div>
          </dl>
          <BackupContents contents={entry.contents} bundled={bundled} />
          {sha256 && <ArchiveHash hash={sha256} />}
        </>}
      </article>;
    })}
    {history.length > limit && <button type="button" className="btn btn-outline-secondary" aria-expanded={expanded}
      onClick={() => setExpanded(!expanded)}>{expanded ? t("driveShowFewer") : t("driveShowAll") + " (" + history.length + ")"}</button>}
  </section>;
}

async function request(path, options) {
  const response = await fetch(api + path, {
    credentials: "same-origin", cache: "no-store", redirect: "error",
    headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}) },
    ...options
  });
  if (!response.ok) throw Object.assign(new Error(), { status: response.status });
  return response;
}

export default function DriveBackupSettings() {
  const { language, t } = useI18n();
  const [status, setStatus] = React.useState(null);
  const [draft, setDraft] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [revision, refresh] = React.useReducer(n => n + 1, 0);
  const [loadError, setLoadError] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  const pending = React.useRef(false);
  const running = Boolean(status && status.running);

  React.useEffect(() => {
    if (busy) return;
    let active = true, timer;
    const controller = new AbortController();
    const poll = async () => {
      try {
        const response = await request("/config", { signal: controller.signal });
        const config = await response.json();
        if (active) { setStatus(config); setLoadError(""); }
      } catch (failure) {
        if (active) {
          const denied = failure.status === 401 || failure.status === 403;
          setLoadError(denied ? "driveAdminRequired" : "driveLoadError");
          if (denied) { setStatus(null); setDraft(null); }
        }
      } finally {
        if (active) timer = setTimeout(poll, running ? 2000 : 10000);
      }
    };
    poll();
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [busy, revision, running]);

  const form = draft || status || { folderId: "", enabled: false };
  const folderId = form.folderId.trim();
  const dirty = Boolean(status && (folderId !== status.folderId || form.enabled !== status.enabled));
  const configured = Boolean(status && status.credentialsConfigured && status.keyConfigured);
  const update = fields => {
    setDraft({ folderId: form.folderId, enabled: form.enabled, ...fields });
    setError(""); setMessage("");
  };
  const submit = async action => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true); setMessage(""); setError("");
    try {
      if (action === "save") {
        await request("/config", { method: "PUT", body: JSON.stringify({ folderId, enabled: form.enabled }) });
        setDraft(null);
        setMessage("driveSaved");
      } else {
        await request("/run", { method: "POST", body: "{}" });
        setStatus(previous => previous && { ...previous, running: true });
        setMessage("driveAccepted");
      }
    } catch (failure) {
      if (failure.status === 401 || failure.status === 403) setError("driveAdminRequired");
      else if (failure.status === 409) setError("driveConflict");
      else setError(action === "save" ? "driveSaveError" : "driveRunError");
    } finally {
      pending.current = false; setBusy(false); refresh();
    }
  };

  return <Settings active="drive-backup">
    <div className="taisto-settings-page taisto-drive">
      <h1>{t("driveBackups")}</h1>
      <p className="taisto-settings-intro">{t("driveIntro")}</p>
      {(loadError || error) && <div className="alert alert-danger" role="alert">{t(error || loadError)}</div>}
      {message && <div className="alert alert-info" role="status">{t(message)}</div>}
      {!status && !loadError && <p role="status">{t("driveLoading")}</p>}
      {status && <>
        <div className="taisto-drive-panels">
          <section className="card">
            <div className="card-header"><strong>{t("driveSettings")}</strong></div>
            <form className="card-block" onSubmit={event => { event.preventDefault(); submit("save"); }}>
              <fieldset disabled={busy || running || Boolean(loadError)}>
                <div className="form-group">
                  <label htmlFor="drive-folder">{t("driveFolder")}</label>
                  <input id="drive-folder" className="form-control" type="text" value={form.folderId}
                    autoComplete="off" spellCheck={false} required={form.enabled} aria-describedby="drive-folder-hint"
                    onChange={event => update({ folderId: event.target.value })} />
                  <small id="drive-folder-hint" className="form-text text-muted">{t("driveFolderHint")}</small>
                </div>
                <label><input type="checkbox" checked={form.enabled} onChange={event => update({ enabled: event.target.checked })} /> {t("driveSchedule")}</label>
                <div><button type="submit" className="btn btn-primary" disabled={!dirty || (form.enabled && (!configured || !folderId))}>{t("save")}</button></div>
              </fieldset>
            </form>
          </section>
          <section className="card">
            <div className="card-header"><strong>{t("driveStatus")}</strong></div>
            <div className="card-block">
              <dl className="taisto-drive-facts">
                <div><dt>Taisto</dt><dd>{status.appVersion || "—"}</dd></div>
                <div><dt>{t("driveSchema")}</dt><dd>{status.schemaVersion ?? "—"}</dd></div>
                <div><dt>{t("driveOAuth")}</dt><dd>{t(status.credentialsConfigured ? "driveConfigured" : "driveMissing")}</dd></div>
                <div><dt>{t("driveEncryption")}</dt>
                  <dd>{status.encryption === "age" ? "age (.age)" : status.encryption === "aes-256-gcm" ? "AES-256-GCM (.enc)" : "—"}</dd></div>
                <div><dt>{t(status.encryption === "age" ? "driveAgeRecipient" : "driveKey")}</dt>
                  <dd>{t(status.keyConfigured ? "driveConfigured" : "driveMissing")}</dd></div>
                <div><dt>{t("driveLastAttempt")}</dt><dd>{formatTime(status.lastAttemptAt, language)}</dd></div>
                <div><dt>{t("driveLastSuccess")}</dt><dd>{formatTime(status.lastSuccessAt, language)}</dd></div>
                {status.lastFilename && <div className="taisto-drive-wide"><dt>{t("driveLastFile")}</dt><dd>{status.lastFilename}</dd></div>}
                {status.lastError && <div className="taisto-drive-wide text-danger"><dt>{t("driveLastError")}</dt><dd>{t(failureKeys.get(status.lastError) || "driveUnknownFailure")}</dd></div>}
              </dl>
              {!configured && <p className="alert alert-warning">{t("driveSetupHint")}</p>}
              {dirty && <p className="form-text text-muted">{t("driveSaveFirst")}</p>}
              <button type="button" className="btn btn-primary" disabled={busy || running || dirty || !status.folderId || !configured || Boolean(loadError)}
                onClick={() => submit("run")}>{t(running ? "driveRunning" : "driveRunNow")}</button>
            </div>
          </section>
        </div>
        <BackupHistory history={status.history} />
      </>}
    </div>
  </Settings>;
}
