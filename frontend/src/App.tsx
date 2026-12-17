import { useEffect, useState } from "react";
import { ShieldCheck, LayoutDashboard, ClipboardList, ClipboardCheck, TriangleAlert, Files, PanelLeft, ArrowRight, Settings2, Menu, X, ChevronRight } from "lucide-react";
import { apiUrl, sharedUser, inDemo, toggleDemo } from "./components/workspaceClient";
import { WorkspaceAccess } from "./components/WorkspaceAccess";
import { Targets } from "./components/Targets";
import { Assessments } from "./components/Assessments";
import { ReviewSection } from "./components/ReviewSection";
import { Analysis } from "./components/Analysis";
import { currentWorkspace } from "./components/workspaceClient";

const icons={Dashboard:LayoutDashboard,Assessments:ClipboardList,Findings:TriangleAlert,Verification:ClipboardCheck,Reports:Files,Settings:Settings2};
type Main=keyof typeof icons;
type Section=Main|"Targets"|"Reconnaissance"|"Vulnerabilities"|"AI Analysis"|"Audit Logs";
const groups:Partial<Record<Main,Section[]>>={
  Assessments:["Assessments","Targets","Reconnaissance"],
  Findings:["Vulnerabilities","AI Analysis"],
  Settings:["Settings","Audit Logs"]
};
const offline = location.protocol === "file:";

export default function App() {
  const [version, refresh] = useState(0);
  const [page, go] = useState<Section>("Dashboard");
  const [mobile, menu]=useState(false);
  const [compact, collapse] = useState(false);
  const [service, setService] = useState(offline ? "Offline copy" : "Connecting");
  const [filter, select] = useState("");
  const [summary, setSummary]=useState("");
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
  function navigate(section:Section, id="", status="", item="", analyze=false, draft="") {
    menu(false);
    setSummary(draft);
    setFocus(item);
    select(id);
    setRun(analyze);
    refresh(v=>v+1);
    setVerdict(status);
    go(section);
    window.scrollTo(0,0);
  }
  const active:Main=page==="Targets" || page==="Reconnaissance"?"Assessments":page==="Vulnerabilities" || page==="AI Analysis"?"Findings":page==="Audit Logs"?"Settings":page;
  return <main className={"shield min-h-screen md:flex"+(mobile?" menu-open":"")}>
    {mobile && <button aria-label="Dismiss menu" className="scrim md:hidden" onClick={()=>menu(false)}/>}
    <aside className={"rail p-4 md:sticky md:top-0 md:h-screen md:shrink-0 md:overflow-y-auto "+(compact?"md:w-20":"md:w-64")}>
      <div className="mb-6 flex items-center gap-2 px-2 pt-2 text-emerald-300"><ShieldCheck className="brand" size={35}/><h1 className={"text-xl font-bold tracking-tight "+(compact?"md:hidden":"")}>Tixora Shield</h1><button className="md:hidden ml-auto" aria-label="Close menu" onClick={()=>menu(false)}><X/></button></div>
      {page!=="Dashboard" && <button className="primary mb-4 w-full" aria-label="Assessment workflow" onClick={()=>navigate("Dashboard",filter)}><ArrowRight size={16}/><span className={compact?"md:hidden":""}>Assessment workflow</span></button>}
      <nav className="grid grid-cols-1 gap-1" aria-label="Main navigation">
        {(Object.keys(icons) as Main[]).map(name=>{
          const Icon=icons[name];
          return <div key={name}>
            {["Dashboard","Findings","Settings"].includes(name) && <small className={compact?"rail-label md:hidden":"rail-label"}>{name==="Dashboard"?"Workspace":name==="Findings"?"Review":"Management"}</small>}
            <button aria-label={name} title={name} aria-current={name===active?"page":undefined} onClick={()=>navigate(name==="Findings"?"Vulnerabilities":name)}
            className={"flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm "+(name===active?"bg-emerald-400/10 text-emerald-300":"text-zinc-400 hover:bg-zinc-800 hover:text-white")}>
            <Icon size={18}/><span className={compact?"md:hidden":""}>{name}</span></button></div>
        })}
      </nav>
    </aside>
    <div className="min-w-0 flex-1">
      <header className="topbar flex items-center gap-3 px-5 py-4 text-sm">
        <button className="md:hidden" aria-label="Open menu" onClick={()=>menu(true)}><Menu size={21}/></button>
        <button title="Toggle navigation" className="hidden md:block" onClick={()=>collapse(!compact)}><PanelLeft size={19}/></button>
        <button className="crumb" onClick={()=>navigate("Dashboard")}>Workspace</button><ChevronRight className="crumb" size={14}/><b className="crumb">{page}</b>
        <span className="service flex items-center gap-2 whitespace-nowrap text-xs text-zinc-400"><i className={"size-2 rounded-full "+(service==="API online"?"bg-emerald-400":"bg-amber-400")}/>{service}</span>
        {sharedUser() && <span className="badge hidden sm:inline">{currentWorkspace()?.role}</span>}
        {!sharedUser() && <button className="rounded border border-zinc-700 px-3 py-1.5 text-xs" onClick={()=>{toggleDemo();select("");refresh(v=>v+1);navigate("Dashboard")}}>{inDemo()?"Exit demo":"Try demo"}</button>}
        <button className="profile truncate text-emerald-300" onClick={()=>navigate("Settings")}>{sharedUser() || (offline?"Browser workspace":"Sign in")}</button>
      </header>
      <div className="content mx-auto max-w-7xl p-4 lg:p-8">
        {groups[active] && <div className="mb-5 flex flex-wrap gap-2">{groups[active]?.map(tab=><button key={tab} className={tab===page?"primary":"secondary"} onClick={()=>navigate(tab,filter)}>{tab===active?"Overview":tab}</button>)}</div>}
        {inDemo() && <p className="mb-4 rounded-lg bg-amber-300/10 p-3 text-sm text-amber-200">Demo workspace · Synthetic records. Exiting or reloading discards demo edits.</p>}
        {page==="Dashboard"?<Analysis key={version} initial={filter} run={run} visit={navigate}/>:page==="Targets"?<Targets/>:page==="Assessments"?<Assessments onRun={id=>navigate("Dashboard",id,"","",true)}/>:
          page==="Settings" && inDemo()?<p>Exit demo to manage your workspace.</p>:page==="Settings"?<div className="mx-auto max-w-xl"><h2 className="text-3xl font-semibold">Workspace settings</h2><WorkspaceAccess onChange={()=>{select("");refresh(v=>v+1)}} onLogin={()=>navigate("Dashboard")}/></div>:
          <ReviewSection initialSummary={summary} key={version} verification={page==="Verification"} section={page==="Verification" || page==="Findings"?"Vulnerabilities":page} initialStatus={verdict} initialAssessment={filter} focus={focus}/>}
      </div>
    </div>
  </main>
}
