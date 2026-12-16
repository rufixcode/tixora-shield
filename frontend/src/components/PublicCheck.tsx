import { useState, type FormEvent } from "react";
import type { Assessment } from "./assessmentInventory";
import { saveReview } from "./reviewData";
import { checkPublicHomepage, workspaceIdentity, type PublicCheckResult } from "./workspaceClient";

export function PublicCheck({ assessments, onSaved }: { assessments: Assessment[]; onSaved: () => void }) {
  const [url, setUrl] = useState("https://tixora-self.vercel.app");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PublicCheckResult | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [assessmentId, setAssessmentId] = useState("");
  const [checkedUrl, setCheckedUrl] = useState("");
  const matching = assessments.filter((item) => item.targetUrl.replace(/\/$/, "") === checkedUrl.replace(/\/$/, ""));
  const destination = matching.find((item) => item.id === assessmentId)?.id ?? (matching.length === 1 ? matching[0].id : "");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!result || !destination || busy || saved) return;
    setBusy(true);
    setError("");
    const notes = [
      `HEAD response from ${checkedUrl}`,
      `Checked at ${result.checkedAt}`,
      `HTTP ${result.status} · Redirect ${result.redirect ? "returned" : "not returned"}`,
      ...result.headers.map(({ name, value }) => `${name}: ${value === null ? "Absent on this response" : value.length > 220 ? value.slice(0, 220) + " [truncated]" : value}`),
    ].join("\n");
    try {
      await saveReview((data) => {
        if (data.observations.some((item) => item.assessmentId === destination && item.notes === notes)) return {};
        return {
          observations: [{
            id: crypto.randomUUID(), assessmentId: destination, asset: checkedUrl,
            service: "HTTPS", source: "Public homepage check", notes,
          }, ...data.observations],
        };
      }, "Saved public homepage observation");
      setSaved(true);
      onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The observation could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const original = workspaceIdentity();
      const homepage = new URL(url.trim()).href;
      const response = await checkPublicHomepage(homepage);
      if (workspaceIdentity() !== original) return;
      setCheckedUrl(homepage);
      setSaved(false);
      setResult(response);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The check could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-5">
      <h3 className="font-medium">Public-facing check</h3>
      <p className="mt-2 text-sm text-zinc-400">Check the Tixora homepage status, redirect, and selected response headers. Deep review stays in your assessment.</p>
      <form onSubmit={run} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1">
          Homepage URL
          <input type="url" required maxLength={2048} value={url} disabled={busy}
            className="mt-1 block w-full rounded border border-zinc-700 bg-zinc-950 p-2"
            onChange={(event) => { setUrl(event.target.value); setResult(null); setError(""); }} />
        </label>
        <button type="submit" className="primary" disabled={busy}>{busy ? "Checking…" : "Run public check"}</button>
      </form>
      {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
      {result && (
        <div className="mt-4">
          <p role="status">HTTPS response received · HTTP {result.status}{result.redirect ? " · Redirect returned" : ""}</p>
          <p className="text-sm text-zinc-400">Checked {new Date(result.checkedAt).toLocaleString()}. Header presence alone does not establish security.</p>
          <dl className="mt-3 space-y-2 text-sm">
            {result.headers.map(({ name, value }) => <div key={name}>
              <dt className="font-medium">{name}</dt>
              <dd className="break-all text-zinc-300">{value ?? "Absent on this response"}</dd>
            </div>)}
          </dl>
          {matching.length > 0 ? (
            <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={save}>
              <label>
                Assessment
                <select required value={destination} disabled={busy}
                  className="mt-1 block w-full rounded border border-zinc-700 bg-zinc-950 p-2"
                  onChange={(event) => { setAssessmentId(event.target.value); setSaved(false); }}>
                  <option value="">Choose an assessment</option>
                  {matching.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                </select>
              </label>
              <button className="primary" type="submit" disabled={busy || saved || !destination}>Save as observation</button>
              {saved && <p role="status">Observation saved.</p>}
            </form>
          ) : <p className="mt-3 text-sm text-zinc-400">Create an assessment for this homepage to save the result.</p>}
        </div>
      )}
    </section>
  );
}
