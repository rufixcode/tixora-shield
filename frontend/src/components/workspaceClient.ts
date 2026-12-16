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
      {id:"sample-1",assessmentId:assessment.id,title:"Access review overdue",severity:"High",verdict:"Confirmed",
        evidence:"Sample quarterly review log has no sign-off.",review:"Checked the synthetic register.",resolution:"In progress",
        assignedTo:"Demo administrator",likelihood:"Medium",impact:"High",remediation:"Schedule access reviews and record sign-off."},
      {id:"sample-2",assessmentId:assessment.id,title:"Retention period missing",severity:"Medium",verdict:"Pending review",
        evidence:"Sample policy has no retention period.",review:"",remediation:""},
      {id:"sample-3",assessmentId:assessment.id,title:"Missing policy owner",severity:"Low",verdict:"Confirmed",
        evidence:"Sample register lacked an owner.",review:"Reviewed sample record.",resolution:"Verified fixed",
        retest:"Owner now present in sample register.",remediation:"Assign a policy owner."}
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

export type PublicCheckResult = {
  status: number;
  redirect: boolean;
  checkedAt: string;
  headers: { name: string; value: string | null }[];
};

export function checkPublicHomepage(url: string) {
  if (!session) throw new Error("Sign in to run a public check.");
  return request<PublicCheckResult>("public-check", {
    method: "POST", body: JSON.stringify({ url }),
  }, session.token);
}
