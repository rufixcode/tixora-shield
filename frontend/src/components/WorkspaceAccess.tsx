import { useEffect, useState, type FormEvent } from "react";
import { loadAssessments } from "./assessmentInventory";
import { loadInventory } from "./targetInventory";
import { readReview } from "./reviewData";
import { checkAI, addAssessor, currentWorkspace, importBrowserRecords, reloadWorkspace, sharedUser, signIn, signOut } from "./workspaceClient";

export function WorkspaceAccess({ onChange,onLogin }: { onChange: () => void; onLogin:()=>void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const email = sharedUser();

  const [ai,setAI]=useState("");
  useEffect(()=>{
    if(!email) return;
    let active=true;
    const update=()=>checkAI().then(status=>{
      if(active) setAI(status.provider+" · "+status.state);
    }).catch(()=>{if(active) setAI("Status unavailable")});
    void update();
    const timer=setInterval(update,10000);
    return ()=>{active=false;clearInterval(timer)};
  },[email]);

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await action();
      setMessage(success);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Workspace request failed.");
    } finally {
      onChange();
      setBusy(false);
    }
  }

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void run(async () => {
      await signIn(String(data.get("email")).trim(), String(data.get("password")));
      form.reset();
      onLogin();
    }, "Shared workspace loaded.");
  }

  return (
    <section className="mt-6 space-y-3 rounded-lg border border-zinc-800 p-3 text-sm">
      <h2 className="font-medium">{email ? "Shared workspace" : "Browser workspace"}</h2>
      {email ? (
        <>
          <p className="break-all text-zinc-400">{email} · {currentWorkspace()?.role}</p>
          <div className="tile space-y-2">
            <h3>AI provider</h3><p>{ai || "Checking…"}</p>
            {ai.includes("llama-server missing") && <p>Place the llama.cpp runtime including its DLLs in Jarvis-prototype/llama or configure SHIELD_LLAMA_SERVER.</p>}
            <p className="text-zinc-400">{ai.startsWith("Groq") ? "Groq receives only severity counts or a CWE and severity. Evidence stays out of AI requests." : "Local drafts use only severity counts or a CWE and severity. The first request may take a minute."}</p>
          </div>
          {currentWorkspace()?.role === "ADMIN" && <form className="tile space-y-4" onSubmit={event=>{
            event.preventDefault();
            const form=event.currentTarget;
            const data=new FormData(form);
            void run(async()=>{
              await addAssessor(String(data.get("email")).trim(),String(data.get("password")));
              form.reset();
            },"Assessor created.");
          }}>
            <h3>Create assessor account</h3>
            <label className="block">Assessor email<input type="email" name="email" required autoComplete="off" className="mt-2 block w-full rounded bg-zinc-800 p-3"/></label>
            <label className="block">Initial password<input type="password" name="password" required minLength={12} maxLength={128} autoComplete="new-password" className="mt-2 block w-full rounded bg-zinc-800 p-3"/></label>
            <button disabled={busy} className="rounded bg-violet-600 px-4 py-2">Create assessor</button>
          </form>}
          <button type="button" className="block text-violet-300" disabled={busy}
            onClick={() => void run(reloadWorkspace, "Workspace reloaded.")}>Reload shared records</button>
          <button type="button" className="block text-violet-300" disabled={busy} onClick={() => void run(async () => {
            const targets = loadInventory(true);
            const assessments = loadAssessments(true);
            if (targets.error || assessments.error) throw new Error(targets.error || assessments.error);
            await importBrowserRecords({ targets: targets.targets, assessments: assessments.records, ...readReview(true) });
          }, "Browser records imported.")}>Import browser records</button>
          <button type="button" className="block text-violet-300" disabled={busy}
            onClick={() => void run(signOut, "Signed out.")}>Sign out</button>
        </>
      ) : window.location.protocol === "file:" ? (
        <p className="text-zinc-400">Offline copy. Records stay in this browser. Export reports before moving the file or clearing site data. Launch the server for sharing and AI.</p>
      ) : (
        <details open>
          <summary className="cursor-pointer text-violet-300">Sign in to share records</summary>
          <form className="mt-3 space-y-3" onSubmit={login}>
            <label className="block">Email
              <input name="email" type="email" required autoComplete="username" className="block w-full rounded border border-zinc-700 bg-zinc-950 p-1" />
            </label>
            <label className="block">Password
              <input name="password" type="password" required autoComplete="current-password" className="block w-full rounded border border-zinc-700 bg-zinc-950 p-1" />
            </label>
            <button type="submit" disabled={busy} className="rounded bg-violet-600 px-3 py-1 text-white">Sign in</button>
          </form>
        </details>
      )}
      {message && <p role="status" className="text-emerald-300">{message}</p>}
      {error && <p role="alert" className="text-red-300">{error}</p>}
    </section>
  );
}
