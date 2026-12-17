import {useRef,useState,type FormEvent} from "react";
import {FileCode2} from "lucide-react";
import {loadAssessments,type Assessment} from "./assessmentInventory";
import {loadInventory} from "./targetInventory";
import {saveReview,severities,type Finding} from "./reviewData";
import {workspaceIdentity} from "./workspaceClient";

const controls=[
  ["Database queries","CWE-89","Check that booking data is bound as parameters and database permissions are limited to required operations."],
  ["Account authentication","CWE-287","Check that the server verifies identity before issuing a session and uses a maintained password hashing library."],
  ["Booking access control","CWE-862","Check that the server verifies booking ownership or an authorized staff role before returning or changing a reservation."],
  ["Session cookies","CWE-614","Review the production cookie policy for Secure, HttpOnly, appropriate SameSite and expiry settings."],
  ["Sensitive data handling","CWE-200","Review which customer fields appear in responses, logs and error messages. Keep credentials and private details out."],
  ["File access configuration","CWE-552","Check that only intended public assets are served and that private documents require authorization."]
] as const;

export function CodeReview({assessments,initial,onSaved}:{assessments:Assessment[];initial:string;onSaved:()=>void}){
  const [id,select]=useState(initial);
  const [choice,choose]=useState(0);
  const [title,category,tip]=controls[choice];
  const [source,show]=useState("");
  const [reference,refer]=useState("");
  const [busy,wait]=useState(false);
  const [message,notify]=useState("");
  const [error,fail]=useState("");
  const file=useRef<HTMLInputElement>(null);
  async function preview(){
    const input=file.current;
    const selected=input?.files?.[0];
    show("");refer("");fail("");notify("");
    if(!selected)return;
    wait(true);
    try{
      if(!/\.(tsx?|jsx?|java|php|py|cs|go|rb|sql|conf|ya?ml|json|toml|xml|txt)$/i.test(selected.name) || /^\.env/i.test(selected.name) || !selected.size || selected.size>500000)
        throw Error("Choose a redacted source or configuration file up to 500 KB. Do not use secret files.");
      const content=await selected.text();
      if(content.includes("\0"))throw Error("Use a plain text file.");
      show(content.split(/\r?\n/).map((line,i)=>(i+1)+"  "+line).join("\n"));
      refer(selected.name.slice(0,200));
    }catch(e){if(input)input.value="";fail(e instanceof Error?e.message:"Could not open this file.")}
    finally{wait(false)}
  }
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    const form=event.currentTarget;
    const fields=new FormData(form,(event.nativeEvent as SubmitEvent).submitter);
    const flag=fields.get("decision")==="flag";
    const identity=workspaceIdentity();
    wait(true);fail("");notify("");
    try{
      const assessment=loadAssessments().records.find(a=>a.id===id);
      const target=loadInventory().targets.find(t=>t.id===assessment?.targetId);
      const today=new Date().toISOString().slice(0,10);
      if(!assessment || assessment.status==="Completed" || !target || target.url!==assessment.targetUrl ||
        target.scope!=="In scope" || !target.authorization.trim() ||
        [target.expiresOn,assessment.scopeSnapshot?.expiresOn].some(date=>date && date<today))
        throw Error("Select an open assessment with current approval for this URL.");
      const note=String(fields.get("note")||"").trim();
      const asset=reference.trim();
      if(!asset || !note)throw Error("Add a file reference and a redacted review note.");
      const severity=severities.find(s=>s===fields.get("priority"));
      if(!severity)throw Error("Select a severity.");
      const recordId=crypto.randomUUID();
      await saveReview(data=>{
        if(flag){
          const item:Finding={id:recordId,assessmentId:id,title:title+" review",category,severity,
            verdict:"Pending review",affectedComponent:asset,evidence:"Source review of "+asset+" - "+note,
            review:"",remediation:""};
          return {findings:[item,...data.findings]};
        }
        return {observations:[{id:recordId,assessmentId:id,asset,service:title,source:"Code review",notes:note},...data.observations]};
      },flag?"Flagged code review for verification":"Recorded code review observation");
      if(identity!==workspaceIdentity())return;
      if(file.current)file.current.value="";
      const noteField=form.elements.namedItem("note");
      if(noteField instanceof HTMLTextAreaElement)noteField.value="";
      show("");refer("");onSaved();
      notify(flag?"Saved for verification. Open Verification to decide the finding.":"Observation saved. No finding or score deduction added.");
    }catch(e){fail(e instanceof Error?e.message:"Save failed.")}
    finally{wait(false)}
  }
  return <details className="tile" open={initial!=="" || undefined}>
    <summary className="cursor-pointer font-semibold"><FileCode2 className="inline mr-2" size={19}/>Code and configuration review</summary>
    <form onSubmit={submit} className="mt-4">
      <fieldset disabled={busy} className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <label>Assessment to review<select required value={id} onChange={e=>{select(e.target.value);notify("");fail("");show("");refer("");if(file.current)file.current.value="";const note=e.target.form?.elements.namedItem("note");if(note instanceof HTMLTextAreaElement)note.value=""}}>
            <option value="">Choose an assessment</option>
            {assessments.map(a=><option key={a.id} value={a.id} disabled={a.status==="Completed"}>{a.title} | {a.targetUrl}</option>)}
          </select></label>
          <label>Review area<select value={choice} onChange={e=>choose(Number(e.target.value))}>
            {controls.map(([name],i)=><option key={name} value={i}>{name}</option>)}
          </select></label>
        </div>
        <p className="advice">{tip}</p>
        <p className="muted">Optional local preview. File contents stay in this browser tab. Use redacted files only. The reference and note are saved and may appear in reports.</p>
        <input ref={file} type="file" aria-label="Local code preview" onChange={preview}/>
        {source && <pre className="max-h-64 overflow-auto rounded-lg bg-slate-950 p-4 text-xs text-slate-100">{source}</pre>}
        <label className="block">File reference<input required maxLength={250} value={reference} onChange={e=>refer(e.target.value)} placeholder="Example: bookings.ts, lines 21-34, revision abc123"/></label>
        <label className="block">Redacted review note<textarea required name="note" rows={3} maxLength={1600} placeholder="What did you review and what did the evidence show?"/></label>
        <label className="block">Suggested severity if flagged<select name="priority" defaultValue="Medium">{severities.map(s=><option key={s}>{s}</option>)}</select></label>
        <div className="flex flex-wrap gap-3">
          <button className="secondary" name="decision" value="observe">Save observation</button>
          <button className="primary" name="decision" value="flag">Flag for verification</button>
        </div>
      </fieldset>
      {message && <p role="status" className="mt-3">{message}</p>}
      {error && <p role="alert" className="mt-3">{error}</p>}
    </form>
  </details>
}
