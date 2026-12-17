import {pickupReports,sharedUser,inDemo,currentWorkspace} from "./workspaceClient";
import {useState,type FormEvent} from "react";
import {ArrowRight, Globe2, ShieldCheck} from "lucide-react";
import type {Assessment} from "./assessmentInventory";


import type {ReviewData} from "./reviewData";

type Props={assessments:Assessment[];data:ReviewData;setup:()=>void;
  finish:(id:string,hasData:boolean,automatic?:boolean)=>void;preview:()=>void};

export function ReviewStart({preview,...props}:Props){
  const {assessments,data,finish,setup}=props;
  const [url,type]=useState(inDemo()?assessments[0]?.targetUrl||"":import.meta.env.VITE_BOOKING_URL || "https://tixora-self.vercel.app/");
  const [lookup,setLookup]=useState("");
  const [warning,warn]=useState("");
  function total(id:string){
    return data.findings.filter(f=>f.assessmentId===id).length+data.observations.filter(o=>o.assessmentId===id).length;
  }
  const [checking,check]=useState(false);
  async function find(event:FormEvent){
    event.preventDefault();if(checking)return;warn("");setLookup("");check(true);
    try{
      const raw=url.trim();
      const value=new URL(raw.includes("://")?raw:"https://"+raw);
      if(!/^https?:$/.test(value.protocol)||value.username||value.password||value.search||value.hash)throw Error();
      type(value.href);
      if(sharedUser()){
        try{
          const imported=await pickupReports(value.href);
          if(imported){finish(imported,true,true);return}
        }catch(e){warn(e instanceof Error?e.message:"Could not read report inbox.");return}
      }
      setLookup(value.href);
      const latest=assessments.filter(a=>a.targetUrl===value.href && total(a.id)>0)
        .sort((a,b)=>(b.inboxDate||b.completedOn||b.startedOn||"").localeCompare(a.inboxDate||a.completedOn||a.startedOn||""))[0];
      if(latest)finish(latest.id,true,true);
    }catch {setLookup("");warn("Use an HTTP or HTTPS website URL without credentials, query parameters or fragments.")}finally{check(false)}
  }
  return <>
    <section className="hero">
      <div className="hero-mark" aria-hidden="true"><ShieldCheck strokeWidth={1.2}/></div>
      <div className="hero-copy">
        <div className="overline">Security assessment</div>
        <h2>{inDemo()?"Demo workspace":"Tixora Booking"}</h2>
        <p>{sharedUser()?"Review approved reports and saved findings.":"Review saved findings. Sign in for shared reports."} No live scan runs.</p>
        <form onSubmit={find}>
          <Globe2 size={20}/>
          <input disabled={checking} aria-label="Website address" required placeholder="https://example.com" maxLength={2048} value={url}
            onChange={e=>{type(e.target.value);setLookup("");warn("")}}/>
          <button disabled={checking} className="primary">{checking?"Checking reports...":"Start Assessment"} <ArrowRight/></button>
        </form>
        {sharedUser() && <small>AI review uses counts, scores and confirmed CWE groups only.</small>}
        {checking && <progress aria-label="Checking for saved reports" className="w-full"/>}
        {warning && <p role="alert">{warning}</p>}
        <div className="hero-links">
          <button disabled={checking} onClick={preview}>View sample results <ArrowRight size={15}/></button>
        </div>
      </div>
    </section>
    {lookup && <section className="tile space-y-3" role="status">
      <h3>No assessment results for this URL</h3>
      <p className="muted">No evidence is available for {lookup}. Security status is unknown.</p>
      {currentWorkspace()?.role==="ASSESSOR"?<p>Ask your administrator to add the approved reports.</p>:
        <button className="secondary" onClick={setup}>Open evidence setup</button>}
    </section>}
  </>
}
