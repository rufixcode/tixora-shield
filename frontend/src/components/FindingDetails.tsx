import {BookOpen, ClipboardCheck, FileText, Wrench} from "lucide-react";
import {riskScore, type Finding} from "./reviewData";

import {guidanceFor} from "./guidance";
export function FindingDetails({item,assessment}:{item:Finding;assessment?:string}) {
  const advice=guidanceFor(item);
  const missing=!item.evidence.trim() || item.evidence.includes("Review the original report for evidence.");
  const score=riskScore(item);
  return <div className="finding-body">
    <div className="fact-strip">
      <div><small>Assessment</small>{assessment || "Unavailable"}</div>
      <div><small>Decision</small>{item.verdict}</div>
      <div><small>Component</small>{item.affectedComponent || "Unspecified"}</div>
      <div><small>Risk rating</small>{score?score+"/9":"Unrated"} · {item.likelihood||"Unknown"} likelihood / {item.impact||"unknown"} impact</div>
    </div>
    <div className="finding-grid">
      <div><h4><BookOpen/>Potential impact</h4>
        <p>{advice?.[1] || "No impact assessment recorded. Review the affected data, users and operations before assigning risk."}</p>
        {(item.category || item.owasp) && <small>{[item.category,item.owasp].filter(Boolean).join(" · ")}</small>}
      </div>
      <div><h4><FileText/>Evidence</h4><p>{item.evidence || "No evidence saved."}</p>
        {missing && <small>Needs a redacted evidence summary before confirmation.</small>}
        {item.attachment && <details><summary>{item.attachment.name}</summary><pre className="whitespace-pre-wrap">{item.attachment.content}</pre></details>}
      </div>
      <div><h4><Wrench/>{item.remediation?"Remediation plan":"Suggested remediation"}</h4>
        <p>{item.remediation || advice?.[2] || "No fix recorded. Assign a reviewer and document the recommended change."}</p>
        <small>{[item.resolution||"Open",item.assignedTo||"No owner",item.due && "Due "+item.due].filter(Boolean).join(" · ")}</small>
      </div>
      <div><h4><ClipboardCheck/>Assessor notes</h4><p>{item.review||"Awaiting human review. A reported alert alone does not confirm a vulnerability."}</p>
        {item.retest && <p>Retest · {item.retest}</p>}
      </div>
    </div>
    {(item.explanation || item.aiDraft) && <details><summary>AI drafts · Review before use</summary>
      <p>{item.explanation}</p><p>{item.aiDraft}</p></details>}
  </div>
}
