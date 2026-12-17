import type {Assessment} from "./assessmentInventory";
import type {Finding} from "./reviewData";
import {scoreFor,limitation} from "./score";

export function ScoreCard({current,records,all}:{current:Assessment;records:Finding[];all:Assessment[]}){
  const result=scoreFor(current.id,records);
  const others=all.filter(a=>a.id!==current.id && a.targetUrl===current.targetUrl)
    .sort((a,b)=>(b.startedOn||"").localeCompare(a.startedOn||""));
  return <section className="tile space-y-4">
    <div className="grid gap-6 md:grid-cols-2">
      <div>
        <h3>Assessment score</h3>
        <p className="mt-2 text-3xl font-bold text-teal-800">{result.label}</p>
        <p className="mt-2 text-sm">{result.coverage} &middot; {result.pending} awaiting review</p>
        <p className="muted mt-2">{limitation}</p>
      </div>
      <div>
        <h3>Open confirmed findings</h3>
        {result.distribution.map(row=><div className="mt-2 flex items-center gap-3 text-sm" key={row.severity}>
          <span className="w-28">{row.severity}</span>
          <div className="flex-1 rounded bg-slate-100"><div className="h-2 rounded bg-teal-600" style={{width:100*row.count/Math.max(1,...result.distribution.map(d=>d.count))+"%"}}/></div>
          <span>{row.count} &times; {row.weight}</span><b className="w-12 text-right">&minus;{row.points}</b>
        </div>)}
      </div>
    </div>
    <details><summary className="cursor-pointer font-semibold">How the score works</summary>
      <p className="muted mt-2">Start with 100 and subtract {result.deductions} points, with a minimum score of zero. Pending, rejected and verified fixed findings cost no points. An incomplete review cannot earn 100%. No decisions means no rating.</p>
      {records.filter(x=>x.assessmentId===current.id && x.verdict==="Confirmed" && x.resolution!=="Verified fixed").map(x=><p key={x.id}>{x.title} &middot; {x.severity} &middot; &minus;{result.distribution.find(d=>d.severity===x.severity)?.weight}</p>)}
    </details>
    <details><summary className="cursor-pointer font-semibold">Assessment categories</summary>
      <p className="muted">Confirmed records grouped by recognized CWE codes. Zero records does not establish that testing was completed.</p>
      {result.categories.map(row=><p key={row.name}>{row.name} &middot; {row.confirmed} confirmed</p>)}
    </details>
    {!!others.length && <details><summary className="cursor-pointer font-semibold">Compare assessments for this URL</summary>
      <p className="muted">Calculated from current records. Scope may differ between reviews.</p>
      {others.map(a=><p key={a.id}>{a.startedOn || "Undated"} &middot; {a.title} &middot; {scoreFor(a.id,records).label}</p>)}
    </details>}
  </section>
}
