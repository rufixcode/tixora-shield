import { reportPdf } from "./pdf";
import type { Assessment } from "./assessmentInventory";
import { riskScore, severities, type Finding } from "./reviewData";

function escape(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}

export function downloadReport(assessment: Assessment, findings: Finding[], format: string, summary: string) {
  const confirmed = findings.filter((item) => item.assessmentId === assessment.id && item.verdict === "Confirmed").sort((a,b) => severities.indexOf(a.severity) - severities.indexOf(b.severity));
  const exportedAt = new Date().toISOString();
  const html = format !== "json";
  const body = html ? `<!doctype html><html lang="en"><meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <title>Tixora Shield assessment report</title>
  <style>h1,h2,h3{color:#075748;overflow-wrap:anywhere}body{border-top:6px solid #075748;font:16px system-ui;margin:3rem auto;max-width:50rem;padding:0 1rem}p{white-space:pre-wrap;overflow-wrap:anywhere}article{border-top:1px solid #bbb;break-inside:avoid}@media print{body{margin:0}}</style>
  <h1>${escape(assessment.title)}</h1><p>Exported ${exportedAt}</p>
  <h2>Executive summary</h2><p>${escape(summary)}</p>
  <p>${severities.map(s=>s+" "+confirmed.filter(x=>x.severity===s).length).join(" · ")}</p><p>${confirmed.length} confirmed finding(s) recorded. Assessment status: ${escape(assessment.status)}.</p>
  <h2>Target and scope</h2><p>${escape(assessment.targetName)} · ${escape(assessment.targetUrl)}</p>
  <p>Authorization reference: ${escape(assessment.authorization)}</p>
  <p>In scope: ${escape(assessment.scopeSnapshot?.inScope || "No additional scope entries recorded.")}</p>
  <p>Out of scope: ${escape(assessment.scopeSnapshot?.outOfScope || "No exclusions recorded.")}</p>
  <h2>Method and limitations</h2><p>Confirmed findings reflect recorded assessor verdicts. This report summarizes the saved assessment and excludes unconfirmed findings.</p>
  <p>${escape(assessment.categories || "")}</p><p>${escape(assessment.notes)}</p>
  <h2>Confirmed findings</h2>
  ${confirmed.map((item) => `<article><h3>${escape(item.title)} · ${escape(item.severity)}</h3>
  <p>${escape(item.affectedComponent || "")}</p><p>Evidence: ${escape(item.evidence)}</p>
  <p>Classification: ${escape([item.category, item.owasp].filter(Boolean).join(" / ") || "Unmapped")}</p>
  <p>Risk score (likelihood × impact): ${riskScore(item) ? riskScore(item)+"/9" : "Unrated"}</p>
  <p>Likelihood: ${escape(item.likelihood || "Unrated")} · Impact: ${escape(item.impact || "Unrated")}</p>
  <p>Resolution: ${escape(item.resolution || "Open")} · Owner: ${escape(item.assignedTo || "Unassigned")} · Due: ${escape(item.due || "Unscheduled")}</p>
  <p>Retest: ${escape(item.retest || "Not recorded")}</p>
  <p>Review note: ${escape(item.review || "None recorded")}</p>
  <p>Remediation: ${escape(item.remediation || "None recorded")}</p></article>`).join("")}
  </html>` : JSON.stringify({ exportedAt, summary, assessment, confirmedFindings: confirmed.map(({ aiDraft: _draft, explanation: _explanation, attachment: _attachment, ...finding }) => finding) }, null, 2);
  const url = URL.createObjectURL(format === "pdf" ? reportPdf(body) : new Blob([body], { type: html ? "text/html;charset=utf-8" : "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = format === "pdf" ? "tixora-shield-assessment.pdf" : html ? "tixora-shield-assessment.html" : "tixora-shield-assessment.json";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
