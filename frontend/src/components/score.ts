import {severities, type Finding} from "./reviewData";

export const areas=[
  {name:"Access control and authorization",codes:[284,285,639,862,863]},
  {name:"Input validation and injection",codes:[20,74,78,79,89,90,91,94]},
  {name:"Exposed files and directories",codes:[22,530,538,548,552]},
  {name:"Information disclosure",codes:[200,201,203,209,215,497,532]}
];
export const plannedAreas=areas.map(area=>area.name).join(", ");
export const weights={Critical:25,High:12,Medium:5,Low:1,Informational:0};
export const limitation="This score reflects reviewed records only. It does not measure the percentage of the website tested or the probability that it is safe.";
export function scoreFor(id:string,records:Finding[]){
  const items=records.filter(x=>x.assessmentId===id);
  const confirmed=items.filter(x=>x.verdict==="Confirmed");
  const reviewed=confirmed.length+items.filter(x=>x.verdict==="Rejected").length;
  const pending=items.length-reviewed;
  const open=confirmed.filter(x=>x.resolution!=="Verified fixed");
  const distribution=severities.map(severity=>{
    const count=open.filter(x=>x.severity===severity).length;
    return {severity,count,weight:weights[severity],points:count*weights[severity]};
  });
  const deductions=distribution.reduce((n,x)=>n+x.points,0);
  const score=!reviewed || (!deductions && pending) ? null : Math.max(0,100-deductions);
  const label=score===null?"Unrated":score+"%"+(pending?" (provisional)":"");
  const coverage=reviewed+" of "+items.length+" alerts decided";
  const summary=coverage+". "+pending+" awaiting review. "+confirmed.length+" confirmed, including "+(confirmed.length-open.length)+" verified fixed. Assessment score: "+label+". "+
    (open.length?"Prioritize open findings by severity and document each retest.":pending?"Review outstanding evidence before drawing conclusions.":"No open confirmed issues are recorded.");
  const categories=areas.map(({name,codes})=>({
    name,confirmed:confirmed.filter(x=>codes.some(n=>x.category?.trim().toUpperCase()==="CWE-"+n)).length
  }));
  return {categories,score,label,coverage,pending,distribution,deductions,summary,limitation};
}

// Never forward free-form assessment data to a model.
export function reviewInputs(id:string,records:Finding[]){
  const rating=scoreFor(id,records);
  const confirmed=records.filter(x=>x.assessmentId===id && x.verdict==="Confirmed");
  const groups=new Map<string,number>();
  for(const item of confirmed){
    if(item.resolution==="Verified fixed")continue;
    const code=item.category?.trim().toUpperCase() || "";
    const key=item.severity+" "+(/^CWE-[1-9]\d{0,4}$/.test(code)?code:"unmapped");
    groups.set(key,(groups.get(key)||0)+1);
  }
  const ordered=[...groups].sort(([a],[b])=>severities.indexOf(a.split(" ")[0] as Finding["severity"])-severities.indexOf(b.split(" ")[0] as Finding["severity"]) || (a<b?-1:1));
  const open=rating.distribution.map(row=>row.count);
  return {mode:"review",score:rating.score,pending:rating.pending,open,
    fixed:confirmed.length-open.reduce((a,b)=>a+b,0),
    groups:ordered.slice(0,30).map(([key,count])=>({key,count})),omitted:Math.max(0,ordered.length-30)};
}
