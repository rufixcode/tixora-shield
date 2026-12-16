import { useEffect, useState } from "react";
import { ShieldCheck, LayoutDashboard, Globe, ClipboardList, Radar, TriangleAlert, Sparkles, Files, History, PanelLeft, ArrowRight, Settings2 } from "lucide-react";
import { apiUrl, sharedUser, inDemo, toggleDemo } from "./components/workspaceClient";
import { WorkspaceAccess } from "./components/WorkspaceAccess";
import { Targets } from "./components/Targets";
import { Assessments } from "./components/Assessments";
import { ReviewSection } from "./components/ReviewSection";
import { Analysis } from "./components/Analysis";
import { currentWorkspace } from "./components/workspaceClient";

const icons = {Dashboard:LayoutDashboard, Targets:Globe, Assessments:ClipboardList, Reconnaissance:Radar,
  Vulnerabilities:TriangleAlert, "AI Analysis":Sparkles, Reports:Files, "Audit Logs":History, Settings:Settings2};
type Section = keyof typeof icons;
const offline = location.protocol === "file:";

export default function App() {
  const [version, refresh] = useState(0);
  const [page, go] = useState<Section>("Dashboard");
  const [compact, collapse] = useState(false);
  const [service, setService] = useState(offline ? "Offline copy" : "Connecting");
  const [filter, select] = useState("");
  const [focus,setFocus]=useState("");
  const [run,setRun]=useState(false);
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
  function navigate(section:Section, id="", status="", item="", analyze=false) {
    setFocus(item);
    select(id);
    setRun(analyze);
    refresh(v=>v+1);
    setVerdict(status);
    go(section);
    window.scrollTo(0,0);
  }
  return <main className="min-h-screen text-zinc-100 md:flex">
    <aside className={"border-r border-zinc-800 bg-zinc-900/70 p-4 md:sticky md:top-0 md:h-screen md:shrink-0 md:overflow-y-auto "+(compact?"md:w-20":"md:w-60")}>
      <div className="mb-6 flex items-center gap-2 px-2 pt-2 text-emerald-300"><ShieldCheck size={27}/><h1 className={"text-xl font-bold tracking-tight "+(compact?"md:hidden":"")}>Tixora Shield</h1></div>
      {page!=="Dashboard" && <button className="primary mb-4 w-full" aria-label="Assessment workflow" onClick={()=>navigate("Dashboard",filter)}><ArrowRight size={16}/><span className={compact?"md:hidden":""}>Assessment workflow</span></button>}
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
        <span className="flex items-center gap-2 whitespace-nowrap text-xs text-zinc-400"><i className={"size-2 rounded-full "+(service==="API online"?"bg-emerald-400":"bg-amber-400")}/>{service}</span>
        {sharedUser() && <span className="badge hidden sm:inline">{currentWorkspace()?.role}</span>}
        {!sharedUser() && <button className="ml-auto rounded border border-zinc-700 px-3 py-1.5 text-xs" onClick={()=>{toggleDemo();select("");refresh(v=>v+1);navigate("Dashboard")}}>{inDemo()?"Exit demo":"Try demo"}</button>}
        <button className="ml-auto truncate text-emerald-300" onClick={()=>navigate("Settings")}>{sharedUser() || (offline?"Browser workspace":"Sign in")}</button>
      </header>
      <div className="mx-auto max-w-7xl p-4 lg:p-8">
        {inDemo() && <p className="mb-4 rounded-lg bg-amber-300/10 p-3 text-sm text-amber-200">Demo workspace · Synthetic records. Exiting or reloading discards demo edits.</p>}
        {page==="Dashboard"?<Analysis key={version} initial={filter} run={run} visit={navigate}/>:page==="Targets"?<Targets/>:page==="Assessments"?<Assessments onRun={id=>navigate("Dashboard",id,"","",true)}/>:
          page==="Settings" && inDemo()?<p>Exit demo to manage your workspace.</p>:page==="Settings"?<div className="mx-auto max-w-xl"><h2 className="text-3xl font-semibold">Workspace settings</h2><WorkspaceAccess onChange={()=>{select("");refresh(v=>v+1)}} onLogin={()=>navigate("Dashboard")}/></div>:
          <ReviewSection key={version} section={page} initialStatus={verdict} initialAssessment={filter} focus={focus}/>}
      </div>
    </div>
  </main>
}
