import { PublicCheck } from "./PublicCheck";
import {useState} from "react";
import {ArrowRight, ChevronDown, FileDown, Play, Sparkles, TriangleAlert, Layers3, Clock3, ShieldCheck} from "lucide-react";
import {loadAssessments} from "./assessmentInventory";
import {loadInventory} from "./targetInventory";
import {recentReview, riskScore, severities, type Finding} from "./reviewData";
import {executiveSummary, sampleRecords, sharedUser} from "./workspaceClient";

type Destination = "Targets"|"Assessments"|"Reconnaissance"|"Vulnerabilities"|"Reports"|"AI Analysis"|"Audit Logs";
type Props = {initial:string; run:boolean; visit:(page:Destination,id?:string,status?:string,focus?:string)=>void};
const palette=["#ff6886","#ff995e","#f7ce62","#66b5fb","#9b9db5"];
function rank(a:Finding,b:Finding) {
  return severities.indexOf(a.severity)-severities.indexOf(b.severity) || (riskScore(b)||0)-(riskScore(a)||0);
}
function remaining(x:Finding){return x.verdict!=="Rejected" && x.resolution!=="Verified fixed"}
function action(x:Finding) {
  if(!remaining(x))return x.verdict==="Rejected"?"Rejected":"Verified fixed";
  if(x.verdict!=="Confirmed")return "Review evidence";
  if(x.resolution==="Ready for retest")return "Record retest";
  if(!x.remediation.trim())return "Plan remediation";
  return x.assignedTo || "Assign owner";
}

export function Analysis({initial,run,visit}:Props){
  const inventory=loadInventory(), assessments=loadAssessments(), saved=recentReview();
  const [sample,setSample]=useState(false);
  const [selected,choose]=useState(initial || (assessments.records.length===1?assessments.records[0].id:""));
  const [started,start]=useState(run);
  const [tab,setTab]=useState("Open");
  const [severity,limit]=useState("");
  const [query,search]=useState("");
  const [draft,setDraft]=useState("");
  const [failure,fail]=useState("");
  const [busy,setBusy]=useState(false);
  const error=inventory.error||assessments.error||saved.error;
  if(error)return <p role="alert">{error}</p>;
  const demo=sampleRecords();
  const assessment=sample?demo.assessment:assessments.records.find(x=>x.id===selected);
  const data=sample?demo.review:saved.data;
  const findings=data.findings.filter(x=>!assessment || x.assessmentId===assessment.id).sort(rank);
  const observations=data.observations.filter(x=>!assessment || x.assessmentId===assessment.id);
  const active=findings.filter(remaining);
  const todo=active.filter(x=>x.verdict!=="Confirmed");
  const confirmed=findings.filter(x=>x.verdict==="Confirmed");
  const urgent=active.filter(x=>x.severity==="Critical"||x.severity==="High");
  const ready=!!assessment && !!(findings.length+observations.length);
  const results=started && ready;
  const eligible=inventory.targets.some(t=>t.scope==="In scope" && t.authorization.trim() && (!t.expiresOn || t.expiresOn>=new Date().toISOString().slice(0,10)));
  const assessmentPickerId = "workflow-assessment";
  const firstStep = !eligible && !assessments.records.length
    ? "target" : !assessments.records.length ? "assessment" : !assessment ? "select" : !ready ? "evidence" : "analysis";
  const nextStep = {
    target: "Register an in-scope target with an authorization reference to get started.",
    assessment: "Create an assessment for your approved target.",
    select: "Choose an assessment from the list.",
    evidence: "Add at least one finding or observation to this assessment.",
    analysis: "This assessment is ready to analyze.",
  }[firstStep];
  const steps = [
    { label: "Register a target", detail: "Add an authorization reference and mark the target In scope.", page: "Targets" },
    { label: "Create an assessment", detail: "Choose the approved target and save your assessment.", page: "Assessments" },
    { label: "Add findings", detail: "Record a finding manually or import a saved ZAP JSON report.", page: "Vulnerabilities" },
    { label: "Add observations", detail: "Record an observation manually or import saved Nmap XML.", page: "Reconnaissance" },
  ] as const;
  function reset(id:string,preview=false){
    choose(id);setSample(preview);start(preview);setDraft("");fail("");setTab("Open");search("");limit("");
  }
  const metrics=[
    [Layers3,"All findings",findings.length,"All","#95baff"],
    [TriangleAlert,"High & critical",urgent.length,"Urgent","#ff946b"],
    [Clock3,"Awaiting review",todo.length,"Review","#f8ce6c"],
    [ShieldCheck,"Verified fixed",confirmed.filter(x=>!remaining(x)).length,"Fixed","#48dfb6"]
  ] as const;
  const visible=findings.filter(x=>(tab==="Open"?remaining(x):tab==="Urgent"?urgent.includes(x):tab==="Review"?todo.includes(x):tab==="Fixed"?x.resolution==="Verified fixed"&&x.verdict==="Confirmed":true)
    && (!severity||x.severity===severity) && [x.title,x.category,x.affectedComponent,x.assignedTo,x.owasp].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const done=assessments.records.filter(x=>x.status==="Completed").length;
  const counts=severities.map(s=>active.filter(x=>x.severity===s).length);
  const ring = counts.map((count, index) => {
    const previous = counts.slice(0, index).reduce((sum, value) => sum + value, 0);
    const degreesPerFinding = 360 / Math.max(active.length, 1);
    return `${palette[index]} ${previous * degreesPerFinding}deg ${(previous + count) * degreesPerFinding}deg`;
  }).join(",");
  return <div className="analysis">
    <div className="heading">
      <div><div className="eyebrow">{sample?"Synthetic preview":results?"Assessment review":"Workspace overview"}</div>
      <h2>{results?"Analysis results":"Dashboard"}</h2></div>
      {results && !sample && <button className="primary" onClick={()=>visit("Reports",selected)}><FileDown/>Export report</button>}
      {sample && <button className="secondary" onClick={()=>reset(selected)}>Exit preview</button>}
    </div>
    {sample && <p role="status">Sample data only. These results are separate from your saved records.</p>}
    {sharedUser() && !sample && !results && <PublicCheck />}
    <section className="launch">
      <div className="flex-1 min-w-0">
        <h3>{results ? assessment.title : "Start here"}</h3>
        <p>{results
          ? `${assessment.targetUrl} · ${findings.length} findings · ${observations.length} observations`
          : "Set up an assessment, add evidence, then run analysis to prioritize your recorded findings."}</p>
        {!sample && !results && <p role="status" className="mt-2 font-medium">{nextStep}</p>}
      </div>
      {!sample && <div className="actions">
        {assessments.records.length > 0 && <select id={assessmentPickerId} disabled={busy}
          aria-label="Choose assessment for analysis" value={selected} onChange={event => reset(event.target.value)}>
          <option value="">Choose an assessment</option>
          {assessments.records.map(item => <option value={item.id} key={item.id}>{item.title} · {item.targetName}</option>)}
        </select>}
        {results ? <button className="secondary" disabled={busy} onClick={() => reset(selected)}>Back to overview</button>
          : <button className="primary" disabled={busy} onClick={() => {
              if (!ready) {
                if (firstStep === "select") document.getElementById(assessmentPickerId)?.focus();
                document.getElementById("analysis-guide")?.setAttribute("open", "");
                return;
              }
              start(true);
            }}><Play fill="currentColor"/>Run analysis</button>}
        {firstStep === "target" && <button className="secondary" onClick={() => visit("Targets")}>Register a target</button>}
        {firstStep === "assessment" && <button className="secondary" onClick={() => visit("Assessments")}>Create an assessment</button>}
        {firstStep === "evidence" && <button className="secondary" onClick={() => visit("Vulnerabilities", selected)}>Add findings</button>}
      </div>}
    </section>
    {!sample && !results && <details id="analysis-guide" className="tile" open={!ready}>
      <summary className="cursor-pointer font-semibold">How to run an assessment</summary>
      <p className="mt-2">Run analysis uses records saved in Tixora Shield. To use a scanner report, import the file you already have.</p>
      <ol className="mt-4 list-decimal space-y-3 pl-6 text-sm">
        {steps.map(({ label, detail, page }) => <li key={page}>
          <button className="link" onClick={() => visit(page, selected)}>{label} <ArrowRight/></button>
          <p>{detail}</p>
        </li>)}
        <li>Return to the Dashboard, choose the assessment, and click <strong>Run analysis</strong>.</li>
        <li><button className="link" onClick={() => visit("Reports", selected)}>Export a report <ArrowRight/></button>
          <p>Review and confirm findings before downloading the report.</p>
        </li>
      </ol>
      {!sharedUser() && <button className="link mt-4" onClick={() => reset(selected, true)}>Run sample analysis <ArrowRight/></button>}
    </details>}
    <div className="metrics">{metrics.map(([Icon,label,count,key,color])=><button key={key} className="tile" aria-pressed={tab===key} onClick={()=>{setTab(key);limit("");search("");document.getElementById("queue")?.scrollIntoView({block:"start"})}}>
      <Icon color={color}/><strong>{count}</strong><span>{label}</span></button>)}</div>
    <div className="panels">
      <section className="tile"><h3>Open findings by severity</h3>
        <div className="distribution"><div className="ring" style={{background:active.length?"conic-gradient("+ring+")":"#2b323d"}}><div><strong>{active.length}</strong>Open</div></div>
          <div className="flex-1">{severities.map((name,i)=><button className="legend" key={name} aria-pressed={severity===name} onClick={()=>{setTab("Open");limit(name===severity?"":name);search("")}}>
            <i style={{background:palette[i]}}/>{name}<b>{counts[i]}</b></button>)}</div>
        </div>
      </section>
      <section className="tile"><h3>{results?"Recommended next steps":"Assessment progress"}</h3>
        {results?<div className="recommend">
          {!findings.length?<p>Only observations are available. Review them before drawing conclusions.</p>:<>
          <p><b>{urgent.length}</b> high or critical items still open</p>
          <p><b>{todo.length}</b> awaiting an assessor decision</p>
          <p><b>{confirmed.filter(x=>remaining(x)&&!x.assignedTo).length}</b> confirmed open items without an owner</p></>}
          {active[0] && <p>First priority · {active[0].title} — {action(active[0])}</p>}
          {!sample && <button className="link" onClick={()=>visit("Vulnerabilities",selected)}>Review findings <ArrowRight/></button>}
        </div>:<>
          <div className="progressLabel"><strong>{done} / {assessments.records.length}</strong> completed</div>
          <progress value={done} max={assessments.records.length||1}/>
          <div className="flex flex-wrap gap-4 text-sm text-zinc-400">{["Planned","In progress"].map(s=><span key={s}>{s} · {assessments.records.filter(a=>a.status===s).length}</span>)}</div>
          <button className="link mt-5" onClick={()=>visit("Assessments")}>Manage assessments <ArrowRight/></button>
        </>}
      </section>
    </div>
    {results && !sample && <section className="tile">
      <div className="heading"><h3><Sparkles className="inline mr-2 text-emerald-300"/>AI summary</h3>
      {sharedUser() && confirmed.length>0 && <button className="secondary" disabled={busy} onClick={async()=>{
        setBusy(true);fail("");
        try {setDraft(await executiveSummary(severities.map(s=>confirmed.filter(x=>x.severity===s).length)))}
        catch(e){fail(e instanceof Error?e.message:"Generation failed.")}
        finally {setBusy(false)}
      }}>{busy?"Generating…":"Generate AI summary"}</button>}</div>
      <p className="muted mt-3">{!confirmed.length?"Confirm a finding to enable a summary.":!sharedUser()?"Sign in to generate an AI draft from shared records.":"Only confirmed severity counts are sent. Review the draft before using it."}</p>
      {failure && <p role="alert">{failure}</p>}{draft && <p className="mt-4 whitespace-pre-wrap">{draft}</p>}
    </section>}
    <section id="queue" className="tile">
      <div className="heading"><h3>Finding priorities · {visible.length}</h3>
      <input type="search" placeholder="Search findings or owner" aria-label="Search finding priorities" value={query} onChange={e=>search(e.target.value)}/></div>
      <div className="tabs">{["Open","All","Urgent","Review","Fixed"].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{setTab(t);limit("")}}>{t}</button>)}
        {severity && <button onClick={()=>limit("")}>{severity} ×</button>}</div>
      {!visible.length && <p className="muted">{findings.length?"No findings match these filters.":"No findings recorded. Add evidence or import an existing report."}</p>}
      {visible.map(item=><details key={item.id} className="result">
        <summary><span className="badge" data-risk={item.severity}>{item.severity}</span><span><b>{item.title}</b><small>{item.category || item.affectedComponent || item.verdict}</small></span>
          <span>{action(item)}</span><span>{riskScore(item)?riskScore(item)+"/9":"Unrated"}</span><ChevronDown/></summary>
        <div className="detail">
          {Object.entries({"Assessment":assessment?.title||assessments.records.find(x=>x.id===item.assessmentId)?.title,"Verdict":item.verdict,"Evidence":item.evidence,"Component":item.affectedComponent,"OWASP":item.owasp,"Likelihood":item.likelihood,"Impact":item.impact,"Review":item.review,"Remediation":item.remediation,"Assigned to":item.assignedTo,"Due":item.due,"Retest":item.retest}).map(([k,v])=>v?<div key={k}><small>{k}</small>{v}</div>:null)}
          {!sample && <div className="actions"><button className="link" onClick={()=>visit("Vulnerabilities",item.assessmentId,"",item.id)}>Review finding <ArrowRight/></button>
          {item.verdict!=="Rejected" && <button className="link" onClick={()=>visit("AI Analysis",item.assessmentId,"",item.id)}>AI & remediation <ArrowRight/></button>}</div>}
        </div>
      </details>)}
      <p className="muted mt-4">Sorted by severity, then likelihood × impact. Each rating ranges from 1 to 3.</p>
    </section>
    {results && !!observations.length && <section className="tile"><h3>Recorded observations</h3>
      {observations.map(o=><div className="timeline" key={o.id}><b>{o.asset}</b><span>{[o.service,o.port,o.protocol,o.notes].filter(Boolean).join(" · ")}</span></div>)}
    </section>}
    {!results && <section className="tile"><div className="heading"><h3>Workspace activity</h3><button className="link" onClick={()=>visit("Audit Logs")}>View all <ArrowRight/></button></div>
      {data.activity.slice(0,5).map((x,i)=><div className="timeline" key={i}><span>{x.action}</span><small>{new Date(x.date).toLocaleString()}</small></div>)}
      {!data.activity.length && <p className="muted mt-3">Your recent review activity will appear here.</p>}
    </section>}
  </div>
}
