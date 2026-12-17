import {downloadReport} from "./reportExport";
import {reviewInputs,scoreFor} from "./score";
import {ScoreCard} from "./ScoreCard";
import {ReviewStart} from "./ReviewStart";
import {FindingDetails} from "./FindingDetails";
import {useState} from "react";
import {ArrowRight, ChevronDown, FileDown, Sparkles, TriangleAlert, Layers3, Clock3, ShieldCheck} from "lucide-react";
import {loadAssessments} from "./assessmentInventory";
import {loadInventory} from "./targetInventory";
import {saveReview,recentReview, riskScore, severities, type Finding} from "./reviewData";
import {inDemo,auditReport,generateReview, sampleRecords, sharedUser} from "./workspaceClient";

type Destination = "Evidence setup"|"Targets"|"Assessments"|"Reconnaissance"|"Vulnerabilities"|"Reports"|"AI Analysis"|"Audit Logs";
type Props = {remember:(id:string)=>void;initial:string; run:boolean; visit:(page:Destination,id?:string,status?:string,focus?:string,analyze?:boolean,summary?:string)=>void};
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

export function Analysis({initial,run,visit,remember}:Props){
  const inventory=loadInventory(), assessments=loadAssessments(), saved=recentReview();
  const [sample,setSample]=useState(false);
  const [selected,choose]=useState(initial || (assessments.records.length===1?assessments.records[0].id:""));
  const [started,start]=useState(run);
  const [tab,setTab]=useState("Open");
  const [severity,limit]=useState("");
  const [query,search]=useState("");
  const [,refreshReview]=useState(0);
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
  function reset(id:string,preview=false){
    choose(id);setSample(preview);start(preview);fail("");setTab(preview?"All":"Open");search("");limit("");
  }
  async function prepareAI(id:string,records:Finding[]){
    setBusy(true);fail("");
    try {await generateReview(id,JSON.stringify(reviewInputs(id,records)));refreshReview(n=>n+1)}
    catch(e){fail(e instanceof Error?e.message:"Generation failed.")}
    finally {setBusy(false)}
  }
  async function verify(item:Finding,verdict:"Confirmed"|"Rejected"|"Needs further investigation"){
    if(busy || sample || !assessment)return;
    setBusy(true);fail("");
    try{
      const note=verdict==="Confirmed"?"I checked the supporting evidence and verified this finding and severity.":
        verdict==="Rejected"?"I reviewed the evidence and reject this alert as unsupported.":"Further evidence required.";
      if(verdict==="Confirmed" && (!item.evidence.trim() || item.evidence.includes("Review the original report for evidence.")))throw Error("Supporting evidence required. Open Review finding to record it.");
      await saveReview(current=>{
        const prior=current.findings.find(x=>x.id===item.id);
        if(JSON.stringify(prior)!==JSON.stringify(item))throw Error("Finding changed. Reopen the report.");
        const review=[item.review,note].filter(Boolean).join("\n");
        if(review.length>2000)throw Error("Open Review finding to edit the existing long note.");
        return {findings:current.findings.map(x=>x.id===item.id?{...x,verdict,review}:x)};
      },"Assessor decision: "+verdict);
      refreshReview(n=>n+1);
      const updated=recentReview().data.findings;
      if(sharedUser() && !scoreFor(assessment.id,updated).pending)await prepareAI(assessment.id,updated);
    }catch(e){fail(e instanceof Error?e.message:"Could not save decision.")}
    finally{setBusy(false)}
  }
  async function pdf(){
    if(!assessment || busy || sample)return;
    setBusy(true);fail("");
    try{
      if(sharedUser())await auditReport(assessment.id);
      else await saveReview(()=>({}),"Requested an assessment report");
      downloadReport(assessment,findings,"pdf",scoreFor(assessment.id,findings).summary);
    }catch(e){fail(e instanceof Error?e.message:"Could not prepare PDF.")}
    finally{setBusy(false)}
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
  const inputs=assessment?JSON.stringify(reviewInputs(assessment.id,findings)):"";
  const review=assessment?.aiReview;
  return <div className={results?"analysis results":"analysis"}>
    {results && <div className="heading">
      <div><div className="eyebrow">{sample?"Synthetic preview":"Assessment review"}</div>
      <h2>Analysis results</h2></div>
      {!sample && <button className="primary" disabled={busy} onClick={()=>visit("Reports",selected)}><FileDown/>Export report</button>}
      {sample && <button className="secondary" onClick={()=>reset(selected)}>Exit preview</button>}
    </div>}
    {sample && <p role="status">Sample data only. These results are separate from your saved records.</p>}
    {results ? <section className="launch">
      <div><h3>{assessment.title}</h3>
        {assessment.inboxDate && <p>Report inbox &middot; Imported {new Date(assessment.inboxDate).toLocaleString()}</p>}
        <p>{assessment.targetUrl} · {findings.length} findings · {observations.length} observations</p>
      </div>
      {!sample && <button className="secondary" disabled={busy} onClick={()=>reset(selected)}>Back to overview</button>}
    </section> : <>
      <ReviewStart preview={()=>reset(selected,true)} setup={()=>visit("Evidence setup")} assessments={assessments.records} data={saved.data}
        finish={(id,hasData,automatic)=>{
          if(!hasData){visit("Vulnerabilities",id);return}
          remember(id);reset(id);setTab("All");start(true);window.scrollTo(0,0);
          const current=loadAssessments().records.find(a=>a.id===id);
          const latest=recentReview().data.findings;
          if(automatic && sharedUser() && current && latest.some(x=>x.assessmentId===id)
            && current.aiReview?.inputs!==JSON.stringify(reviewInputs(id,latest)))void prepareAI(id,latest);
        }}/>
    </>}
    {results && assessment && !sample && <section className="tile space-y-3">
      <h3>{todo.length?"Preliminary report":"Assessment report"}</h3>
      <p aria-live="polite">{scoreFor(assessment.id,findings).summary}</p>
      {!!findings.length && <div>
        <div className="flex justify-between text-sm"><b>Verification progress</b><span>{findings.length-todo.length} / {findings.length}</span></div>
        <progress className="w-full" aria-label="Verification progress" max={findings.length} value={findings.length-todo.length}/>
      </div>}
      <div className="flex flex-wrap gap-3">
        {!!todo.length && <button disabled={busy} className="primary" onClick={()=>{setTab("Review");limit("");search("");document.getElementById("queue")?.scrollIntoView()}}>Verify findings ({todo.length})</button>}
        <button className="secondary" disabled={busy} onClick={pdf}>Download PDF</button>
      </div>
      <p className="muted">The PDF lists confirmed issues only. Use Export report to approve and include AI text.</p>
    </section>}
    {assessment && (results || inDemo()) && <ScoreCard current={assessment} records={data.findings} all={sample?[]:assessments.records}/>}
    {results && assessment && !sample && <section className="tile ai-block space-y-3">
      <div className="heading"><h3><Sparkles className="inline mr-2"/>AI security review</h3>
      {sharedUser() && findings.length>0 && <button className="primary" disabled={busy} onClick={()=>void prepareAI(assessment.id,findings)}>{busy?"Generating review...":review?"Regenerate AI review":"Generate AI review"}</button>}</div>
      <p className="muted">{!sharedUser()?"Sign in to use AI for a shared assessment.":!findings.length?"Add findings to enable a review.":"Only the score, counts and confirmed open CWE groups go to the configured model. Generation replaces the saved draft."}</p>
      {failure && <p role="alert">{failure}</p>}
      {review && <>
        <p className="text-sm font-semibold">{review.provider} &middot; {new Date(review.created).toLocaleString()} &middot; Saved draft</p>
        {review.inputs!==inputs && <p role="alert">Review data changed. Regenerate before exporting.</p>}
        <p className="whitespace-pre-wrap">{review.draft}</p>
        <button className="link" disabled={busy} onClick={()=>visit("Reports",assessment.id)}>Review for export <ArrowRight/></button>
      </>}
    </section>}
    {results && <div className="decision-bar">
      <span><b>{confirmed.length}</b> confirmed</span><span><b>{todo.length}</b> awaiting review</span><span><b>{findings.filter(x=>x.verdict==="Rejected").length}</b> rejected</span>
      <span>{!findings.length?"No findings recorded. Security status is unknown.":"Severity describes potential impact. Check the assessor’s decision for each alert."}</span>
    </div>}
    {!results && !inDemo() ? <section className="tile">
      <h3>How it works</h3>
      <div className="mt-4 grid gap-5 md:grid-cols-3">
        <div><b>1. Start assessment</b><p className="muted mt-2">Shield checks for approved reports and organizes the available evidence.</p></div>
        <div><b>2. Verify findings</b><p className="muted mt-2">Confirm, reject or defer each alert. Only confirmed open issues deduct points.</p></div>
        <div><b>3. Download your report</b><p className="muted mt-2">Review the score and recommendations. Approve any AI text before sharing.</p></div>
      </div>
    </section> : <>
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
    <section id="queue" className="tile">
      <div className="heading"><h3>Finding priorities · {visible.length}</h3>
      <input type="search" placeholder="Search findings or owner" aria-label="Search finding priorities" value={query} onChange={e=>search(e.target.value)}/></div>
      <div className="tabs">{["Open","All","Urgent","Review","Fixed"].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{setTab(t);limit("")}}>{t}</button>)}
        {severity && <button onClick={()=>limit("")}>{severity} ×</button>}</div>
      {results && tab==="Review" && !todo.length && !sample && <div className="space-y-3"><p>All decisions saved. Your report is ready.</p><button disabled={busy} className="primary" onClick={pdf}>Download verified report</button></div>}
      {!visible.length && !(results && tab==="Review" && !todo.length && !sample) && <p className="muted">{findings.length?"No findings match these filters.":"No findings recorded. Add evidence or import an existing report."}</p>}
      {visible.map((item,index)=><details key={item.id} open={results && (sample ? item.id==="sample-sql" : index===0) || undefined} className="result">
        <summary><span className="badge" data-risk={item.severity}>{item.severity}</span><span><b>{item.title}</b><small>{[item.category,item.verdict].filter(Boolean).join(" · ")}</small></span>
          <span>{action(item)}</span><span>{riskScore(item)?riskScore(item)+"/9":"Unrated"}</span><ChevronDown/></summary>
        <div className="detail">
          <FindingDetails item={item} assessment={assessment?.title||assessments.records.find(x=>x.id===item.assessmentId)?.title}/>
          {results && !sample && todo.includes(item) && <div className="space-y-2">
            <p>Verify the evidence and severity before confirming. Decisions save immediately.</p>
            <div className="flex flex-wrap gap-2">
              <button className="primary" disabled={busy || !item.evidence.trim() || item.evidence.includes("Review the original report for evidence.")} onClick={()=>verify(item,"Confirmed")}>Confirm verified finding</button>
              <button className="secondary" disabled={busy} onClick={()=>verify(item,"Rejected")}>Reject as unsupported</button>
              {item.verdict==="Pending review" && <button className="secondary" disabled={busy} onClick={()=>verify(item,"Needs further investigation")}>Needs more evidence</button>}
            </div>
          </div>}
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
    </>}
  </div>
}
