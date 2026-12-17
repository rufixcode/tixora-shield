import {useState} from "react";
import {QuickReview} from "./QuickReview";
import {loadInventory} from "./targetInventory";
import {loadAssessments} from "./assessmentInventory";
import {recentReview} from "./reviewData";
import {currentWorkspace} from "./workspaceClient";

export function EvidenceSetup({initial,finish}:{initial:string;finish:(id:string,ready:boolean)=>void}){
  const [selected,select]=useState(initial);
  const inventory=loadInventory(), assessments=loadAssessments(),saved=recentReview();
  const error=inventory.error||assessments.error||saved.error;
  if(currentWorkspace()?.role==="ASSESSOR")return <p>Contact your workspace administrator for setup.</p>;
  if(error)return <p role="alert">{error}</p>;
  return <div className="space-y-4">
    <section className="tile">
      <h2 className="text-xl font-bold">Evidence setup</h2>
      <p className="muted mt-2">For a one-time setup, register the approved URL and attach redacted ZAP JSON or Nmap XML. Reviewers can then use Start Assessment. For automatic pickup, the server owner can configure a private report inbox.</p>
    </section>
    <QuickReview targets={inventory.targets} assessments={assessments.records} data={saved.data}
      selected={selected} select={select} finish={finish}/>
  </div>
}
