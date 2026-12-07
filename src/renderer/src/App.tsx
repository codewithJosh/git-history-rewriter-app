import { useEffect, useState } from "react";
import type {
  DependencyStatus,
  GitIdentity,
  IdentityMapping,
  MigrationConfig,
  MigrationReport,
  RepositoryInspection,
} from "../../shared/contracts";
import type { DesktopApi } from "../../preload/index";

declare global {
  interface Window {
    desktop: DesktopApi;
  }
}

type Step = "source" | "inspect" | "identities" | "dates" | "preview" | "run" | "results";

export default function App() {
  const [step, setStep] = useState<Step>("source");
  const [sourceKind, setSourceKind] = useState<"local" | "github">("local");
  const [githubUrl, setGithubUrl] = useState("");
  const [localPath, setLocalPath] = useState("");
  const [inspection, setInspection] = useState<RepositoryInspection | null>(null);
  const [dependencies, setDependencies] = useState<DependencyStatus | null>(null);
  const [mappings, setMappings] = useState<IdentityMapping[]>([]);
  const [mode, setMode] = useState<"preserve" | "older-than" | "rewrite-all">("preserve");
  const [cutoffDate, setCutoffDate] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [authorDates, setAuthorDates] = useState(true);
  const [committerDates, setCommitterDates] = useState(true);
  const [report, setReport] = useState<MigrationReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [destinationUrl, setDestinationUrl] = useState("");
  const [forcePush, setForcePush] = useState(false);

  useEffect(() => {
    void window.desktop.detectDependencies().then(setDependencies).catch((reason) => setError(String(reason)));
  }, []);

  async function selectLocal() {
    const selected = await window.desktop.selectRepository();
    if (selected) setLocalPath(selected);
  }

  async function inspect() {
    setBusy(true);
    setError("");
    try {
      const inspected = sourceKind === "local"
        ? await window.desktop.inspectLocal(localPath)
        : await window.desktop.inspectGithub(githubUrl);
      setInspection(inspected);
      setStep("inspect");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  }

  function addMapping(identity: GitIdentity) {
    const name = identity.name;
    const email = identity.email;
    if (mappings.some((mapping) => mapping.existingName === name && mapping.existingEmail === email)) return;
    setMappings((current) => [...current, {
      existingName: name,
      existingEmail: email,
      replacementName: name,
      replacementEmail: email,
      applyToAuthor: true,
      applyToCommitter: true,
    }]);
  }

  function updateMapping(index: number, patch: Partial<IdentityMapping>) {
    setMappings((current) => current.map((mapping, currentIndex) =>
      currentIndex === index ? { ...mapping, ...patch } : mapping));
  }

  function buildConfig(): MigrationConfig {
    return {
      source: sourceKind === "local"
        ? { kind: "local", path: localPath }
        : { kind: "github", url: githubUrl },
      mappings,
      dates: {
        mode,
        cutoffDate: cutoffDate || undefined,
        targetDate: targetDate || undefined,
        author: authorDates,
        committer: committerDates,
      },
    };
  }

  async function runMigration() {
    setBusy(true);
    setError("");
    setStep("run");
    try {
      const result = await window.desktop.runMigration(buildConfig());
      setReport(result);
      setStep("results");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setStep("results");
    } finally {
      setBusy(false);
    }
  }

  async function exportBundle() {
    if (!report?.workspacePath) return;
    try {
      await window.desktop.exportBundle(report.workspacePath);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function exportZip() {
    if (!report?.workspacePath) return;
    try {
      await window.desktop.exportZip(report.workspacePath);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function push() {
    if (!report?.workspacePath) return;
    setBusy(true);
    setError("");
    try {
      await window.desktop.pushGithub(report.workspacePath, destinationUrl, forcePush);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <header>
        <div className="brand">Git History Rewriter</div>
        <div className={`dependency ${dependencies?.ready ? "ready" : "warning"}`}>
          {dependencies?.ready ? "Dependencies ready" : "Dependencies need attention"}
        </div>
      </header>

      <nav aria-label="Migration steps">
        {["source", "inspect", "identities", "dates", "preview", "run", "results"].map((item, index) => (
          <span className={step === item ? "active" : ""} key={item}>{index + 1}. {item}</span>
        ))}
      </nav>

      {error && <aside className="error" role="alert">{error}</aside>}

      {step === "source" && (
        <section>
          <h1>Choose a source repository</h1>
          <div className="source-grid">
            <label className="choice">
              <input type="radio" checked={sourceKind === "github"} onChange={() => setSourceKind("github")} />
              <b>Clone from GitHub</b>
              <small>Public repositories require no authentication. Private repositories use your Git credential manager.</small>
              {sourceKind === "github" && (
                <input className="field" value={githubUrl} onChange={(event) => setGithubUrl(event.target.value)}
                  placeholder="https://github.com/owner/repository.git" />
              )}
            </label>
            <label className="choice">
              <input type="radio" checked={sourceKind === "local"} onChange={() => setSourceKind("local")} />
              <b>Open an existing local repository</b>
              <small>The original repository is never rewritten in place.</small>
              {sourceKind === "local" && (
                <div className="inline">
                  <input className="field" readOnly value={localPath} placeholder="No repository selected" />
                  <button type="button" onClick={selectLocal}>Browse</button>
                </div>
              )}
            </label>
          </div>
          <button className="primary" disabled={busy || (sourceKind === "local" ? !localPath : !githubUrl)}
            onClick={inspect}>{busy ? "Inspecting..." : "Inspect repository"}</button>
          {dependencies && !dependencies.ready && (
            <div className="warning-box">
              <b>Dependency setup</b>
              <p>{dependencies.git.guidance}</p>
              <p>{dependencies.python.guidance}</p>
              <p>{dependencies.filterRepo.guidance}</p>
            </div>
          )}
        </section>
      )}

      {step === "inspect" && inspection && (
        <section>
          <h1>Repository inspection</h1>
          <div className="metrics">
            <div><b>{inspection.totalCommits}</b><span>commits</span></div>
            <div><b>{inspection.branches.length}</b><span>branches</span></div>
            <div><b>{inspection.tags.length}</b><span>tags</span></div>
            <div><b>{inspection.identities.length}</b><span>identities</span></div>
          </div>
          {inspection.warnings.map((warning) => <p className="warning-box" key={warning}>{warning}</p>)}
          <div className="columns">
            <div>
              <h2>Author identities</h2>
              {inspection.authorIdentities.map((identity) => (
                <IdentityRow key={`${identity.name}-${identity.email}`} identity={identity}
                  onAdd={() => addMapping(identity)} />
              ))}
            </div>
            <div>
              <h2>Committer identities</h2>
              {inspection.committerIdentities.map((identity) => (
                <IdentityRow key={`${identity.name}-${identity.email}`} identity={identity}
                  onAdd={() => addMapping(identity)} />
              ))}
            </div>
          </div>
          <button className="primary" onClick={() => setStep("identities")}>Configure mappings</button>
        </section>
      )}

      {step === "identities" && (
        <section>
          <h1>Identity mappings</h1>
          {mappings.length === 0 && <p>No identities selected. Unselected identities will remain unchanged.</p>}
          {mappings.map((mapping, index) => (
            <div className="mapping" key={`${mapping.existingName}-${mapping.existingEmail}`}>
              <div>
                <small>Existing</small>
                <b>{mapping.existingName}</b><span>{mapping.existingEmail}</span>
              </div>
              <div>
                <label>Replacement name
                  <input value={mapping.replacementName}
                    onChange={(event) => updateMapping(index, { replacementName: event.target.value })} />
                </label>
                <label>Replacement email
                  <input value={mapping.replacementEmail}
                    onChange={(event) => updateMapping(index, { replacementEmail: event.target.value })} />
                </label>
              </div>
              <div className="checks">
                <label><input type="checkbox" checked={mapping.applyToAuthor}
                  onChange={(event) => updateMapping(index, { applyToAuthor: event.target.checked })} />Author</label>
                <label><input type="checkbox" checked={mapping.applyToCommitter}
                  onChange={(event) => updateMapping(index, { applyToCommitter: event.target.checked })} />Committer</label>
              </div>
              <button onClick={() => setMappings((current) => current.filter((_, currentIndex) => currentIndex !== index))}>Remove</button>
            </div>
          ))}
          <button onClick={() => setStep("inspect")}>Add another identity</button>
          <button className="primary" onClick={() => setStep("dates")}>Continue</button>
        </section>
      )}

      {step === "dates" && (
        <section>
          <h1>Commit date configuration</h1>
          <label className="choice">
            <input type="radio" checked={mode === "preserve"} onChange={() => setMode("preserve")} />
            <b>Preserve all dates</b><small>Recommended. No author or committer timestamp is changed.</small>
          </label>
          <label className="choice">
            <input type="radio" checked={mode === "older-than"} onChange={() => setMode("older-than")} />
            <b>Rewrite commits older than a cutoff</b>
            {mode === "older-than" && (
              <div className="form-row">
                <label>Cutoff date<input type="datetime-local" value={cutoffDate} onChange={(event) => setCutoffDate(event.target.value)} /></label>
                <label>Replacement date<input type="datetime-local" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} /></label>
              </div>
            )}
          </label>
          <label className="choice">
            <input type="radio" checked={mode === "rewrite-all"} onChange={() => setMode("rewrite-all")} />
            <b>Rewrite all commit dates</b>
            {mode === "rewrite-all" && (
              <label>Replacement date<input type="datetime-local" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} /></label>
            )}
          </label>
          {mode !== "preserve" && (
            <div className="checks">
              <label><input type="checkbox" checked={authorDates} onChange={(event) => setAuthorDates(event.target.checked)} />Author dates</label>
              <label><input type="checkbox" checked={committerDates} onChange={(event) => setCommitterDates(event.target.checked)} />Committer dates</label>
            </div>
          )}
          <button className="primary" onClick={() => setStep("preview")}>Preview migration</button>
        </section>
      )}

      {step === "preview" && inspection && (
        <section>
          <h1>Migration preview</h1>
          <div className="preview">
            <p><b>Repository:</b> {sourceKind === "local" ? localPath : githubUrl}</p>
            <p><b>Commits:</b> {inspection.totalCommits}</p>
            <p><b>Branches / tags:</b> {inspection.branches.length} / {inspection.tags.length}</p>
            <p><b>Mappings:</b> {mappings.length || "None (preserve all identities)"}</p>
            <p><b>Dates:</b> {mode === "preserve" ? "Preserve all dates" : `${mode}; target ${targetDate || "not set"}`}</p>
            <p>Rewriting changes commit hashes, including descendants. Existing commit signatures become invalid. A disposable working copy is used; the source repository is not modified.</p>
          </div>
          <button onClick={() => setStep("dates")}>Back</button>
          <button className="danger" onClick={runMigration} disabled={!dependencies?.ready || busy}>
            Confirm and rewrite disposable copy
          </button>
        </section>
      )}

      {step === "run" && (
        <section>
          <h1>Migration in progress</h1>
          <p>Running real Git operations. The original repository remains untouched.</p>
          <button onClick={() => void window.desktop.cancelMigration()}>Cancel</button>
        </section>
      )}

      {step === "results" && (
        <section>
          <h1>{report?.success ? "Migration verified" : "Migration incomplete"}</h1>
          {report && (
            <>
              <div className="metrics">
                <div><b>{report.rewrittenCommits}</b><span>commits remaining</span></div>
                <div><b>{report.branchesAfter.length}</b><span>branches</span></div>
                <div><b>{report.tagsAfter.length}</b><span>tags</span></div>
                <div><b>{report.fsckPassed ? "Passed" : "Failed"}</b><span>git fsck</span></div>
              </div>
              {report.errors.map((item) => <p className="error" key={item}>{item}</p>)}
            </>
          )}
          {report?.success && (
            <div className="export-grid">
              <div><h2>Git bundle</h2><p>Preserves commits, branches, and tags.</p><button onClick={exportBundle}>Export .bundle</button></div>
              <div><h2>Project ZIP</h2><p>A ZIP contains the project files, not the Git history. Choose Git bundle to preserve commits, branches, and tags.</p><button onClick={exportZip}>Export .zip</button></div>
              <div><h2>Push to GitHub</h2><p>Use an empty destination repository.</p>
                <input className="field" value={destinationUrl} onChange={(event) => setDestinationUrl(event.target.value)}
                  placeholder="https://github.com/owner/new-repository.git" />
                <label><input type="checkbox" checked={forcePush} onChange={(event) => setForcePush(event.target.checked)} />
                  I understand a force-push replaces remote refs and can discard destination history</label>
                <button onClick={push} disabled={busy || !destinationUrl}>Push</button>
              </div>
            </div>
          )}
          <button onClick={() => { setStep("source"); setReport(null); setError(""); }}>Start another migration</button>
        </section>
      )}
    </main>
  );
}

function IdentityRow({ identity, onAdd }: {
  identity: { name: string; email: string; commitCount: number; authorCount: number; committerCount: number };
  onAdd: () => void;
}) {
  return (
    <div className="identity">
      <div><b>{identity.name}</b><span>{identity.email}</span><small>{identity.authorCount} author / {identity.committerCount} committer</small></div>
      <button onClick={onAdd}>Map</button>
    </div>
  );
}
