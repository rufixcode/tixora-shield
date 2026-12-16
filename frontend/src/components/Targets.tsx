import { sharedUser, writeRecords } from './workspaceClient';
import { fields, loadInventory, scopeOptions, storageKey, type Target } from "./targetInventory";
import { useState, type FormEvent } from "react";
import { Plus, Search } from "lucide-react";

const fieldClass = "mt-1 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100";
const emptyTarget: Target = {
  id: "",
  name: "",
  url: "",
  owner: "",
  environment: "",
  authorization: "",
  scope: "Review required",
};

export function Targets() {
  const [inventory, setInventory] = useState(() => loadInventory());
  const [draft, setDraft] = useState<Target | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { targets } = inventory;
  const search = query.trim().toLowerCase();
  const visible = targets.filter((target) =>
    [target.name, target.url, target.owner, target.environment, target.scope]
      .some((value) => value.toLowerCase().includes(search)),
  );

  function openEditor(target: Target) {
    setError("");
    setNotice("");
    setDraft(target);
  }

  async function saveTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    setError("");
    const target = { ...draft };
    for (const { name } of fields) target[name] = target[name].trim();

    if (target.id && fields.some(({ name, required }) => required && !target[name])) {
      setError("Complete every required field.");
      return;
    }

    try {
      const url = new URL(target.url);
      if (!/^https?:\/\//i.test(target.url) || url.username || url.password || url.search || url.hash) {
        throw new Error("Invalid base URL");
      }
      if (url.href.length > 2048) throw new Error("URL too long");
      target.url = url.href;
      if (!target.id) target.name = url.hostname.slice(0, 250);
    } catch {
      setError("Enter an HTTP or HTTPS base URL without credentials, query parameters, or a fragment.");
      return;
    }

    if (target.scope === "In scope" && !target.authorization) {
      setError("Add a written authorization reference before marking this target in scope.");
      return;
    }

    if (targets.some((item) => item.url === target.url && item.id !== target.id)) {
      setError("A target with this base URL already exists.");
      return;
    }

    try {
      const next = target.id
        ? targets.map((item) => item.id === target.id ? target : item)
        : [...targets, { ...target, id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-") }];
      await writeRecords(storageKey, JSON.stringify(next));
      setInventory(loadInventory());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save this target.");
      return;
    }
    setQuery("");
    setNotice(target.id ? "Target updated." : "Target added.");
    setDraft(null);
  }

  return (
    <>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-semibold tracking-tight">Targets</h2>
          <p className="mt-2 text-sm text-zinc-400">{sharedUser() ? "Manage shared assessment scope records." : "Manage assessment scope records saved in this browser."}</p>
        </div>
        <button
          type="button"
          disabled={Boolean(draft) || Boolean(inventory.error)}
          onClick={() => openEditor(emptyTarget)}
          className="inline-flex items-center gap-2 rounded-md bg-violet-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          <Plus size={16} /> Add target
        </button>
      </header>

      {inventory.error && <p role="alert" className="mb-4 text-sm text-red-300">{inventory.error}</p>}
      {notice && <p role="status" className="mb-4 text-sm text-emerald-300">{notice}</p>}

      {draft && (
        <form onSubmit={saveTarget} className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900 p-5">
          <h3 className="mb-4 font-medium">{draft.id ? "Edit target" : "Register target"}</h3>
          {!draft.id ? (
            <label className="block text-sm text-zinc-300">
              Website URL
              <input type="url" autoFocus required maxLength={2048} placeholder="https://example.com"
                className={fieldClass} value={draft.url}
                onChange={(event) => setDraft({ ...draft, url: event.target.value })} />
            </label>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map(({ name, label, required }) => (
                <label key={name} className="text-sm text-zinc-300">
                  {label}{required && " (required)"}
                  <input
                    autoFocus={name === "name"}
                    type={name === "url" ? "url" : "text"}
                    required={required}
                    maxLength={name === "url" ? 2048 : 250}
                    value={draft[name]}
                    onChange={(event) => setDraft({ ...draft, [name]: event.target.value })}
                    className={fieldClass}
                  />
                </label>
              ))}
              <label className="text-sm text-zinc-300">Authorization confirmed by
                <input className={fieldClass} maxLength={250} value={draft.approvedBy ?? ""}
                  onChange={(event) => setDraft({ ...draft, approvedBy: event.target.value })} />
              </label>
              <label className="text-sm text-zinc-300">Authorization expires on
                <input className={fieldClass} type="date" value={draft.expiresOn ?? ""}
                  onChange={(event) => setDraft({ ...draft, expiresOn: event.target.value })} />
              </label>
              <label className="text-sm text-zinc-300">In-scope hosts, ports, and paths
                <textarea className={fieldClass} maxLength={2000} value={draft.inScope ?? ""}
                  onChange={(event) => setDraft({ ...draft, inScope: event.target.value })} />
              </label>
              <label className="text-sm text-zinc-300">Out-of-scope hosts, ports, and paths
                <textarea className={fieldClass} maxLength={2000} value={draft.outOfScope ?? ""}
                  onChange={(event) => setDraft({ ...draft, outOfScope: event.target.value })} />
              </label>
              <label className="text-sm text-zinc-300">
                Scope status
                <select
                  value={draft.scope}
                  onChange={(event) => setDraft({ ...draft, scope: event.target.value as Target["scope"] })}
                  className={fieldClass}
                >
                  {scopeOptions.map((scope) => <option key={scope}>{scope}</option>)}
                </select>
              </label>
            </div>
          )}
          {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
          <div className="mt-4 flex gap-3">
            <button type="submit" className="rounded-md bg-violet-600 px-3 py-2 text-sm font-medium text-white">
              Save target
            </button>
            <button type="button" onClick={() => setDraft(null)} className="px-3 py-2 text-sm text-zinc-300">
              Cancel
            </button>
          </div>
        </form>
      )}

      <section className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/70">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h3 className="font-medium">Target inventory</h3>
            <p className="mt-1 text-sm text-zinc-400">
              {targets.length} registered · {targets.filter((target) => target.scope === "In scope").length} in scope
            </p>
          </div>
          <label className="flex items-center gap-2 rounded-md border border-zinc-700 px-3 py-2 text-sm text-zinc-300">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search targets"
              placeholder="Search targets"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="w-40 bg-transparent"
            />
          </label>
        </div>
        {visible.length === 0 ? (
          <p className="border-t border-zinc-800 p-5 text-sm text-zinc-400">
            {targets.length ? "No targets match your search." : "No targets registered."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="bg-zinc-800/80 text-zinc-300">
                <tr>
                  <th className="p-4" scope="col">Target</th>
                  <th className="p-4" scope="col">Owner and environment</th>
                  <th className="p-4" scope="col">Scope</th>
                  <th className="p-4" scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((target) => (
                  <tr key={target.id} className="border-t border-zinc-800">
                    <td className="max-w-72 p-4">
                      <p className="break-all font-medium">{target.name}</p>
                      <p className="break-all text-zinc-400">{target.url}</p>
                    </td>
                    <td className="max-w-52 break-words p-4 text-zinc-300">
                      {[target.owner, target.environment].filter(Boolean).join(" / ") || "—"}
                    </td>
                    <td className="whitespace-nowrap p-4 text-zinc-300">{target.scope}</td>
                    <td className="p-4">
                      <button
                        type="button"
                        disabled={Boolean(draft)}
                        aria-label={`Edit ${target.name}`}
                        onClick={() => openEditor(target)}
                        className="rounded px-2 py-1 text-violet-300 hover:bg-zinc-800 disabled:opacity-50"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
