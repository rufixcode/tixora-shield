import {CodeReview} from "./CodeReview";
import {ScoreCard} from "./ScoreCard";
import {areas,scoreFor,reviewInputs} from "./score";
import {guidanceFor} from "./guidance";

import { downloadReport } from './reportExport';
import { importNmap, importZap } from './defensiveImports';
import { executiveSummary, workspaceIdentity, auditReport, generateDraft, sharedUser } from './workspaceClient';
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { loadAssessments, type Assessment } from "./assessmentInventory";
import { readReview, recentReview, riskScore, saveReview, severities, verdicts, type Finding } from "./reviewData";

const panel = "rounded-xl border border-zinc-800 bg-zinc-900/70 p-5";
const input = "mt-1 block w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm";
const button = "rounded-md bg-violet-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50";
type Section = "Reconnaissance" | "Vulnerabilities" | "AI Analysis" | "Reports" | "Audit Logs";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm text-zinc-300">{label}{children}</label>;
}

function AssessmentPicker({ assessments, onSelect, initial }: { initial:string; assessments: Assessment[]; onSelect?: (id: string) => void }) {
  return (
    <Field label="Assessment">
      <select name="assessment" className={input} defaultValue={initial || (assessments.length===1 ? assessments[0].id : "")} required onChange={(event) => onSelect?.(event.target.value)}>
        <option value="" disabled>Choose an assessment</option>
        {assessments.map((item) => <option value={item.id} key={item.id}>{item.title} · {item.targetName}</option>)}
      </select>
    </Field>
  );
}

function field(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

function describeAssessment(assessments: Assessment[], id: string) {
  const assessment = assessments.find((item) => item.id === id);
  return assessment ? `${assessment.title} · ${assessment.targetName}` : "Assessment unavailable";
}

export function ReviewSection({ verification, section, initialStatus, initialAssessment, focus, initialSummary }: { verification:boolean; initialSummary:string; focus:string; section: Section; initialStatus:string; initialAssessment:string }) {
  useEffect(()=>{
    if (focus) document.getElementById("finding-"+focus)?.scrollIntoView({block:"start"});
  },[focus]);
  const [busy, setBusy] = useState(false);
  const [observationSearch, setObservationSearch] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [assessmentFilter, setAssessmentFilter] = useState(initialAssessment);
  const [generated, setGenerated] = useState(!!initialSummary);
  const [summary, setSummary] = useState<string | undefined>(initialSummary || undefined);
  const assessments = loadAssessments();
  const defaultReport = initialAssessment || (assessments.records.length===1 ? assessments.records[0].id : "");
  const [reportId, setReportId] = useState(defaultReport);
  const [review, setReview] = useState(recentReview);
  const [message, setMessage] = useState({ error: "", success: "" });
  const { observations, findings, activity } = review.data;
  const reportAssessment = assessments.records.find((item) => item.id === reportId);
  const canSave = !review.error && !assessments.error && assessments.records.length > 0;
  const queue=verification?findings.filter(x=>x.verdict==="Pending review" || x.verdict==="Needs further investigation"):findings;
  const priorities = findings.filter((item) => item.verdict !== "Rejected" && (!initialAssessment || initialAssessment===item.assessmentId))
    .sort((a, b) => severities.indexOf(a.severity) - severities.indexOf(b.severity) || (riskScore(b) || 0) - (riskScore(a) || 0));

  function submit(action: (form: FormData) => Promise<void>) {
    return async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (busy) return;
      setBusy(true);
      const form = event.currentTarget;
      try {
        await action(new FormData(form,(event.nativeEvent as SubmitEvent).submitter));
        setReview(recentReview());
        setMessage({ error: "", success: section === "Reports" ? "Download requested." : "Saved." });
        form.reset();
        if (section === "Reports") { setReportId(defaultReport); setSummary(undefined); setGenerated(false); }
      } catch (error) {
        setMessage({ error: error instanceof Error ? error.message : "The action could not be completed.", success: "" });
      } finally {
        setBusy(false);
      }
    };
  }

  function selectedAssessment(form: FormData) {
    const selected = loadAssessments().records.find((item) => item.id === field(form, "assessment"));
    if (!selected) throw new Error("Choose a saved assessment.");
    return selected;
  }

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-3xl font-semibold tracking-tight">{verification?"Verify findings":section==="Vulnerabilities"?"All findings":section}</h2>
      </header>
      {(review.error || assessments.error || message.error) && (
        <p role="alert" className="text-sm text-red-300">{review.error || assessments.error || message.error}</p>
      )}
      {message.success && <p role="status" className="text-sm text-emerald-300">{message.success}</p>}
      {!assessments.error && assessments.records.length === 0 &&
        (section === "Reconnaissance" || section === "Vulnerabilities" || section === "Reports") && (
          <p className="text-sm text-amber-300">No assessments yet. Start from Dashboard or ask the administrator to add evidence under Settings.</p>
        )}

      {!verification && canSave && section==="Vulnerabilities" && <CodeReview assessments={assessments.records}
        initial={defaultReport} onSaved={()=>setReview(recentReview())}/>}
      {!verification && canSave && (section === "Reconnaissance" || section === "Vulnerabilities") && (
        <form className={`${panel} space-y-3`} onSubmit={submit(async (form) => {
          const assessment = selectedAssessment(form);
          const file = form.get("resultFile");
          if (!(file instanceof File) || !file.size || file.size > 2_000_000) {
            throw new Error("Choose a result file up to 2 MB.");
          }
          const original = workspaceIdentity();
          const content = await file.text();
          if (workspaceIdentity() !== original) throw new Error("Workspace changed. Retry the import.");
          if (section === "Reconnaissance") {
            const imported = importNmap(content, assessment.id);
            await saveReview((data) => ({ observations: [...imported, ...data.observations] }), "Imported Nmap observations");
          } else {
            const imported = importZap(content, assessment.id);
            await saveReview((data) => ({ findings: [...imported, ...data.findings] }), "Imported ZAP alerts");
          }
        })}>
          <h3 className="font-medium">{section === "Reconnaissance" ? "Import saved Nmap XML" : "Import saved ZAP JSON"}</h3>
          <AssessmentPicker initial={initialAssessment} assessments={assessments.records} />
          <Field label="Result file">
            <input type="file" name="resultFile" required className={input}
              accept={section === "Reconnaissance" ? ".xml" : ".json"} />
          </Field>
          <button className={button} disabled={busy}>Import results</button>
        </form>
      )}

      {section === "Reconnaissance" && (
        <>
          {canSave && (
            <form className={`${panel} space-y-4`} onSubmit={submit(async (form) => {
              const assessment = selectedAssessment(form);
              const asset = field(form, "asset");
              if (!asset) throw new Error("Enter an asset name.");
              const observation = {
                id: crypto.randomUUID(), assessmentId: assessment.id, asset,
                service: field(form, "service"), notes: field(form, "notes"),
                port: field(form, "port"), protocol: field(form, "protocol"), source: "Manual",
              };
              await saveReview((data) => ({ observations: [observation, ...data.observations] }), "Recorded a reconnaissance observation");
            })}>
              <h3 className="font-medium">Record an observation</h3>
              <AssessmentPicker initial={initialAssessment} assessments={assessments.records} />
              <Field label="Asset"><input name="asset" className={input} required maxLength={250} /></Field>
                            <Field label="Service"><input name="service" className={input} maxLength={150} /></Field>
              <Field label="Port"><input type="number" min="1" max="65535" name="port" className={input} /></Field>
              <Field label="Protocol"><input name="protocol" className={input} maxLength={30} /></Field>
              <Field label="Notes"><textarea name="notes" className={input} maxLength={2000} /></Field>
              <button className={button} disabled={busy}>Save observation</button>
            </form>
          )}
          <section className={panel}>
            <h3 className="font-medium">Recorded observations</h3>
            <Field label="Search observations">
              <input className={input} type="search" value={observationSearch} onChange={(event) => setObservationSearch(event.target.value)} />
            </Field>
            {observations.length === 0 && <p className="mt-2 text-sm text-zinc-400">No observations recorded.</p>}
            {observations.filter((item) => [item.asset, item.service, item.protocol, item.port, item.source].join(" ").toLowerCase().includes(observationSearch.trim().toLowerCase())).map((item) => (
              <article id={"finding-"+item.id} key={item.id} className="mt-4 break-words border-t border-zinc-800 pt-4">
                <h4 className="font-medium">{item.asset}</h4>
                <p className="text-sm text-zinc-400">{describeAssessment(assessments.records, item.assessmentId)}</p>
                <p className="text-sm">{[item.service, item.port, item.protocol, item.source].filter(Boolean).join(" · ")}</p>
                {item.notes && <p className="whitespace-pre-wrap text-sm">{item.notes}</p>}
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm text-violet-300">Edit observation</summary>
                  <form key={JSON.stringify(item)} className="mt-3 space-y-3" onSubmit={submit(async (form) => {
                    const asset = field(form, "asset");
                    if (!asset) throw new Error("Enter an asset name.");
                    const changes = { asset, service: field(form, "service"), port: field(form, "port"),
                      protocol: field(form, "protocol"), notes: field(form, "notes") };
                    await saveReview((data) => ({
                      observations: data.observations.map((record) => record.id === item.id ? { ...record, ...changes } : record),
                    }), "Updated reconnaissance observation");
                  })}>
                    <Field label="Asset"><input name="asset" className={input} defaultValue={item.asset} required maxLength={250} /></Field>
                    <Field label="Service"><input name="service" className={input} defaultValue={item.service} maxLength={150} /></Field>
                    <Field label="Port"><input type="number" min="1" max="65535" name="port" className={input} defaultValue={item.port} /></Field>
                    <Field label="Protocol"><input name="protocol" className={input} defaultValue={item.protocol} maxLength={30} /></Field>
                    <Field label="Notes"><textarea name="notes" className={input} defaultValue={item.notes} maxLength={2000} /></Field>
                    <button className={button} disabled={busy}>Save changes</button>
                  </form>
                </details>
              </article>
            ))}
          </section>
        </>
      )}

      {section === "Vulnerabilities" && (
        <>
          {!verification && canSave && (
            <form className={`${panel} space-y-4`} onSubmit={submit(async (form) => {
              const assessment = selectedAssessment(form);
              const title = field(form, "title");
              const evidence = field(form, "evidence");
              const severity = severities.find((value) => value === field(form, "severity"));
              if (!title || !evidence || !severity) throw new Error("Enter a title, severity, and evidence summary.");
              const file = form.get("evidenceFile");
              let attachment: Finding["attachment"];
              if (file instanceof File && file.size) {
                if (!/\.txt$/i.test(file.name) || file.size > 10000) throw new Error("Choose a text attachment up to 10 KB.");
                const original = workspaceIdentity();
                attachment = { name: file.name.slice(0, 250), content: await file.text() };
                if (workspaceIdentity() !== original) throw new Error("Workspace changed. Select the attachment again.");
              }
              const finding: Finding = {
                attachment,
                id: crypto.randomUUID(), assessmentId: assessment.id, title, severity, evidence,
                verdict: "Pending review", review: "", remediation: "",
                category: field(form, "category"), affectedComponent: field(form, "component"),
              };
              await saveReview((data) => ({ findings: [finding, ...data.findings] }), "Added a vulnerability finding");
            })}>
              <h3 className="font-medium">Add a finding</h3>
              <AssessmentPicker initial={initialAssessment} assessments={assessments.records} />
              <Field label="Finding title"><input name="title" className={input} required maxLength={150} /></Field>
              <Field label="Severity">
                <select name="severity" className={input} defaultValue="Medium">
                  {severities.map((severity) => <option key={severity}>{severity}</option>)}
                </select>
              </Field>
              <Field label="Category or CWE"><input list="review-codes" name="category" className={input} maxLength={100} placeholder="Choose a classification or type your own" /></Field>
              <datalist id="review-codes">{areas.flatMap(area=>area.codes.map(n=><option key={n} value={"CWE-"+n}>{area.name}</option>))}</datalist>
              <Field label="Affected component"><input name="component" className={input} maxLength={250} /></Field>
              <Field label="Evidence summary"><textarea name="evidence" className={input} required maxLength={2500} /></Field>
                            <Field label="Optional redacted evidence attachment (.txt, up to 10 KB)">
                <input name="evidenceFile" type="file" accept=".txt,text/plain" className={input} />
              </Field>
              <button className={button} disabled={busy}>Save finding</button>
            </form>
          )}
          <section className={panel}>
            <h3 className="font-medium">{verification?"Awaiting a decision":"Recorded findings"}</h3>
            {verification && !queue.some(item=>!assessmentFilter || item.assessmentId===assessmentFilter) && <p>No alerts awaiting verification.</p>}
            {findings.length === 0 && <p className="mt-2 text-sm text-zinc-400">No findings recorded.</p>}
            <div className="my-4 flex flex-wrap gap-3">
              <input type="search" aria-label="Search findings" placeholder="Search title, assessment or category" className={input + " md:max-w-sm"} value={search} onChange={e => setSearch(e.target.value)} />
              <select aria-label="Filter assessment" className={input+" md:max-w-xs"} value={assessmentFilter} onChange={e=>setAssessmentFilter(e.target.value)}>
                <option value="">All assessments</option>
                {assessments.records.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}
              </select>
              <select aria-label="Filter verdict" className={input + " md:max-w-xs"} value={status} onChange={e => setStatus(e.target.value)}>
                <option value="">All verdicts</option>
                {verdicts.filter(v=>!verification || v==="Pending review" || v==="Needs further investigation").map(v => <option key={v}>{v}</option>)}
              </select>
            </div>
            {queue.filter(item => (!assessmentFilter || item.assessmentId===assessmentFilter) && (!status || item.verdict === status) &&
              [item.title, item.category, item.owasp, item.affectedComponent, describeAssessment(assessments.records, item.assessmentId)]
                .join(" ").toLowerCase().includes(search.trim().toLowerCase())).map((item) => (
              <article id={"finding-"+item.id} key={item.id} className="mt-4 break-words border-t border-zinc-800 pt-4">
                <h4 className="font-medium">{item.title}</h4>
                <div className="my-2 flex flex-wrap gap-2 text-xs"><span className="badge" data-risk={item.severity}>{item.severity}</span>
                  {riskScore(item) && <span className="badge" title="Likelihood × impact, each rated from 1 to 3">Risk {riskScore(item)}/9</span>}
                  <span className="badge">{item.resolution || "Open"}</span>
                  {item.assignedTo && <span>{item.assignedTo}</span>}{item.due && <span>Due {item.due}</span>}</div>
                <p className="text-sm text-zinc-400">{describeAssessment(assessments.records, item.assessmentId)} · {item.severity} · {item.verdict}</p>
                <p className="text-sm text-zinc-400">{[item.category, item.affectedComponent].filter(Boolean).join(" · ")}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm">{item.evidence}</p>
                {guidanceFor(item) && <div className="advice"><strong>Potential impact</strong><p>{guidanceFor(item)?.[1]}</p>
                  <strong>Suggested remediation</strong><p>{guidanceFor(item)?.[2]}</p></div>}
                <details open={verification || item.id===focus || undefined} className="mt-3">
                                    <summary className="cursor-pointer text-sm text-violet-300">Review finding</summary>
                  {item.attachment && (
                    <details className="mt-3 text-sm">
                      <summary className="cursor-pointer">{item.attachment.name}</summary>
                      <pre className="mt-2 whitespace-pre-wrap">{item.attachment.content}</pre>
                    </details>
                  )}
                  <form key={JSON.stringify(item)} className="mt-3 space-y-3" onSubmit={submit(async (form) => {
                    const decision=field(form,"decision");
                    const verdict = verdicts.find((value) => value === (decision || field(form, "verdict")));
                    const note = field(form, "review") || (decision==="Confirmed"?"I reviewed the recorded evidence and confirm the issue and its severity.":decision==="Rejected"?"I reviewed the evidence and reject this alert as unsupported.":"");
                    const severity = severities.find((value) => value === field(form, "severity")) ?? item.severity;
                    const evidence = field(form, "evidence");
                    const resolution = field(form,"resolution");
                    if (resolution === "Verified fixed" && (verdict !== "Confirmed" || !field(form,"retest"))) throw new Error("A verified fix requires a confirmed finding and retest notes.");
                    if (verdict === "Confirmed" && (!note || !evidence || evidence.includes("Review the original report for evidence."))) {
                      throw new Error("Replace any import placeholder with evidence and add a review note.");
                    }
                    if (severity !== item.severity && !field(form,"review")) throw new Error("Explain the severity change in the review note.");
                    if (!verdict || (verdict === "Rejected" && !note)) throw new Error("Add a review note when rejecting a finding.");
                    await saveReview((data) => ({
                      findings: data.findings.map((record) => record.id === item.id ? {
                        ...record, severity, verdict, review: note, evidence, resolution,
                        assignedTo:field(form,"assignedTo"), due:field(form,"due"),
                        likelihood: field(form, "likelihood") || undefined, impact: field(form, "impact") || undefined,
                        owasp: field(form, "owasp"), retest: field(form, "retest"),
                      } : record),
                    }), `Set finding status to ${verdict.toLowerCase()}`);
                  })}>
                    <Field label="Verified evidence (redacted)"><textarea className={input} name="evidence" maxLength={2500} defaultValue={item.evidence} /></Field>
                    <div className="grid gap-3 md:grid-cols-2">
                      {(["likelihood", "impact"] as const).map(key => (
                        <Field key={key} label={key === "impact" ? "Impact" : "Likelihood"}>
                          <select className={input} name={key} defaultValue={item[key] || ""}>
                            <option value="">Unrated</option><option>Low</option><option>Medium</option><option>High</option>
                          </select>
                        </Field>
                      ))}
                    </div>
                    {item.verdict!=="Confirmed" && item.verdict!=="Rejected" && <div className="space-y-2">
                      <p className="text-sm">Check the evidence against authorized code or review records and verify the severity below. Your decision saves immediately. Add a note below for specific reasons.</p>
                      <div className="flex flex-wrap gap-2">
                        <button type="submit" hidden disabled aria-hidden="true"/><button disabled={busy} className="primary" name="decision" value="Confirmed">I verified the issue and severity</button>
                        <button disabled={busy} className="secondary" name="decision" value="Rejected">Reject as unsupported</button>
                        <button disabled={busy} className="secondary" name="decision" value="Needs further investigation">Needs further review</button>
                      </div>
                    </div>}
                    <Field label="Verdict">
                      <select name="verdict" className={input} defaultValue={item.verdict}>
                        {verdicts.map((verdict) => <option key={verdict}>{verdict}</option>)}
                      </select>
                    </Field>
                                        <Field label="Revised severity">
                      <select name="severity" className={input} defaultValue={item.severity}>
                        {severities.map((severity) => <option key={severity}>{severity}</option>)}
                      </select>
                    </Field>
                    <Field label="Review note"><textarea name="review" className={input} defaultValue={item.review} maxLength={2000} /></Field>
                    <details className="space-y-3 rounded-lg border border-zinc-700 p-3">
                      <summary className="cursor-pointer text-sm text-emerald-300">Classification, assignment and retest · optional</summary>
                    <Field label="OWASP Top 10 (2021)">
                      <select name="owasp" className={input} defaultValue={item.owasp}>
                        <option value="">Unmapped</option>
                        {["A01 Broken Access Control","A02 Cryptographic Failures","A03 Injection","A04 Insecure Design","A05 Security Misconfiguration","A06 Vulnerable and Outdated Components","A07 Identification and Authentication Failures","A08 Software and Data Integrity Failures","A09 Security Logging and Monitoring Failures","A10 Server-Side Request Forgery"].map(value => <option key={value}>{value}</option>)}
                      </select>
                    </Field>
                    <div className="grid gap-3 md:grid-cols-3">
                      <Field label="Remediation status"><select name="resolution" className={input} defaultValue={item.resolution}>
                        <option>Open</option><option>In progress</option><option>Ready for retest</option><option>Verified fixed</option>
                      </select></Field>
                      <Field label="Assigned to"><input name="assignedTo" maxLength={150} className={input} defaultValue={item.assignedTo}/></Field>
                      <Field label="Due date"><input type="date" name="due" className={input} defaultValue={item.due}/></Field>
                    </div>
                    <Field label="Retest date and outcome"><textarea className={input} name="retest" maxLength={1000} defaultValue={item.retest} /></Field>
                    </details>
                    <button className={button} disabled={busy}>Save verdict</button>
                  </form>
                </details>
              </article>
            ))}
          </section>
        </>
      )}

      {section === "AI Analysis" && (
        <section className={panel}>
          <h3 className="font-medium">Finding priorities and remediation</h3>
          <p className="mt-2 text-sm text-zinc-400">Ordered by recorded severity, then likelihood × impact (Low 1, Medium 2, High 3). AI receives only a CWE identifier and severity. Verify its interpretation, suggested unit test and fixes against your evidence.</p>
          {priorities.length === 0 && <p className="mt-3 text-sm text-zinc-400">No findings available for analysis.</p>}
          {priorities.map((item) => (
            <div id={"finding-"+item.id} key={item.id} className="mt-4 border-t border-zinc-800 pt-4">
            <form key={JSON.stringify([item.id, item.remediation])} className="mt-4 space-y-3 border-t border-zinc-800 pt-4" onSubmit={submit(async (form) => {
              const remediation = field(form, "remediation");
              await saveReview((data) => ({
                findings: data.findings.map((record) => record.id === item.id ? { ...record, remediation } : record),
              }), "Saved finding remediation notes");
            })}>
              <p className="break-words text-sm font-medium">{item.severity} · {item.title}</p>
              <p className="text-sm text-zinc-400">{describeAssessment(assessments.records, item.assessmentId)} · {item.verdict}</p>
              <Field label="Remediation notes"><textarea name="remediation" className={input} defaultValue={item.remediation} maxLength={2500} /></Field>
              <button className={button} disabled={busy}>Save notes</button>
            </form>
            {item.explanation && <div className="mt-3 whitespace-pre-wrap rounded bg-zinc-800 p-3 text-sm">AI-generated explanation · Verify before use<br />{item.explanation}</div>}
            {item.aiDraft && (
              <div className="mt-3 rounded bg-zinc-800 p-3 text-sm">
                <p className="font-medium">AI-generated draft</p>
                <p className="whitespace-pre-wrap">{item.aiDraft}</p>
              </div>
            )}
            {sharedUser() && (
              <form className="mt-3 space-y-3" onSubmit={submit(async (form) => {
                const cwe = field(form, "cwe").toUpperCase();
                const mode = field(form, "mode");
                const { draft } = await generateDraft(cwe, item.severity, mode);
                if (!sharedUser()) throw new Error("Sign in again to generate a draft.");
                await saveReview((data) => ({
                  findings: data.findings.map((record) => record.id === item.id ? { ...record, [mode]: draft } : record),
                }), "Saved AI-generated draft");
              })}>
                <Field label="Draft type"><select className={input} name="mode"><option value="explanation">Interpretation, impact and regression test</option><option value="aiDraft">Risk and remediation</option></select></Field>
                <Field label="CWE identifier">
                  <input name="cwe" defaultValue={item.category?.startsWith("CWE-") ? item.category : ""}
                    placeholder="CWE-79" required maxLength={10} className={input} />
                </Field>
                <button className={button} disabled={busy}>{busy?"Working…":"Generate draft"}</button>
              </form>
            )}
            </div>
          ))}
        </section>
      )}

      {section === "Reports" && canSave && (
        <form className={`${panel} space-y-4`} onSubmit={submit(async (form) => {
          const assessment = selectedAssessment(form);
          if (sharedUser()) await auditReport(assessment.id);
          else await saveReview(() => ({}), "Requested an assessment report");
          downloadReport(assessment, readReview().findings, field(form, "format"), field(form,"summary") || scoreFor(assessment.id,findings).summary,form.has("includeReview"));
        })}>
          <h3 className="font-medium">Export assessment report</h3>
          <p className="text-sm text-zinc-400">Export confirmed findings and reviewed notes. Choose PDF for sharing, HTML for selectable text or JSON for structured data.</p>
          <fieldset disabled={busy}><AssessmentPicker initial={initialAssessment} assessments={assessments.records} onSelect={id=>{setReportId(id);setSummary(undefined);setGenerated(false)}} /></fieldset>
                              {reportAssessment && <ScoreCard current={reportAssessment} records={findings} all={assessments.records}/>}
          {reportAssessment && (
            <section className="rounded border border-zinc-700 p-3 text-sm">
              <h4 className="font-medium">Report preview</h4>
              <p>{reportAssessment.title} · {reportAssessment.targetName}</p>
              <p>Scope reference: {reportAssessment.authorization}</p>
              <ul className="mt-2 list-disc pl-5">
                {findings.filter((item) => item.assessmentId === reportId && item.verdict === "Confirmed")
                  .map((item) => <li key={item.id}>{item.severity} · {item.title}</li>)}
              </ul>
              {!findings.some((item) => item.assessmentId === reportId && item.verdict === "Confirmed") &&
                <p>No confirmed findings.</p>}
            </section>
          )}
          {reportAssessment && <div key={reportId} className="space-y-2">
            {reportAssessment.aiReview && <section className="tile space-y-3" key={reportAssessment.aiReview.created}>
              <h3>AI security review</h3>
              <p className="muted">{reportAssessment.aiReview.provider} &middot; {new Date(reportAssessment.aiReview.created).toLocaleString()}</p>
              <p className="whitespace-pre-wrap">{reportAssessment.aiReview.draft}</p>
              {reportAssessment.aiReview.inputs===JSON.stringify(reviewInputs(reportId,findings))
                ? <label><input name="includeReview" type="checkbox"/> I reviewed this AI draft and approve including it in this export.</label>
                : <p role="alert">Review data changed. Regenerate in results before including this draft.</p>}
            </section>}
            <Field label="Executive summary · Review before export"><textarea className={input} rows={4} disabled={busy} name="summary" maxLength={3000} value={summary ?? scoreFor(reportId,findings).summary} placeholder="Leave blank for the automatic summary" onChange={e=>setSummary(e.target.value)}/></Field>
            {generated && summary && <label className="block text-sm text-amber-200"><input key={summary} type="checkbox" required/> I reviewed the AI-generated summary and approve this wording.</label>}
            {sharedUser() && <button type="button" className={button} disabled={busy || !!summary} onClick={async()=>{
              setBusy(true);
              try {
                const counts=severities.map(s=>findings.filter(x=>x.assessmentId===reportId && x.verdict==="Confirmed" && x.severity===s).length);
                const draft=await executiveSummary(counts);
                setSummary(draft);
                setGenerated(true);
                setMessage({success:"AI draft ready. Review it before exporting.",error:""});
              } catch(error) {setMessage({success:"",error:error instanceof Error?error.message:"Draft failed."})}
              finally {setBusy(false)}
            }}>{busy?"Working…":"Draft from confirmed severity counts"}</button>}
          </div>}
          <Field label="Format">
            <select name="format" className={input}>
              <option value="pdf">PDF document</option>
              <option value="html">Printable HTML</option>
              <option value="json">JSON</option>
            </select>
          </Field>
          <button className={button} disabled={busy}>Download report</button>
        </form>
      )}

      {section === "Audit Logs" && (
        <section className={panel}>
          <h3 className="font-medium">Workspace activity</h3>
          <p className="mt-2 text-sm text-zinc-400">{sharedUser() ? "Shows shared record changes and report requests." : "Shows observation and finding changes saved in this browser."}</p>
          {activity.length === 0 && <p className="mt-3 text-sm text-zinc-400">No activity recorded.</p>}
          <ul className="mt-3 divide-y divide-zinc-800">
            {activity.map((item, index) => (
              <li key={`${item.date}-${index}`} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <span>{item.action}{item.actor && ` · ${item.actor}`}{item.recordId && ` · ${item.recordId}`}</span>
                <time className="text-zinc-400" dateTime={item.date}>{new Date(item.date).toLocaleString()}</time>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
