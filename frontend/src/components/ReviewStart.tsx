import {useEffect,useState,type FormEvent} from "react";
import {ArrowRight, FileUp, Globe2, ShieldCheck, X} from "lucide-react";
import type {Assessment} from "./assessmentInventory";
import type {Target} from "./targetInventory";
import {QuickReview} from "./QuickReview";
import type {ReviewData} from "./reviewData";

type Props={targets:Target[];assessments:Assessment[];data:ReviewData;selected:string;
  select:(id:string)=>void;finish:(id:string,hasData:boolean)=>void;preview:()=>void};

export function ReviewStart({preview,...props}:Props){
  const {targets,assessments,data,finish,selected}=props;
  const [url,type]=useState("");
  const [lookup,setLookup]=useState("");
  const [warning,warn]=useState("");
  const [editing,edit]=useState(false);
  useEffect(()=>{
    if(editing)document.querySelector(".intake")?.scrollIntoView({block:"start"});
  },[editing]);
  const matches=assessments.filter(a=>a.targetUrl===lookup);
  function total(id:string){
    return data.findings.filter(f=>f.assessmentId===id).length+data.observations.filter(o=>o.assessmentId===id).length;
  }
  function find(event:FormEvent){
    event.preventDefault();warn("");edit(false);
    try{
      const raw=url.trim();
      const value=new URL(raw.includes("://")?raw:"https://"+raw);
      if(!/^https?:$/.test(value.protocol)||value.username||value.password||value.search||value.hash)throw Error();
      type(value.href);setLookup(value.href);
      const found=assessments.filter(a=>a.targetUrl===value.href);
      if(found.length===1 && total(found[0].id))finish(found[0].id,true);
    }catch {setLookup("");warn("Use an HTTP or HTTPS website URL without credentials, query parameters or fragments.")}
  }
  const savedTarget=targets.find(t=>t.url===lookup);
  const chosen=lookup?matches.length===1?matches[0].id:"":selected;
  return <>
    <section className="hero">
      <div className="hero-mark" aria-hidden="true"><ShieldCheck strokeWidth={1.2}/></div>
      <div className="hero-copy">
        <div className="overline">Security assessments</div>
        <h2>Review a website</h2>
        <p>Enter a URL to open saved results, or import a report for a new review.</p>
        <form onSubmit={find}>
          <Globe2 size={20}/>
          <input aria-label="Website address" required placeholder="https://example.com" maxLength={2048} value={url}
            onChange={e=>{type(e.target.value);setLookup("");warn("");edit(false)}}/>
          <button className="primary">View results <ArrowRight/></button>
        </form>
        {warning && <p role="alert">{warning}</p>}
        <div className="hero-links">
          <button onClick={()=>edit(!editing)} aria-expanded={editing}><FileUp size={16}/>Import or create assessment</button>
          <button onClick={preview}>View sample results <ArrowRight size={15}/></button>
        </div>
      </div>
    </section>
    {lookup && !editing && <section className="tile">
      <h3>{matches.length>1?"Choose a saved assessment":"No assessment results for this URL"}</h3>
      <p className="muted mt-2">This lookup checks saved records only. A URL alone cannot establish whether a site is vulnerable.</p>
      {matches.map(a=><button key={a.id} className="timeline" onClick={()=>finish(a.id,!!total(a.id))}>{a.title} · {total(a.id)} records <ArrowRight size={16}/></button>)}
      <button className="primary mt-4" onClick={()=>edit(true)}>Import evidence</button>
    </section>}
    {editing && <div className="intake">
      <button className="close-intake" onClick={()=>edit(false)} aria-label="Close setup"><X size={18}/></button>
      <QuickReview {...props} selected={chosen} presetUrl={lookup} presetTarget={savedTarget?.id}/>
    </div>}
    {!editing && !lookup && !!assessments.length && <section className="tile saved-list">
      <div className="heading"><h3>Saved assessments</h3><small>Choose a review to continue</small></div>
      {assessments.slice(0,4).map(a=><button key={a.id} className="saved-row" onClick={()=>finish(a.id,!!total(a.id))}>
        <Globe2 size={19}/><span><b>{a.title}</b><small>{a.targetUrl}</small></span>
        <span className="badge">{a.status}</span><strong>{total(a.id)?"View results":"Add evidence"} <ArrowRight size={15}/></strong>
      </button>)}
    </section>}
  </>
}
