import { useState, type FormEvent } from "react";
import { checkPublicHomepage, type PublicCheckResult } from "./workspaceClient";

export function PublicCheck() {
  const [url, setUrl] = useState("https://tixora-self.vercel.app");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PublicCheckResult | null>(null);
  const [error, setError] = useState("");

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      setResult(await checkPublicHomepage(url.trim()));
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
        </div>
      )}
    </section>
  );
}
