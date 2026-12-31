import { useState } from "react";
import Icon from "@/components/Icon";
import { iso, monday, shift, type Goal, type Step } from "@/lib/model";

const short = (d:Date) => d.toLocaleDateString("en-US",{month:"short",day:"numeric"});
const countLabel = (n:number) => n+" step"+(n===1?"":"s");
// 95 -> "1h 35m", 40 -> "40m", 120 -> "2h"
const duration = (minutes:number) => {
  const h=Math.floor(minutes/60), m=minutes%60;
  return h ? h+"h"+(m ? " "+m+"m" : "") : m+"m";
};
// Largest heatmap square in px; smaller screens shrink them, always keeping them square.
const CELL = 20;
// The heatmap always shows this many weeks, paged with its own arrows (independent of the range buttons).
const HEAT_WEEKS = 26;
const MONTH = (d:Date) => d.toLocaleDateString("en-US",{month:"short"});

export default function Progress({goals,steps,selected}: {goals:Goal[];steps:Step[];selected:string}) {
  const [weeks,setWeeks]=useState(12);
  const [picked,setPicked]=useState("");
  const [page,setPage]=useState(0); // 0 ends this week; each step goes HEAT_WEEKS further back
  const today=new Date();
  const start=shift(monday(today),-7*(weeks-1));
  const completed=steps.filter(s=>s.done && s.completed_at)
    .map(s=>({...s,when:new Date(s.completed_at!)}))
    .sort((a,b)=>b.when.getTime()-a.when.getTime());
  const wins=completed.filter(w=>w.when>=start);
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
  // Time spent counts the minutes of completed daily tasks in the range.
  const minutes=wins.reduce((sum,w)=>sum+(w.level==="daily" ? w.minutes ?? 0 : 0),0);
  // A picked heatmap day can fall outside the range buttons' window, so it looks through every completion.
  const recent=picked ? completed.filter(w=>iso(w.when)===picked) : wins;

  // Heatmap window: HEAT_WEEKS Monday-first columns ending with the week `page` pages back.
  const heatStart=shift(monday(today),-7*(HEAT_WEEKS*(page+1)-1));
  const heatDays=Array.from({length:HEAT_WEEKS*7},(_,i)=>shift(heatStart,i));
  const heatEnd=heatDays.at(-1)! > today ? today : heatDays.at(-1)!;
  const heatCounts=new Map<string,number>();
  for(const w of completed) heatCounts.set(iso(w.when),(heatCounts.get(iso(w.when))??0)+1);
  const earliest=completed.at(-1)?.when;
  // Month names sit above the column holding the 1st. The first column gets its month only when no label is close by.
  const months=Array.from({length:HEAT_WEEKS},(_,w)=>{
    const first=heatDays.slice(w*7,w*7+7).find(d=>d.getDate()===1);
    return first ? MONTH(first) : "";
  });
  if(!months.slice(0,3).some(Boolean)) months[0]=MONTH(heatStart);
  const withYear=(d:Date)=>d.toLocaleDateString("en-US",{month:"short",day:"numeric",
    year:d.getFullYear()===today.getFullYear() ? undefined : "numeric"});
  const columns={gridTemplateColumns:"repeat("+HEAT_WEEKS+",minmax(0,"+CELL+"px))"};
  const current=goals.find(g=>g.id===selected);

  return <section className="stats">
    <div className="row flex-wrap">
      <h1>Progress</h1>
      <div className="flex gap-4">{[4,12,26].map(w=><button key={w} aria-pressed={weeks===w}
        onClick={()=>{setWeeks(w);setPicked("");}}>{w} wk</button>)}</div>
    </div>
    <p>{current?.title ?? "All goals"} · {short(start)} – {short(today)}</p>
    <div className="metrics grid grid-cols-2 sm:grid-cols-4 gap-3">
      {[[wins.length-milestones,"daily tasks"],[milestones,"milestones"],[counts.size,"active days"],[duration(minutes),"time spent"]].map(([n,t])=>
        <div key={t}><strong>{n}</strong><small>{t}</small></div>)}
    </div>
    <p>{wins.length===0 ? "Check off a step to see your first square light up." :
      totals.at(-1) ? "You finished "+countLabel(totals.at(-1)!)+" this week." :
      "Your last win was on "+short(wins[0].when)+". Pick up where you left off."}</p>
    <div className="charts">
      <figure>
        <div className="row heat-head">
          <figcaption>Days active</figcaption>
          <div className="flex items-center gap-3">
            <small>{withYear(heatStart)} – {withYear(heatEnd)}</small>
            <button aria-label="Earlier weeks" disabled={!earliest || earliest>=heatStart} onClick={()=>setPage(page+1)}>
              <Icon name="chevronLeft" size={16} place="solo"/></button>
            <button aria-label="Later weeks" disabled={page===0} onClick={()=>setPage(page-1)}>
              <Icon name="chevronRight" size={16} place="solo"/></button>
          </div>
        </div>
        <div className="heat-months" style={columns} aria-hidden>{months.map((m,i)=><small key={i}>{m}</small>)}</div>
        <div className="heat" style={columns}>
          {heatDays.map(d=>{
            const n=heatCounts.get(iso(d))??0;
            const label=short(d)+" · "+countLabel(n);
            return <button key={iso(d)} disabled={iso(d)>iso(today)} aria-label={label} title={label}
              aria-pressed={picked===iso(d)} data-count={Math.min(4,n)}
              onClick={()=>setPicked(picked===iso(d)?"":iso(d))}/>;
          })}
        </div>
        <div className="row mt-3"><span/>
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
    <div className="row mt-10"><h3>{picked ? "Wins · "+short(new Date(picked+"T12:00")) : "Recent activity"}</h3>
      {picked && <button className="link" onClick={()=>setPicked("")}>show all days</button>}</div>
    {!recent.length && <p>{picked?"No steps recorded that day.":"Your completed steps will appear here."}</p>}
    {recent.slice(0,picked ? recent.length : 6).map(w=><div className="win row" key={w.id}>
      <div><span className="link"><Icon name="check"/></span>{w.title}<small className="block">{goals.find(g=>g.id===w.goal_id)?.title} · {w.level}{w.level==="daily" && w.minutes ? " · "+w.minutes+" min" : ""}</small></div>
      <small>{short(w.when)}</small>
    </div>)}
  </section>;
}
