import { sharedUser, writeRecords } from './workspaceClient';
import { useState, type FormEvent } from "react";
import { loadInventory } from "./targetInventory";

import { loadAssessments, statuses, storageKey, type Assessment, type Status } from "./assessmentInventory";

const inputClass = "mt-1 block w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm";
const buttonClass = "rounded-md bg-violet-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50";

export function Assessments({onRun}:{onRun:(id:string)=>void}) {
  const [history, setHistory] = useState(() => loadAssessments());
  const [inventory] = useState(() => loadInventory());
  const [draft, setDraft] = useState<Assessment | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All statuses");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const eligible = inventory.targets.filter((target) => target.scope === "In scope" && target.authorization.trim() && (!target.expiresOn || target.expiresOn >= new Date().toISOString().slice(0, 10)));
  const search = query.trim().toLowerCase();
  const visible = history.records.filter((record) =>
    (filter === "All statuses" || record.status === filter) &&
    [record.title, record.targetName, record.targetUrl].some((value) => value.toLowerCase().includes(search))
  );

  function edit(record: Assessment) {
    setNotice("");
    setError("");
    setDraft(record);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const title = draft.title.trim();
    if (!title) {
      setError("Enter an assessment title.");
      return;
    }

    const current = loadAssessments();
    if (current.error) {
      setError(current.error);
      return;
    }

    let record = { ...draft, title, notes: draft.notes.trim() };
    if (!draft.id) {
      const target = loadInventory().targets.find((item) =>
        item.id === draft.targetId && item.scope === "In scope" && item.authorization.trim() && (!item.expiresOn || item.expiresOn >= new Date().toISOString().slice(0, 10))
      );
      if (!target) {
        setError("Choose a target with current in-scope status and a written authorization reference.");
        return;
      }
      record = {
        ...record,
        id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
        targetName: target.name,
        targetUrl: target.url,
        authorization: target.authorization,
        scopeSnapshot: target,
      };
    }
    const records = draft.id
      ? current.records.map((item) => item.id === draft.id ? record : item)
      : [record, ...current.records];

    try {
      await writeRecords(storageKey, JSON.stringify(records));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save this assessment.");
      return;
    }
    setHistory(loadAssessments());
    setDraft(null);
    setFilter("All statuses");
    setQuery("");
    setNotice(draft.id ? "Assessment updated." : "Assessment created.");
  }

  return (
    <>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-semibold tracking-tight">Assessments</h2>
          <p className="mt-2 text-sm text-zinc-400">{sharedUser() ? "Track shared manual assessments." : "Track manual assessments in this browser."}</p>
        </div>
        <button
          type="button"
          className={buttonClass}
          disabled={Boolean(draft) || Boolean(history.error) || eligible.length === 0}
          onClick={() => edit({
            id: "", title: "", targetId: "", targetName: "", targetUrl: "",
            authorization: "", status: "Planned", notes: "",
            categories: "Authentication, access control, input validation",
          })}
        >
          New assessment
        </button>
      </header>
      {(history.error || inventory.error) && (
        <p role="alert" className="mb-4 text-sm text-red-300">{history.error || inventory.error}</p>
      )}
      {!inventory.error && eligible.length === 0 && (
        <p className="mb-4 text-sm text-amber-300">
          On the Targets page, choose Edit to record authorization and mark a target in scope before creating an assessment.
        </p>
      )}
      {notice && <p role="status" className="mb-4 text-sm text-emerald-300">{notice}</p>}

      {draft && (
        <form onSubmit={save} className="mb-6 space-y-4 rounded-xl border border-zinc-800 bg-zinc-900 p-5">
          <h3 className="font-medium">{draft.id ? "Edit assessment" : "Create assessment"}</h3>
          <label className="block text-sm">
            Assessment title
            <input required maxLength={150} className={inputClass} value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
          </label>
          {draft.id ? (
            <p className="break-words text-sm text-zinc-400">{draft.targetName} · {draft.targetUrl}</p>
          ) : (
            <label className="block text-sm">
              In-scope target
              <select required className={inputClass} value={draft.targetId}
                onChange={(event) => setDraft({ ...draft, targetId: event.target.value })}>
                <option value="" disabled>Choose a target</option>
                {eligible.map((target) => (
                  <option key={target.id} value={target.id}>{target.name} ({target.url})</option>
                ))}
              </select>
            </label>
          )}
          <label className="block text-sm">
            Status
            <select className={inputClass} value={draft.status}
              onChange={(event) => setDraft({ ...draft, status: event.target.value as Status })}>
              {statuses.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
          <label className="block text-sm">Assigned assessor
            <input className={inputClass} maxLength={150} value={draft.assessor ?? ""}
              onChange={(event) => setDraft({ ...draft, assessor: event.target.value })} />
          </label>
          <label className="block text-sm">Assessment categories
            <input className={inputClass} maxLength={400} value={draft.categories ?? ""}
              onChange={(event) => setDraft({ ...draft, categories: event.target.value })} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">Started on
              <input type="date" className={inputClass} value={draft.startedOn ?? ""}
                onChange={(event) => setDraft({ ...draft, startedOn: event.target.value })} />
            </label>
            <label className="block text-sm">Completed on
              <input type="date" className={inputClass} min={draft.startedOn} value={draft.completedOn ?? ""}
                onChange={(event) => setDraft({ ...draft, completedOn: event.target.value })} />
            </label>
          </div>
          <label className="block text-sm">
            Notes
            <textarea className={inputClass} value={draft.notes} rows={3} maxLength={2000}
              onChange={(event) => setDraft({ ...draft, notes: event.target.value })} />
          </label>
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <div className="flex gap-3">
            <button type="submit" className={buttonClass}>Save assessment</button>
            <button type="button" className="px-3 text-sm text-zinc-300" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </form>
      )}

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/70">
        <div className="grid gap-3 p-5 sm:grid-cols-2">
          <label className="text-sm">
            Search assessments
            <input type="search" className={inputClass} value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <label className="text-sm">
            Filter by status
            <select className={inputClass} value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option>All statuses</option>
              {statuses.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
        </div>
        {visible.length === 0 && (
          <p className="border-t border-zinc-800 p-5 text-sm text-zinc-400">
            {history.records.length ? "No assessments match your filters." : "No assessments recorded."}
          </p>
        )}
        {visible.length > 0 && (
          <ul>
            {visible.map((record) => (
              <li key={record.id} className="flex flex-wrap justify-between gap-3 border-t border-zinc-800 p-5">
                <div className="min-w-0 flex-1 break-words">
                  <h3 className="font-medium">{record.title}</h3>
                  <p className="text-sm text-zinc-400">{record.targetName} · {record.targetUrl}</p>
                  <p className="text-sm text-zinc-400">Authorization reference at creation: {record.authorization}</p>
                  {record.notes && <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-300">{record.notes}</p>}
                </div>
                <div className="flex flex-wrap items-start gap-3 text-sm">
                  <button type="button" disabled={!!draft} className="primary" onClick={()=>onRun(record.id)}>Run analysis</button>
                  <span className="rounded-full bg-zinc-800 px-3 py-1">{record.status}</span>
                  <button type="button" aria-label={`Edit ${record.title}`} disabled={Boolean(draft)}
                    className="px-2 py-1 text-violet-300 disabled:opacity-50" onClick={() => edit(record)}>
                    Edit
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
