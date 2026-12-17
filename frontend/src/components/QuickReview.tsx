import {plannedAreas} from "./score";
import {useRef, useState, type FormEvent} from "react";
import {FileUp, Play} from "lucide-react";
import type {Assessment} from "./assessmentInventory";
import type {Target} from "./targetInventory";
import type {ReviewData} from "./reviewData";
import {importNmap, importZap} from "./defensiveImports";
import {saveIntake, sharedUser, workspaceIdentity} from "./workspaceClient";

type Props = {
  presetUrl?:string; presetTarget?:string; targets:Target[]; assessments:Assessment[]; data:ReviewData; selected:string;
  select:(id:string)=>void; finish:(id:string,hasData:boolean)=>void;
};
function normalize(raw:string) {
  const value=raw.trim();
  const url=new URL(value.includes("://")?value:"https://"+value);
  if(!["http:","https:"].includes(url.protocol)||url.username||url.password||url.search||url.hash||url.href.length>2048)
    throw Error("Enter a site URL without credentials, query parameters or fragments.");
  return url;
}

export function QuickReview({targets,assessments,data,selected,select,finish,presetUrl,presetTarget}:Props) {
  const [choice,setChoice]=useState(selected?"a:"+selected:presetTarget?"t:"+presetTarget:presetUrl?"new":assessments.length?"":targets.length===1?"t:"+targets[0].id:"new");
  const urlInput=useRef<HTMLInputElement>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [files,setFiles]=useState<File[]>([]);
  const current=assessments.find(x=>"a:"+x.id===choice);
  const target=targets.find(t=>current?t.id===current.targetId:"t:"+t.id===choice);
  const ready=!!current && [...data.findings,...data.observations].some(x=>x.assessmentId===current.id);
  const approval=choice==="new" || (!current && target?.scope==="Review required");
  const canRead=ready && !files.length;

  async function pick(list:File[]){
    setFiles(list);setError("");
    const field=urlInput.current;
    const json=list.find(file=>/\.json$/i.test(file.name));
    if(!field || field.value || !json || json.size>2000000)return;
    try {
      const sites=JSON.parse(await json.text()).site;
      const name=sites?.length===1 && sites[0]?.["@name"];
      if(typeof name==="string" && !field.value && field===urlInput.current && /^https?:\/\//i.test(name)){
        field.value=normalize(name).origin;
      }
    }catch { /* The import step reports invalid files. */ }
  }

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(busy)return;
    const form=new FormData(event.currentTarget);
    const identity=workspaceIdentity();
    setBusy(true);setError("");
    try {
      if(!choice)throw Error("Choose an assessment or a target.");
      if(canRead && current){finish(current.id,true);return}
      const today=new Date().toISOString().slice(0,10);
      let site=target;
      if(choice==="new"){
        const url=normalize(String(form.get("url")));
        if(targets.some(t=>t.url===url.href))throw Error("This URL is already saved. Select its name in the list above.");
        site={id:crypto.randomUUID(),url:url.href,name:url.hostname.slice(0,250),owner:"",environment:"",
          authorization:"",scope:"Review required"};
      }
      if(!site || site.scope==="Out of scope" || (site.expiresOn && site.expiresOn<today))
        throw Error("Review the target’s scope and expiry under Targets before adding records.");
      if(approval && form.has("approved")) {
        site={...site,scope:"In scope",authorization:String(form.get("reference")||"").trim(),inScope:site.inScope?.trim()||site.url};
      }
      if(site.scope!=="In scope" || !site.authorization.trim())throw Error("A written approval reference is required.");
      if(current && files.length && current.status==="Completed")throw Error("Select the target under New assessment to keep a completed review unchanged.");
      const assessment:Assessment=current || {
        id:crypto.randomUUID(),title:site.name.slice(0,112)+" · Review "+today+" #"+(assessments.length+1),
        targetId:site.id,targetName:site.name,targetUrl:site.url,scopeSnapshot:site,authorization:site.authorization,
        status:"In progress",categories:plannedAreas,notes:"",assessor:sharedUser()?.slice(0,150),startedOn:today
      };
      if(files.length>2)throw Error("Choose one XML report and one JSON report at most.");
      const observations:ReviewData["observations"]=[], findings:ReviewData["findings"]=[];
      for(const file of files){
        if(!file.size || file.size>2000000)throw Error("Use nonempty reports up to 2 MB each.");
        const contents=await file.text();
        if(/\.xml$/i.test(file.name) && !observations.length) observations.push(...importNmap(contents,assessment.id));
        else if(/\.json$/i.test(file.name) && !findings.length){
          const report=JSON.parse(contents);
          if(Array.isArray(report?.site) && report.site.some((s:Record<string,unknown>)=>s?.["@name"] && new URL(String(s["@name"])).origin!==new URL(assessment.targetUrl).origin))
            throw Error("The ZAP report includes a different site. Check the selected assessment.");
          findings.push(...importZap(contents,assessment.id));
        } else throw Error("Choose at most one Nmap XML and one ZAP JSON report.");
      }
      if(!files.length && current){finish(current.id,false);return}
      if(identity!==workspaceIdentity())throw Error("The workspace changed. Reopen this assessment.");
      const alreadyImported=findings.some(item=>data.findings.some(old=>
        old.assessmentId===item.assessmentId && old.title===item.title && old.category===item.category && old.evidence===item.evidence))
        || observations.some(item=>data.observations.some(old=>old.assessmentId===item.assessmentId &&
          old.asset===item.asset && old.port===item.port && old.protocol===item.protocol && old.service===item.service));
      if(alreadyImported)throw Error("Matching records already exist. Remove the repeated file or choose a new assessment. Nothing was imported.");
      const before={...data,targets,assessments};
      const nextTargets=target?targets.map(t=>t.id===site.id?site:t):[site,...targets];
      await saveIntake(before,{
        targets:nextTargets,assessments:current?assessments:[assessment,...assessments],
        findings:[...findings,...data.findings],observations:[...observations,...data.observations],
        activity:[{date:new Date().toISOString(),action:files.length?
          "Imported "+findings.length+" findings and "+observations.length+" observations":"Created assessment",recordId:assessment.id},...data.activity]
      });
      finish(assessment.id,!!files.length);
    }catch(e){setError(e instanceof SyntaxError?"Invalid report. Choose a saved ZAP JSON export.":e instanceof Error?e.message:"Unable to save this assessment.")}
    finally{setBusy(false)}
  }
  return <form className="tile quick" onSubmit={submit}>
    <fieldset disabled={busy} className="min-w-0 space-y-4">
      <div className="heading"><h3>{current?"Review saved records":"Start a review"}</h3>
        <small>{sharedUser()?"Shared workspace":"Browser workspace"}</small></div>
      {!!(targets.length||assessments.length) && <label>Assessment or target
        <select aria-label="Choose assessment for analysis" required value={choice} onChange={e=>{
          const value=e.target.value;setChoice(value);setError("");setFiles([]);select(value.startsWith("a:")?value.slice(2):"");
        }}>
          <option value="" disabled>Choose a saved assessment or start a new one</option>
          {!!assessments.length && <optgroup label="Saved assessments">{assessments.map(a=><option key={a.id} value={"a:"+a.id}>{a.title} · {a.targetName}</option>)}</optgroup>}
          <optgroup label="New assessment">{targets.map(t=><option key={t.id} value={"t:"+t.id} disabled={t.scope==="Out of scope"}>{t.name} · {t.scope}</option>)}
          <option value="new">Add a new website</option></optgroup>
        </select>
      </label>}
      <div key={choice} className="space-y-3">
        {choice==="new"?<label>Website URL<input required defaultValue={presetUrl} ref={urlInput} name="url" placeholder="https://example.com" maxLength={2048}/></label>:target && <p className="muted break-all">{current?.targetUrl||target.url}</p>}
        {approval && <>
          <label>Written approval reference<input required name="reference" placeholder="Approval document or ticket ID" maxLength={250}/></label>
          <label className="flex items-center gap-2"><input name="approved" type="checkbox" required/>I have approval for this scope{target?.inScope?" · "+target.inScope:" (the entered URL only)"}.</label>
        </>}
        {choice && current?.status!=="Completed" && <label className="upload"><FileUp size={20}/> {files.length?files.map(f=>f.name).join(" + "):"Attach saved reports · optional"}
          <small>Nmap XML and/or ZAP JSON · 2 MB each · Only authorized, redacted test data for this target</small>
          <input type="file" name="reports" multiple accept=".xml,.json" onChange={e=>void pick(Array.from(e.target.files||[]))}/>
        </label>}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button className="primary" disabled={!choice || busy}><Play fill="currentColor"/>{busy?"Saving…":files.length?"Import & analyze":canRead?"Run analysis":current?"Add findings":"Create assessment"}</button>
        <span className="muted">{files.length?"Imported findings stay pending until reviewed.":canRead?"Uses saved records only.":"You can add evidence manually or import it later."}</span>
      </div>
    </fieldset>
  </form>
}
