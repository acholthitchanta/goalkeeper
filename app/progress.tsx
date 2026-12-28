import { useState } from "react";
import Icon from "./icons";
import { iso, monday, shift, type Goal, type Step } from "./model";

const short = (d:Date) => d.toLocaleDateString("en-US",{month:"short",day:"numeric"});
const countLabel = (n:number) => n+" step"+(n===1?"":"s");

export default function Progress({goals,steps,selected}: {goals:Goal[];steps:Step[];selected:string}) {
  const [weeks,setWeeks]=useState(12);
  const [picked,setPicked]=useState("");
  const today=new Date();
  const start=shift(monday(today),-7*(weeks-1));
  const wins=steps.filter(s=>s.done && s.completed_at && new Date(s.completed_at)>=start)
    .map(s=>({...s,when:new Date(s.completed_at!)}))
    .sort((a,b)=>b.when.getTime()-a.when.getTime());
  const counts=new Map<string,number>();
  for(const win of wins) {
    const day=iso(win.when);
    counts.set(day,(counts.get(day)??0)+1);
  }
  const days=Array.from({length:weeks*7},(_,i)=>shift(start,i));
  const totals=Array.from({length:weeks},(_,w)=>days.slice(w*7,w*7+7)
    .reduce((sum,d)=>sum+(counts.get(iso(d))??0),0));
  const max=Math.max(...totals,1);
  const milestones=wins.filter(w=>w.level!=="daily").length;
  const recent=wins.filter(w=>!picked||iso(w.when)===picked);
  const current=goals.find(g=>g.id===selected);

  return <section className="stats">
    <div className="row flex-wrap">
      <h1>Progress</h1>
      <div className="flex gap-4">{[4,12,26].map(w=><button key={w} aria-pressed={weeks===w}
        onClick={()=>{setWeeks(w);setPicked("");}}>{w} wk</button>)}</div>
    </div>
    <p>{current?.title ?? "All goals"} · {short(start)} – {short(today)}</p>
    <div className="metrics grid grid-cols-3 gap-3">
      {[[wins.length-milestones,"daily tasks"],[milestones,"milestones"],[counts.size,"active days"]].map(([n,t])=>
        <div key={t}><strong>{n}</strong><small>{t}</small></div>)}
    </div>
    <p>{wins.length===0 ? "Check off a step to see your first square light up." :
      totals.at(-1) ? "You finished "+countLabel(totals.at(-1)!)+" this week." :
      "Your last win was on "+short(wins[0].when)+". Pick up where you left off."}</p>
    <div className="charts">
      <figure>
        <figcaption>Days you showed up</figcaption>
        <div className="heat" style={{gridTemplateColumns:"repeat("+weeks+",minmax(0,1fr))"}}>
          {days.map(d=>{
            const n=counts.get(iso(d))??0;
            const label=short(d)+" · "+countLabel(n);
            return <button key={iso(d)} disabled={iso(d)>iso(today)} aria-label={label} title={label}
              aria-pressed={picked===iso(d)} data-count={Math.min(4,n)}
              onClick={()=>setPicked(picked===iso(d)?"":iso(d))}/>;
          })}
        </div>
        <div className="row mt-3"><small>{short(start)}</small>
          <small className="flex items-center gap-1">less {[0,1,2,3,4].map(n=><i key={n} data-count={n}/>)} more</small>
        </div>
      </figure>
      <figure>
        <figcaption>Steps per week</figcaption>
        <div className="bars">{totals.map((n,i)=>{
          const label="Week of "+short(days[i*7])+" · "+countLabel(n);
          return <div key={i} role="img" title={label} aria-label={label}>
            {weeks<=12 && n>0 && <small>{n}</small>}
            <i style={{height:(n/max)*80+"%"}}/>
          </div>;
        })}</div>
        <div className="row mt-3"><small>{short(start)}</small><small>This week</small></div>
      </figure>
    </div>
    <div className="row mt-10"><h3>{picked ? "Wins · "+short(new Date(picked+"T12:00")) : "Recent wins"}</h3>
      {picked && <button className="link" onClick={()=>setPicked("")}>show all days</button>}</div>
    {!recent.length && <p>{picked?"No steps recorded that day.":"Your completed steps will appear here."}</p>}
    {recent.slice(0,picked ? recent.length : 6).map(w=><div className="win row" key={w.id}>
      <div><span className="link"><Icon name="check"/></span>{w.title}<small className="block">{goals.find(g=>g.id===w.goal_id)?.title} · {w.level}</small></div>
      <small>{short(w.when)}</small>
    </div>)}
  </section>;
}
