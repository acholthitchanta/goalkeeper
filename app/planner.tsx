import { useCallback, useEffect, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import Cover from "./cover";
import EditDialog from "./editor";
import Progress from "./progress";
import { iso, monday, shift, period, type Goal, type Step, type Editor, type Level } from "./model";

const tabs = ["home","daily","weekly","monthly","progress"] as const;
// A year of tasks can exceed the default PostgREST response limit.
async function fetchSteps(client: SupabaseClient) {
  const rows: Step[] = [];
  const size = 500;
  for (;;) {
    const {data,error} = await client.from("steps").select("*")
      .order("scheduled").order("created_at").order("id").range(rows.length, rows.length+size-1);
    if (error) return {data:rows,error};
    rows.push(...data as Step[]);
    if (data.length < size) return {data:rows,error:null};
  }
}
const format = (d:Date,options:Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-US",options);

export default function Planner({session,client}:{session:Session;client:SupabaseClient}) {
  const [view,setView] = useState<typeof tabs[number]>("home");
  const [goals,setGoals] = useState<Goal[]>([]);
  const [steps,setSteps] = useState<Step[]>([]);
  const [selected,setSelected] = useState("");
  const [date,setDate] = useState(()=>new Date());
  const [editor,setEditor] = useState<Editor>();
  const [light,setLight] = useState(false);
  const [ready,setReady] = useState(false);
  const [notice,setNotice] = useState("");

  const load = useCallback(async (message="")=>{
    try {
      const [g,s] = await Promise.all([
        client.from("goals").select("*").order("created_at"),
        fetchSteps(client)
      ]);
      if (g.error || s.error) {
        setNotice(g.error?.message || s.error?.message || "Could not load the planner.");
        return;
      }
      setGoals(g.data as Goal[]);
      setSteps(s.data as Step[]);
      setNotice(message);
      setReady(true);
    } catch {setNotice("Connection interrupted. Try refreshing.");}
  },[client]);
  useEffect(()=>{ void load(); },[load]);

  async function complete(s:Step) {
    const {data,error} = await client.from("steps").update({done:!s.done}).eq("id",s.id).select("*").single();
    if (error) return setNotice(error.message);
    setSteps(all=>all.map(item=>item.id===s.id ? data as Step : item));
  }
  const focus = goals.find(g=>g.id===selected) ?? goals[0];
  const addGoal = <button className="link" onClick={()=>setEditor({kind:"goal"})}>＋ add a goal</button>;
  const today = new Date();
  const start = monday(date);
  const week = Array.from({length:7},(_,i)=>shift(start,i));
  function navigate(n:number) {
    setDate(view==="monthly" ? new Date(date.getFullYear(),date.getMonth()+n,1) : shift(date,n*(view==="weekly"?7:1)));
  }
  function progress(g:Goal) {
    const tasks = steps.filter(s=>s.goal_id===g.id && s.level==="daily");
    const done = tasks.filter(s=>s.done).length;
    return <div className="progress"><div><span style={{width:(tasks.length ? done/tasks.length*100 : 0)+"%"}}/></div>
      <small>{done}/{tasks.length} tasks</small></div>;
  }
  const home = <>
    <div className="row"><h1>{today.getFullYear()} vision board</h1>{addGoal}</div>
    <p>A reminder of what I want to do this year, and why it matters to me.</p>
    <div className="board grid sm:grid-cols-2 lg:grid-cols-4 gap-x-7 gap-y-12 mt-10">
      {goals.map((g,index)=>{
        const open = steps.filter(s=>s.goal_id===g.id && !s.done);
        const next = open.find(s=>s.level==="daily") ?? open[0];
        return <article key={g.id}>
          <button className="w-full" onClick={()=>setEditor({kind:"goal",goal:g})}>
            <Cover key={g.photo ?? "blank"} client={client} path={g.photo} index={index}/>
            <span className="row title">{g.title}<span className="link">↗</span></span>
          </button>
          <p>{g.motivation}</p>
          {g.meaning && <p className="meaning">{g.meaning}</p>}
          {progress(g)}
          <div className="next">
            <h3>Next small step</h3>
            <button onClick={()=>{
              if (!next) return setEditor({kind:"step",level:"daily",goal:g});
              setSelected(g.id); setDate(new Date(next.scheduled+"T12:00"));setView(next.level);
            }}>{next?.title ?? "＋ add a step"}</button>
          </div>
          <button className="link mt-4" onClick={()=>{setDate(new Date());setEditor({kind:"plan",goal:g});}}>✧ break down goal</button>
        </article>;
      })}
    </div>
    {!goals.length && <div className="empty">
      <h2>What would you like to make time for?</h2>
      <p>Add your first goal, a photo that inspires you, and a note about what it means to you.</p>
      <button className="primary mt-5" onClick={()=>setEditor({kind:"goal"})}>start my board</button>
    </div>}
    {!!goals.length && <div className="row next mt-14"><h3>Today · {format(today,{month:"long",day:"numeric"})}</h3>
      <button className="link" onClick={()=>{setDate(today);setSelected("");setView("daily");}}>view daily plan ↗</button></div>}
  </>;

  function planner(level:Level | "progress") {
    const sidebar = <aside>
      <div className="row"><h2>Big goals</h2><button className="link" onClick={()=>setSelected("")}>all</button></div>
      {goals.map(g=><button key={g.id} className="side" aria-pressed={selected===g.id}
        onClick={()=>setSelected(selected===g.id?"":g.id)}>
        <span className="title">{g.title}</span><span className="block muted mt-2">{g.meaning || g.motivation}</span>
        {progress(g)}
      </button>)}
      <div className="mt-5">{addGoal}</div>
    </aside>;
    if(level==="progress") return <div className="planner">{sidebar}
      <Progress goals={goals} steps={steps.filter(s=>!selected||selected===s.goal_id)} selected={selected}/>
    </div>;
    const list=steps.filter(s=>s.level===level && (!selected || selected===s.goal_id)
      && period(new Date(s.scheduled+"T12:00"),level)===period(date,level));
    const title=level==="daily" ? format(date,{weekday:"long",month:"long",day:"numeric"})
      : level==="monthly" ? format(date,{month:"long",year:"numeric"})
      : [start,week[6]].map(d=>format(d,{month:"short",day:"numeric"})).join(" – ");
    return <div className="planner">
      {sidebar}
      <section>
        <div className="row"><h1>{title}</h1>
          <div className="flex gap-4 items-center"><button aria-label="Previous" onClick={()=>navigate(-1)}>←</button>
            <button onClick={()=>setDate(new Date())}>today</button><button aria-label="Next" onClick={()=>navigate(1)}>→</button>
          </div>
        </div>
        <p>{list.filter(s=>s.done).length} of {list.length} complete</p>
        {level==="daily" && <div className="grid grid-cols-7 gap-2 my-8">
          {week.map(d=><button className="day" aria-pressed={iso(date)===iso(d)} key={iso(d)} onClick={()=>setDate(d)}>
            <small>{format(d,{weekday:"short"}).toLowerCase()}</small>{d.getDate()}</button>)}
        </div>}
        <div className="row mt-8"><h3>{level} {level==="daily"?"tasks":"goals"}</h3>
          {focus && selected && <button className="link" onClick={()=>setEditor({kind:"plan",goal:focus})}>✧ break down goal</button>}</div>
        {list.map(s=>{
          const goal=goals.find(g=>g.id===s.goal_id);
          if (!goal) return null;
          const parent=steps.find(p=>p.id===s.parent_id);
          return <div className="task" key={s.id}>
            <input type="checkbox" aria-label={"Complete "+s.title} checked={s.done} onChange={()=>complete(s)}/>
            <button onClick={()=>setEditor({kind:"step",goal,level,step:s})}>
              <span className={s.done?"line-through muted":""}>{s.title}</span>
              <small className="block">{goal.title}{parent && " / "+parent.title}</small>
            </button>
            {level==="daily" ? <small>{s.minutes && s.minutes+" min"}</small> :
              <button className="link" onClick={()=>setEditor({kind:"step",goal,parent:s,level:level==="monthly"?"weekly":"daily"})}>
                ＋ {level==="monthly"?"week":"task"}</button>}
          </div>;
        })}
        {focus ? <button className="mt-6 link" onClick={()=>setEditor({kind:"step",goal:focus,level})}>
          ＋ add {level==="daily"?"a task":"a goal"}</button> : <p>Add a big goal to start planning.</p>}
      </section>
    </div>;
  }
  return <div className={light?"shell light":"shell"}>
    <header className="row">
      <nav className="flex gap-4 sm:gap-8">{tabs.map(tab=><button key={tab} aria-current={view===tab?"page":undefined}
        onClick={()=>setView(tab)}>{tab}</button>)}</nav>
      <div className="flex gap-3 sm:gap-6 items-center">
        <button aria-label="Switch theme" onClick={()=>setLight(!light)}>{light?"☾":"☼"}</button>
        <button className="text-sm" onClick={async()=>{const {error}=await client.auth.signOut({scope:"local"});if(error)setNotice(error.message);}}>sign out</button>
      </div>
    </header>
    <main>
      {notice && <p role="status" className="mb-6">{notice} <button className="link" onClick={()=>load()}>refresh</button></p>}
      {ready ? view==="home" ? home : planner(view) : !notice && "Loading your goals…"}
    </main>
    {editor && <EditDialog client={client} session={session} editor={editor} date={date} goals={goals} steps={steps}
      close={()=>setEditor(undefined)} saved={message=>{setEditor(undefined);void load(message);}}/>}
  </div>;
}
