import { useEffect, useState } from "react";
import { ShieldCheck, LayoutDashboard, Globe, ClipboardList, Radar, TriangleAlert, Sparkles, Files, History, PanelLeft, ArrowUpRight, Settings2 } from "lucide-react";
import { apiUrl, sharedUser, inDemo, toggleDemo } from "./components/workspaceClient";
import { WorkspaceAccess } from "./components/WorkspaceAccess";
import { Targets } from "./components/Targets";
import { Assessments } from "./components/Assessments";
import { ReviewSection } from "./components/ReviewSection";
import { loadAssessments } from "./components/assessmentInventory";
import { loadInventory } from "./components/targetInventory";
import { recentReview, severities } from "./components/reviewData";

const icons = {Dashboard:LayoutDashboard, Targets:Globe, Assessments:ClipboardList, Reconnaissance:Radar,
  Vulnerabilities:TriangleAlert, "AI Analysis":Sparkles, Reports:Files, "Audit Logs":History, Settings:Settings2};
type Section = keyof typeof icons;
const colors = ["#fc7185","#ff995e","#f5ce65","#60a5fa","#94a3b8"];
const offline = location.protocol === "file:";

export default function App() {
  const [, refresh] = useState(0);
  const [page, go] = useState<Section>("Dashboard");
  const [compact, collapse] = useState(false);
  const [service, setService] = useState(offline ? "Offline copy" : "Connecting");
  const [filter, select] = useState("");
  const [verdict, setVerdict] = useState("");
  useEffect(() => {
    if (offline) return;
    const check = () => fetch(apiUrl + "/api/health", {signal:AbortSignal.timeout(4000)})
      .then(async res => setService(res.ok && (await res.json()).status === "ok" ? "API online" : "API offline"))
      .catch(() => setService("API offline"));
    void check();
    const timer=setInterval(check,30000);
    return () => clearInterval(timer);
  }, []);
  function navigate(section:Section, status="") {
    setVerdict(status);
    go(section);
    window.scrollTo(0,0);
  }
  function dashboard() {
    const inventory=loadInventory(), assessments=loadAssessments(), review=recentReview();
    const error=inventory.error || assessments.error || review.error;
    if(error) return <p role="alert">{error}</p>;
    const findings=review.data.findings.filter(x=>!filter || x.assessmentId===filter);
    const confirmed=findings.filter(x=>x.verdict==="Confirmed");
    const pending=findings.filter(x=>x.verdict==="Pending review");
    const open=confirmed.filter(x=>x.resolution!=="Verified fixed");
    const completed=assessments.records.filter(x=>x.status==="Completed").length;
    const cards = [
      ["Registered targets",inventory.targets.length,"Targets",""],
      ["Assessments",assessments.records.length,"Assessments",""],
      ["Pending review",pending.length,"Vulnerabilities","Pending review"],
      ["Confirmed",confirmed.length,"Vulnerabilities","Confirmed"],
    ] as const;
    return <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h2 className="text-3xl font-semibold tracking-tight">Dashboard</h2>
        <p className="mt-1 text-sm text-zinc-400">Assessment progress and findings</p></div>
        <select className="max-w-full rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-sm" aria-label="Filter findings by assessment" value={filter} onChange={e=>select(e.target.value)}>
          <option value="">All assessments</option>
          {assessments.records.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}
        </select>
      </div>
      <div className="my-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map(([label,count,destination,status])=><button key={label} className="tile text-left hover:border-emerald-500" onClick={()=>navigate(destination,status)}>
          <div className="flex justify-between text-sm text-zinc-400">{label}<ArrowUpRight size={16}/></div>
          <div className="mt-4 text-3xl font-semibold tabular-nums">{count}</div>
        </button>)}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <section className="tile"><h3>Severity distribution</h3>
          <p className="mb-6 mt-1 text-sm text-zinc-400">{findings.length} findings across all verdicts</p>
          {severities.map((s,i)=>{
            const n=findings.filter(x=>x.severity===s).length;
            return <div key={s} className="my-4 grid grid-cols-[7rem_1fr_2rem] items-center gap-3 text-sm">
              <span>{s}</span><div className="h-2 rounded-full bg-zinc-800"><div className="h-full rounded-full" style={{background:colors[i],width:100*n/Math.max(1,findings.length)+"%"}}/></div><span className="text-right">{n}</span>
            </div>
          })}
        </section>
        <section className="tile"><h3>Assessment progress</h3>
          <div className="my-6 flex flex-wrap items-center gap-6">
            <div className="grid size-28 place-items-center rounded-full" style={{background:"conic-gradient(#34d399 "+100*completed/Math.max(1,assessments.records.length)+"%, #303038 0)"}}>
              <div className="grid size-24 place-content-center rounded-full bg-zinc-900 text-center text-xl">{completed}/{assessments.records.length}<small className="text-xs text-zinc-400">Completed</small></div>
            </div>
            <div className="space-y-2 text-sm">{["Planned","In progress","Completed"].map(status=><p key={status}>{status} · {assessments.records.filter(x=>x.status===status).length}</p>)}</div>
          </div>
          <p className="border-t border-zinc-800 pt-3 text-sm text-emerald-300">{open.length} confirmed findings awaiting resolution</p>
        </section>
        <section className="tile"><h3>Recent activity</h3>
          {review.data.activity.slice(0,5).map((x,i)=><div className="flex flex-wrap justify-between gap-2 border-b border-zinc-800 py-3 text-sm" key={i}>{x.action}<span className="text-zinc-400">{new Date(x.date).toLocaleDateString()}</span></div>)}
          {!review.data.activity.length && <p className="mt-4 text-sm text-zinc-400">Review activity will appear here.</p>}
        </section>
        <section className="tile"><h3>Next steps</h3>
          {(["Targets","Assessments","Vulnerabilities","Reports"] as const).map((name,i)=><button key={name} className="flex w-full items-center justify-between border-b border-zinc-800 py-3 text-left text-sm text-emerald-300" onClick={()=>navigate(name)}>
            {["Register a website","Manage assessments","Review evidence","Export a report"][i]}<ArrowUpRight size={15}/></button>)}
        </section>
      </div>
    </>
  }
  return <main className="min-h-screen text-zinc-100 md:flex">
    <aside className={"border-r border-zinc-800 bg-zinc-900/70 p-4 md:sticky md:top-0 md:h-screen md:shrink-0 md:overflow-y-auto "+(compact?"md:w-20":"md:w-60")}>
      <div className="mb-6 flex items-center gap-2 px-2 pt-2 text-emerald-300"><ShieldCheck size={27}/><h1 className={"text-xl font-bold tracking-tight "+(compact?"md:hidden":"")}>Tixora Shield</h1></div>
      <nav className="grid grid-cols-2 gap-1 md:grid-cols-1" aria-label="Main navigation">
        {(Object.keys(icons) as Section[]).map(name=>{
          const Icon=icons[name];
          return <button key={name} aria-label={name} title={name} aria-current={name===page?"page":undefined} onClick={()=>navigate(name)}
            className={"flex items-center gap-3 rounded-lg px-3 py-3 text-sm "+(name===page?"bg-emerald-400/10 text-emerald-300":"text-zinc-400 hover:bg-zinc-800 hover:text-white")}>
            <Icon size={18}/><span className={compact?"md:hidden":""}>{name}</span></button>
        })}
      </nav>
    </aside>
    <div className="min-w-0 flex-1">
      <header className="flex items-center gap-3 border-b border-zinc-800 px-5 py-4 text-sm">
        <button title="Toggle navigation" className="hidden md:block" onClick={()=>collapse(!compact)}><PanelLeft size={19}/></button>
        <span className="text-zinc-400">{service}</span>
        {!sharedUser() && <button className="ml-auto rounded border border-zinc-700 px-3 py-1.5 text-xs" onClick={()=>{toggleDemo();select("");refresh(v=>v+1);navigate("Dashboard")}}>{inDemo()?"Exit demo":"Try demo"}</button>}
        <button className="ml-auto truncate text-emerald-300" onClick={()=>navigate("Settings")}>{sharedUser() || (offline?"Browser workspace":"Sign in")}</button>
      </header>
      <div className="mx-auto max-w-7xl p-4 lg:p-8">
        {inDemo() && <p className="mb-4 rounded-lg bg-amber-300/10 p-3 text-sm text-amber-200">Demo workspace · Synthetic records. Exiting or reloading discards demo edits.</p>}
        {page==="Dashboard"?dashboard():page==="Targets"?<Targets/>:page==="Assessments"?<Assessments/>:
          page==="Settings" && inDemo()?<p>Exit demo to manage your workspace.</p>:page==="Settings"?<div className="mx-auto max-w-xl"><h2 className="text-3xl font-semibold">Workspace settings</h2><WorkspaceAccess onChange={()=>{select("");refresh(v=>v+1)}}/></div>:
          <ReviewSection key={page} section={page} initialStatus={verdict} initialAssessment={verdict?filter:""}/>}
      </div>
    </div>
  </main>
}
