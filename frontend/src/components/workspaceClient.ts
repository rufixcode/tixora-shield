import {importZap,importNmap} from "./defensiveImports";
import {plannedAreas} from "./score";
import type { Assessment } from "./assessmentInventory";
import type { Target } from "./targetInventory";
import type { ReviewData } from "./reviewData";

export const targetKey = "tixora-shield.targets.v1";
export const assessmentKey = "tixora-shield.assessments.v1";
export const reviewKey = "tixora-shield.review.v1";
export const apiUrl = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:3000" : window.location.origin)).replace(/\/$/, "");

type Records = ReviewData & { targets: Target[]; assessments: Assessment[] };
type Snapshot = { revision: number; records: Records };
let session: { token: string; role: string; email: string; current: Snapshot } | null = null;

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(`${apiUrl}/api/${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "The API could not complete the request.");
  return data;
}

export async function addAssessor(email: string, password: string) {
  if (session?.role !== "ADMIN") throw new Error("Administrator access required.");
  await request("users", {method:"POST", body:JSON.stringify({email,password})}, session.token);
}

export async function executiveSummary(counts: number[]) {
  const connected = session;
  if (!connected) throw new Error("Sign in to generate a summary.");
  const result = await request<{draft:string}>("analysis", {
    method:"POST", body:JSON.stringify({mode:"summary",counts}),
  },connected.token);
  if (connected !== session) throw new Error("Workspace changed.");
  return result.draft;
}

export function currentWorkspace() {
  return session;
}

export function workspaceIdentity() { return session ?? demo; }

export function sharedUser() {
  return session?.email;
}

export async function signIn(email: string, password: string) {
  const identity = await request<{ token: string; role: string; email: string }>("session", {
    method: "POST", body: JSON.stringify({ email, password }),
  });
  const current = await request<Snapshot>("workspace", {}, identity.token);
  if (demo || session) {
    await request("session",{method:"DELETE"},identity.token);
    throw new Error("Workspace changed during sign-in.");
  }
  session = { ...identity, current };
}

export async function signOut() {
  const token = session?.token;
  session = null;
  if (token) await request("session", { method: "DELETE" }, token);
}

export async function reloadWorkspace() {
  const connected = session;
  if (connected) connected.current = await request<Snapshot>("workspace", {}, connected.token);
}

async function commit(records: Records, reportId?: string) {
  const connected = session;
  if (!connected) throw new Error("Sign in to the shared workspace.");
  connected.current = await request<Snapshot>("workspace", {
    method: "PUT", body: JSON.stringify({ revision: connected.current.revision, records, reportId }),
  }, connected.token);
}

let demo: Map<string,string> | null = null;
export function inDemo() { return demo !== null; }
export function toggleDemo() {
  if (session) throw new Error("Sign out before opening the demo.");
  if (demo) { demo=null; return; }
  const {target,assessment,review}=sampleRecords();
  demo=new Map([[targetKey,JSON.stringify([target])],[assessmentKey,JSON.stringify([assessment])],[reviewKey,JSON.stringify(review)]]);
}
export function sampleRecords(){
  const target:Target = {id:"sample-site",name:"Demo cinema",url:"https://cinema.example.invalid/",
    owner:"Training team",environment:"Simulation",authorization:"Synthetic example only",scope:"In scope"};
  const assessment:Assessment = {id:"sample-review",title:"Demo · Booking review",targetId:target.id,
    targetName:target.name,targetUrl:target.url,scopeSnapshot:target,authorization:target.authorization,
    notes:"Training records only. No live systems assessed.",status:"In progress",assessor:"Demo assessor"};
  const review:ReviewData = {
    observations:[{id:"sample-observation", assessmentId:assessment.id,asset:"Booking form",service:"Demo application",notes:"Synthetic inventory record"}],
    findings:[
      {id:"sample-sql",assessmentId:assessment.id,title:"Possible SQL injection",severity:"High",verdict:"Pending review",
        category:"CWE-89",affectedComponent:"Sample booking search",owasp:"A03 Injection",
        evidence:"Fictional alert from a training report. No supporting evidence has been verified.",review:"",remediation:""},
      {id:"sample-1",assessmentId:assessment.id,category:"CWE-862",title:"Missing authorization check",severity:"High",verdict:"Confirmed",
        evidence:"Synthetic access policy test recorded a read that should have been denied.",review:"Checked the synthetic register.",resolution:"In progress",
        assignedTo:"Demo administrator",likelihood:"Medium",impact:"High",remediation:"Enforce server-side authorization for each record."},
      {id:"sample-2",assessmentId:assessment.id,category:"CWE-209",title:"Detailed error message",severity:"Medium",verdict:"Pending review",
        evidence:"A synthetic error record includes internal details.",review:"",remediation:""},
      {id:"sample-3",assessmentId:assessment.id,category:"CWE-548",title:"Directory listing enabled",severity:"Low",verdict:"Confirmed",
        evidence:"The synthetic evidence includes a directory index.",review:"Reviewed sample record.",resolution:"Verified fixed",
        retest:"The updated synthetic fixture hides the directory index.",remediation:"Disable directory indexing."}
    ],activity:[{action:"Opened synthetic demo",date:new Date().toISOString()}]
  };
  return {target,assessment,review};
}

export function readRecords(key: string, browserOnly = false) {
  if (demo && !browserOnly) return demo.get(key) ?? null;
  if (!session || browserOnly) return localStorage.getItem(key);
  const records = session.current.records;
  if (key === targetKey) return JSON.stringify(records.targets);
  if (key === assessmentKey) return JSON.stringify(records.assessments);
  const { observations, findings, activity } = records;
  return JSON.stringify({ observations, findings, activity });
}

export async function writeRecords(key: string, payload: string) {
  if (demo) { demo.set(key,payload); return; }
  if (!session) {
    localStorage.setItem(key, payload);
    return;
  }
  const next = JSON.parse(payload);
  const records = session.current.records;
  if (key === targetKey) return commit({ ...records, targets: next });
  if (key === assessmentKey) return commit({ ...records, assessments: next });
  return commit({ ...records, observations: next.observations, findings: next.findings });
}

function equivalent(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  return Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(
    ([key, value]) => Object.hasOwn(b, key) && equivalent(value, Reflect.get(b, key))
  );
}

export async function importBrowserRecords(local: Records) {
  if (!session) throw new Error("Sign in to import browser records.");
  const current = session.current.records;
  const merge = <T extends { id: string }>(shared: T[], browser: T[]) => {
    const existing = new Map(shared.map((item) => [item.id, item]));
    for (const item of browser) {
      const prior = existing.get(item.id);
      if (prior && !equivalent(prior, item)) throw new Error("Import stopped. Browser and shared versions differ for " + item.id + ". No records were imported.");
    }
    return [...shared, ...browser.filter((item) => !existing.has(item.id))];
  };
  await commit({
    targets: merge(current.targets, local.targets),
    assessments: merge(current.assessments, local.assessments),
    observations: merge(current.observations, local.observations),
    findings: merge(current.findings, local.findings),
    activity: current.activity,
  });
}

export async function auditReport(reportId: string) {
  const connected = session;
  if (!connected) throw new Error("Sign in again before exporting.");
  const snapshot = connected.current;
  const event = await request<ReviewData["activity"][number]>("reports", {
    method: "POST", body: JSON.stringify({ assessmentId: reportId, revision: snapshot.revision }),
  }, connected.token);
  if (connected !== session || snapshot !== connected.current) throw new Error("Workspace changed. Try again.");
  snapshot.records.activity = [event, ...snapshot.records.activity].slice(0, 10000);
}

export async function generateDraft(cwe: string, severity: string, mode: string) {
  if (!session) throw new Error("Sign in to use the configured AI model.");
  const connected = session;
  const result = await request<{ draft: string }>("analysis", {
    method: "POST", body: JSON.stringify({ cwe, severity, mode }),
  }, session.token);
  if (session !== connected) throw new Error("Workspace changed. Try again.");
  return result;
}

export function checkAI() {
  return request<{provider:string;state:string}>("ai-status",{},session?.token);
}

export async function saveIntake(previous:Records,next:Records) {
  const entries=(records:Records):[string,unknown][]=>[
    [targetKey,records.targets],[assessmentKey,records.assessments],
    [reviewKey,{findings:records.findings,observations:records.observations,activity:records.activity}]
  ];
  const undo:[string,string|null][]=[];
  for(const [key,expected] of entries(previous)){
    const raw=readRecords(key);
    const empty=key===reviewKey?{findings:[],observations:[],activity:[]}:[];
    if(!equivalent(raw===null?empty:JSON.parse(raw),expected)) throw Error("Records changed. Reload before importing.");
    undo.push([key,raw]);
  }
  if(session) return commit(next);
  try {
    for(const [key,value] of entries(next)){
      if(demo) demo.set(key,JSON.stringify(value));
      else localStorage.setItem(key,JSON.stringify(value));
    }
  } catch(error) {
    if(!demo) for(const [key,raw] of undo.reverse()){
      if(raw===null) localStorage.removeItem(key);
      else localStorage.setItem(key,raw);
    }
    throw error;
  }
}

export async function generateReview(id:string,inputs:string){
  const connected=session;
  if(!connected)throw Error("Sign in to generate a review.");
  const snapshot=connected.current;
  const result=await request<{draft:string;provider:string}>("analysis",{method:"POST",body:inputs},connected.token);
  if(session!==connected || snapshot!==connected.current)throw Error("Workspace changed. Reopen the assessment and try again.");
  const aiReview={draft:result.draft,provider:result.provider,created:new Date().toISOString(),inputs};
  await commit({...snapshot.records,assessments:snapshot.records.assessments.map(a=>a.id===id?{...a,aiReview}:a)});
  return aiReview;
}

type InboxBatch={
  scope:{url:string;owner:string;approvedBy:string;authorization:string;expiresOn:string;outOfScope:string;assets:string[]};
  fingerprint:string;zap:string|null;nmap:string|null;
};
export async function pickupReports(url:string){
  const connected=session;
  if(!connected)return;
  const snapshot=connected.current;
  const batch=await request<InboxBatch|{existing:string}|null>("report-inbox",{
    method:"POST",body:JSON.stringify({url,revision:snapshot.revision})
  },connected.token);
  if(session!==connected || connected.current!==snapshot)throw Error("Workspace changed. Try again.");
  if(!batch)return;
  if("existing" in batch)return batch.existing;
  const {scope,zap,nmap,fingerprint}=batch;
  const records=snapshot.records;
  const existing=records.targets.find(t=>t.url===url);
  const target:Target=existing || {
    id:crypto.randomUUID(),url,name:new URL(url).hostname.slice(0,250),scope:"In scope",
    environment:"Approved test instance",authorization:scope.authorization,owner:scope.owner,
    approvedBy:scope.approvedBy,expiresOn:scope.expiresOn,outOfScope:scope.outOfScope,
    inScope:[url,...scope.assets].join("\n")
  };
  const id=crypto.randomUUID(),date=new Date().toISOString();
  const findings=zap?importZap(zap,id):[];
  const observations=nmap?importNmap(nmap,id):[];
  if(observations.some(o=>!scope.assets.includes(o.asset)))throw Error("The XML contains an asset outside the inbox approval. No records were imported.");
  const assessment:Assessment={
    id,targetId:target.id,targetUrl:url,targetName:target.name,scopeSnapshot:target,
    title:target.name.slice(0,100)+" / Report "+date.slice(0,16).replace("T"," ")+" UTC",
    status:"In progress",startedOn:date.slice(0,10),authorization:scope.authorization,
    notes:"Imported from the approved report inbox.",categories:plannedAreas,inboxHash:fingerprint,inboxDate:date
  };
  if(session!==connected || connected.current!==snapshot)throw Error("Workspace changed. Try again.");
  await commit({...records,targets:existing?records.targets:[target,...records.targets],
    assessments:[assessment,...records.assessments],findings:[...findings,...records.findings],
    observations:[...observations,...records.observations]});
  return id;
}
