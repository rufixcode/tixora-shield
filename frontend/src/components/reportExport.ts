import {scoreFor,weights,reviewInputs} from "./score";
import {guidanceFor} from "./guidance";
import { reportPdf } from "./pdf";
import type { Assessment } from "./assessmentInventory";
import { riskScore, severities, type Finding } from "./reviewData";

function escape(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}

export function downloadReport(assessment: Assessment, findings: Finding[], format: string, summary: string, includeReview=false) {
  const {aiReview,...publicAssessment}=assessment;
  const approvedReview=includeReview && aiReview && aiReview.inputs===JSON.stringify(reviewInputs(assessment.id,findings))
    ? {provider:aiReview.provider,created:aiReview.created,draft:aiReview.draft}:undefined;
  const confirmed = findings.filter((item) => item.assessmentId === assessment.id && item.verdict === "Confirmed").sort((a,b) => severities.indexOf(a.severity) - severities.indexOf(b.severity));
  const rating=scoreFor(assessment.id,findings);
  const advice=(item:Finding)=>({
    deduction:item.resolution==="Verified fixed"?0:weights[item.severity],
    potentialImpact:guidanceFor(item)?.[1] || "No general impact guidance available.",
    suggestedFix:guidanceFor(item)?.[2] || "Consult the assessor for a remediation plan."
  });
  const exportedAt = new Date().toISOString();
  const html = format !== "json";
  const body = html ? `<!doctype html><html lang="en"><meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <title>Tixora Shield assessment report</title>
  <style>h1,h2,h3{color:#075748;overflow-wrap:anywhere}body{border-top:6px solid #075748;font:16px system-ui;margin:3rem auto;max-width:50rem;padding:0 1rem}p{white-space:pre-wrap;overflow-wrap:anywhere}article{border-top:1px solid #bbb;break-inside:avoid}@media print{body{margin:0}}</style>
  <h1>${escape(assessment.title)}</h1><p>Exported ${exportedAt}</p>
  <h2>Executive summary</h2><p>${escape(summary)}</p>
  <p>${severities.map(s=>s+" "+confirmed.filter(x=>x.severity===s).length).join(" · ")}</p><p>${confirmed.length} confirmed finding(s) recorded. Assessment status: ${escape(assessment.status)}.</p>
  <h2>Assessment score: ${rating.label}</h2>
  <p>${rating.coverage}. ${rating.pending} awaiting review. ${rating.limitation}</p>
  <p>Open confirmed issues deduct ${rating.deductions} points from 100, with a floor of zero. Verified fixes are excluded. No decisions or a pending review with zero deductions means no rating.</p>
  ${rating.distribution.map(d=>`<p data-count="${d.count}">${d.severity}: ${d.count} open x ${d.weight} = ${d.points} points deducted</p><meter min="0" max="${Math.max(1,confirmed.length)}" value="${d.count}"></meter>`).join("")}
  <h2>Target and scope</h2><p>${escape(assessment.targetName)} · ${escape(assessment.targetUrl)}</p>
  <p>Authorization reference: ${escape(assessment.authorization)}</p>
  <p>In scope: ${escape(assessment.scopeSnapshot?.inScope || "No additional scope entries recorded.")}</p>
  <p>Out of scope: ${escape(assessment.scopeSnapshot?.outOfScope || "No exclusions recorded.")}</p>
  <h2>Method and limitations</h2><p>Confirmed findings reflect recorded assessor verdicts. This report summarizes the saved assessment and excludes unconfirmed findings.</p>
  <p>Method: Review saved evidence, classify weaknesses by CWE and recorded OWASP mapping, and use the assessor verdict and severity. Likelihood and impact each use Low 1, Medium 2 or High 3. The separate assessment score uses custom severity weights.</p>
  <p>Planned categories: ${escape(assessment.categories || "Not recorded")}</p>
  <p>Confirmed findings grouped by recognized CWE codes. Counts do not establish test coverage.</p>
  ${rating.categories.map(row=>`<p>${row.name}: ${row.confirmed}</p>`).join("")}
  <p>${escape(assessment.notes)}</p>
  <h2>Confirmed findings</h2>
  ${confirmed.map((item) => `<article><h3>${escape(item.title)} · ${escape(item.severity)}</h3>
  <p>${escape(item.affectedComponent || "")}</p><p>Evidence: ${escape(item.evidence)}</p>
  <p>Classification: ${escape([item.category, item.owasp].filter(Boolean).join(" / ") || "Unmapped")}</p>
  <p>Risk score (likelihood × impact): ${riskScore(item) ? riskScore(item)+"/9" : "Unrated"}</p>
  <p>Likelihood: ${escape(item.likelihood || "Unrated")} · Impact: ${escape(item.impact || "Unrated")}</p>
  <p>Resolution: ${escape(item.resolution || "Open")} · Owner: ${escape(item.assignedTo || "Unassigned")} · Due: ${escape(item.due || "Unscheduled")}</p>
  <p>Retest: ${escape(item.retest || "Not recorded")}</p>
  <p>Review note: ${escape(item.review || "None recorded")}</p>
  <p>Score deduction: ${advice(item).deduction} points</p>
  <p>Potential impact (general guidance): ${escape(advice(item).potentialImpact)}</p>
  <p>Suggested fix (general guidance): ${escape(advice(item).suggestedFix)}</p>
  <p>Remediation: ${escape(item.remediation || "None recorded")}</p></article>`).join("")}
  ${approvedReview?`<h2>AI security review (assessor approved)</h2><p>${escape(approvedReview.provider)} | ${escape(approvedReview.created)}</p><p>${escape(approvedReview.draft)}</p>`:""}
  <h2>Conclusion</h2><p>${escape(rating.summary)}</p>
  </html>` : JSON.stringify({ exportedAt, summary, rating, assessment:publicAssessment, approvedReview, confirmedFindings: confirmed.map(({ aiDraft: _draft, explanation: _explanation, attachment: _attachment, ...finding }) => ({...finding,...advice(finding)})) }, null, 2);
  const url = URL.createObjectURL(format === "pdf" ? reportPdf(body) : new Blob([body], { type: html ? "text/html;charset=utf-8" : "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = format === "pdf" ? "tixora-shield-assessment.pdf" : html ? "tixora-shield-assessment.html" : "tixora-shield-assessment.json";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
