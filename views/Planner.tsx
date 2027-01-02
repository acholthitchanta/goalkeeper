import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import Cover from "@/components/Cover";
import DayNotes from "@/components/DayNotes";
import EditDialog from "@/components/EditDialog";
import Progress from "@/components/Progress";
import Footer from "@/components/Footer";
import Image from "next/image";
import Icon from "@/components/Icon";
import Settings, { type Accent } from "@/components/Settings";
import { iso, monday, shift, period, type Goal, type Step, type Editor, type Level } from "@/lib/model";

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

// Click the minutes to edit them in place. Enter or clicking away saves, Escape cancels.
// Values outside 1–1440 (the database limit) are ignored and the old value stays.
const MAX_MINUTES = 1440;
function Minutes({step,save}:{step:Step;save:(minutes:number)=>void}) {
  const [editing,setEditing] = useState(false);
  const cancelled = useRef(false);
  if (!editing) return <button className="minutes" title="Edit estimated minutes"
    onClick={()=>{cancelled.current=false;setEditing(true);}}>{step.minutes ? step.minutes+" min" : "– min"}</button>;
  return <input className="minutes" type="number" inputMode="numeric" min={1} max={MAX_MINUTES} step={1} autoFocus
    aria-label={"Estimated minutes for "+step.title} defaultValue={step.minutes ?? ""} onFocus={e=>e.target.select()}
    onKeyDown={e=>{
      if (e.key==="Enter") e.currentTarget.blur();
      if (e.key==="Escape") {cancelled.current=true;setEditing(false);}
    }}
    onBlur={e=>{
      setEditing(false);
      const n = Number(e.target.value);
      if (cancelled.current || !Number.isInteger(n) || n<1 || n>MAX_MINUTES || n===step.minutes) return;
      save(n);
    }}/>;
}

export default function Planner({session,client}:{session:Session;client:SupabaseClient}) {
  const [view,setView] = useState<typeof tabs[number]>("home");
  const [goals,setGoals] = useState<Goal[]>([]);
  const [steps,setSteps] = useState<Step[]>([]);
  const [selected,setSelected] = useState("");
  const [date,setDate] = useState(()=>new Date());
  const [editor,setEditor] = useState<Editor>();
  const [light,setLight] = useState(false);
  const [accent,setAccent] = useState<Accent>("blue");
  const [ready,setReady] = useState(false);
  const [notice,setNotice] = useState("");

  const load = useCallback(async (message="")=>{
    try {
      const [g,s] = await Promise.all([
        client.from("goals").select("*").order("position").order("created_at"),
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
  // Each tab opens at the top of the page instead of keeping the previous tab's scroll position.
  useEffect(()=>{ window.scrollTo(0,0); },[view]);

  // Optimistic updates: the change shows immediately and saves in the background. If the save fails, the step
  // goes back to how it was. Each step's latest request wins, so a slow reply to an earlier click can't undo a later one.
  const [latest] = useState(()=>new Map<string,number>()); // step id -> number of its newest request
  async function update(s:Step,changes:Partial<Step>) {
    const request = (latest.get(s.id) ?? 0)+1;
    latest.set(s.id,request);
    const put = (row:Step)=>setSteps(all=>all.map(item=>item.id===s.id ? row : item));
    put({...s,...changes});
    const {data,error} = await client.from("steps").update(changes).eq("id",s.id).select("*").single();
    if (latest.get(s.id)!==request) return;
    if (error) { put(s); return setNotice(error.message); }
    put(data as Step); // the database's copy, with the exact completed_at
  }
  // completed_at is set by the database; a local timestamp stands in until the save returns, so Progress updates right away.
  const complete = (s:Step)=>update(s,{done:!s.done, completed_at:!s.done ? new Date().toISOString() : null});
  const setMinutes = (s:Step,minutes:number)=>update(s,{minutes});

  // Reordering shows right away; positions are saved as 0, 1, 2… for the goals whose place changed.
  // If a save fails, the goals reload so the board matches the database again.
  async function saveGoalOrder(order:Goal[]) {
    setGoals(order.map((g,i)=>({...g,position:i})));
    const changed = order.flatMap((g,i)=>g.position===i ? [] : [{id:g.id,position:i}]);
    const results = await Promise.all(changed.map(g=>client.from("goals").update({position:g.position}).eq("id",g.id)));
    const failed = results.find(r=>r.error);
    if (failed) void load(failed.error!.message);
  }
  // Steps save through update(), so each one shows at once and goes back on its own if its save fails.
  const saveStepOrder = (order:Step[])=>order.forEach((s,i)=>{ if (s.position!==i) void update(s,{position:i}); });

  // Drag to reorder: goal cards on the home page, and the task lists in the daily, weekly and monthly views.
  // While dragging, the list previews the new order (by id); letting go saves it, and Escape or dropping
  // outside the list puts it back. One drag at a time, so a single state covers every list.
  // over is the item last swapped with: entering its child elements again mustn't swap straight back.
  const [drag,setDrag] = useState<{list:string;id:string;order:string[];over?:string}>();
  function sortable<T extends {id:string}>(list:string, items:T[], save:(order:T[])=>void) {
    const active = drag?.list===list ? drag : undefined;
    const byId = new Map(items.map(i=>[i.id,i]));
    const shown = active ? active.order.flatMap(id=>byId.get(id) ?? []) : items;
    const accept = (e:DragEvent)=>{ if (active) { e.preventDefault(); e.dataTransfer.dropEffect="move"; } };
    return {shown,
      // On the list itself, so letting go in a gap between items still counts as a drop.
      area: {onDragOver:accept, onDrop:(e:DragEvent)=>e.preventDefault()},
      item: (it:T, className:string, name:string)=>({draggable:true, className:className+(active?.id===it.id ? " dragging" : ""),
        onDragStart:(e:DragEvent)=>{
          e.stopPropagation(); e.dataTransfer.effectAllowed="move"; e.dataTransfer.setData("text/plain",name);
          setDrag({list,id:it.id,order:items.map(i=>i.id)});
        },
        onDragEnter:()=>{
          if (!active || active.over===it.id) return;
          if (active.id===it.id) return setDrag({...active,over:undefined});
          const order = active.order.filter(id=>id!==active.id);
          const to = active.order.indexOf(it.id);
          if (to<0) return;
          order.splice(to,0,active.id);
          setDrag({...active,order,over:it.id});
        },
        onDragOver:accept,
        onDragEnd:(e:DragEvent)=>{
          if (active && e.dataTransfer.dropEffect!=="none") save(shown);
          setDrag(undefined);
        }})};
  }
  // Steps someone has dragged come first, in their saved order; the rest keep date order after them.
  const ordered = (list:Step[])=>[...list].sort((a,b)=>(a.position ?? Infinity)-(b.position ?? Infinity) || 0);
  const focus = goals.find(g=>g.id===selected) ?? goals[0];
  const addGoal = <button className="link" onClick={()=>setEditor({kind:"goal"})}><Icon name="plus"/>add a goal</button>;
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
  // Home page summary of what's planned for the current day, week and month.
  function overview(level:Level) {
    const items = ordered(steps.filter(s=>s.level===level && period(new Date(s.scheduled+"T12:00"),level)===period(today,level)));
    const done = items.filter(s=>s.done).length;
    const heading = level==="daily" ? "Today" : level==="weekly" ? "This week" : "This month";
    const when = level==="daily" ? format(today,{weekday:"long",month:"short",day:"numeric"})
      : level==="weekly" ? [monday(today),shift(monday(today),6)].map(d=>format(d,{month:"short",day:"numeric"})).join(" – ")
      : format(today,{month:"long",year:"numeric"});
    const open = (d:Date)=>{setDate(d);setSelected("");setView(level);};
    // Same saved order as the matching daily, weekly or monthly view.
    const sort = sortable("home:"+level,items,saveStepOrder);
    return <section key={level}>
      <small className="block">{when}</small>
      <div className="row"><h2 className="title"><button className="heading-link" onClick={()=>open(today)}>{heading}<Icon name="arrowUpRight" place="after"/></button></h2><small>{done} of {items.length} done</small></div>
      <div className="progress overview-bar"><div><span style={{width:(items.length ? done/items.length*100 : 0)+"%"}}/></div></div>
      <div {...sort.area}>{sort.shown.map(s=>{
        const goal=goals.find(g=>g.id===s.goal_id);
        return <div key={s.id} {...sort.item(s,"overview-item",s.title)}>
          <input type="checkbox" aria-label={"Complete "+s.title} checked={s.done} onChange={()=>complete(s)}/>
          {/* Clicking the text checks the step off (or back on), same as the checkbox. */}
          <button title={s.done?"Mark not done":"Mark done"} onClick={()=>complete(s)}>
            <span className={s.done?"line-through muted":""}>{s.title}</span>
            {goal && <small className="block">{goal.title}</small>}
          </button>
          {level==="daily" ? <Minutes step={s} save={minutes=>setMinutes(s,minutes)}/> : <span/>}
        </div>;
      })}</div>
      {!items.length && <p>Nothing planned yet.</p>}
    </section>;
  }

  const board = sortable("goals",goals,saveGoalOrder);
  const home = <>
    <div className="home-head"><h1>My {today.getFullYear()} Plan</h1>
      <div className="home-actions flex flex-wrap items-center gap-x-6 gap-y-2">{addGoal}
        {!!goals.length && <button className="link" onClick={()=>{setDate(new Date());setEditor({kind:"adjust",goal:goals[0]});}}>
          <Icon name="refresh"/>adjust my plan</button>}
      </div>
      <p className="home-intro">Goals that I want to achieve this year!</p>
    </div>
    <div className="board grid lg:grid-cols-2 gap-x-10 gap-y-8 mt-10" {...board.area}>
      {board.shown.map(g=>{
        const open = steps.filter(s=>s.goal_id===g.id && !s.done);
        const next = open.find(s=>s.level==="daily") ?? open[0];
        const edit = ()=>setEditor({kind:"goal",goal:g});
        return <article key={g.id} {...board.item(g,"card",g.title)}>
          <button className="card-edit" aria-label={"Edit "+g.title} title="Edit goal" onClick={edit}><Icon name="pencil" place="solo"/></button>
          <button className="card-cover" aria-label={"Edit "+g.title} onClick={edit}>
            {/* The saved index, so a placeholder cover keeps its art while the card is dragged around. */}
            <Cover key={g.photo ?? "blank"} client={client} path={g.photo} index={goals.indexOf(g)}/>
          </button>
          <div className="card-body">
            <button className="title" onClick={edit}>{g.title}</button>
            {(g.meaning || g.motivation) && <p className="meaning">{[g.motivation, g.meaning].filter(Boolean).join("\n\n")}</p>}
            {progress(g)}
            {next && <button className="card-next" title="Next small step" onClick={()=>{
              setSelected(g.id); setDate(new Date(next.scheduled+"T12:00"));setView(next.level);
            }}>next: {next.title}</button>}
            <div className="card-actions">
              <button className="link" onClick={()=>{setDate(new Date());setEditor({kind:"step",level:"daily",goal:g});}}><Icon name="plus"/>add a task</button>
              <button className="link" onClick={()=>{setDate(new Date());setEditor({kind:"plan",goal:g});}}><Icon name="sparkles"/>break down</button>
            </div>
          </div>
        </article>;
      })}
    </div>
    {!goals.length && <div className="empty">
      <h2>What would you like to make time for?</h2>
      <p>Add your first goal, a photo that inspires you, and a note about what it means to you.</p>
      <button className="primary mt-5" onClick={()=>setEditor({kind:"goal"})}>start my board</button>
    </div>}
    {!!goals.length && <>
      <div className="row next mt-14"></div>
      <div className="overview">{(["daily","weekly","monthly"] as const).map(overview)}</div>
    </>}
  </>;

  function planner(level:Level | "progress") {
    const sidebar = <aside>
      <div className="row"><h2>Your goals</h2><button className="link" onClick={()=>setSelected("")}>all</button></div>
      {goals.map(g=><button key={g.id} className="side" aria-pressed={selected===g.id}
        onClick={()=>setSelected(selected===g.id?"":g.id)}>
        <Cover key={g.photo ?? "blank"} client={client} path={g.photo} index={goals.indexOf(g)}/>
        <span className="side-text">
          <span className="title block">{g.title}</span><span className="block muted mt-2">{g.meaning || g.motivation}</span>
          {progress(g)}
        </span>
      </button>)}
      <div className="mt-5">{addGoal}</div>
    </aside>;
    if(level==="progress") return <div className="planner">{sidebar}
      <Progress goals={goals} steps={steps.filter(s=>!selected||selected===s.goal_id)} selected={selected}/>
    </div>;
    const list=ordered(steps.filter(s=>s.level===level && (!selected || selected===s.goal_id)
      && period(new Date(s.scheduled+"T12:00"),level)===period(date,level)));
    // Keyed by view and period, so a drag can't carry over to another day's list.
    const sort=sortable(level+":"+period(date,level),list,saveStepOrder);
    const title=level==="daily" ? format(date,{weekday:"long",month:"long",day:"numeric"})
      : level==="monthly" ? format(date,{month:"long",year:"numeric"})
      : [start,week[6]].map(d=>format(d,{month:"short",day:"numeric"})).join(" – ");
    return <div className="planner">
      {sidebar}
      <section>
        <div className={"row view-head "+level}><h1>{title}</h1>
          <div className="flex gap-4 items-center"><button aria-label="Previous" onClick={()=>navigate(-1)}><Icon name="chevronLeft" size={18} place="solo"/></button>
            <button onClick={()=>setDate(new Date())}>{level==="daily" ? "today" : level==="weekly" ? "this week" : "this month"}</button><button aria-label="Next" onClick={()=>navigate(1)}><Icon name="chevronRight" size={18} place="solo"/></button>
          </div>
        </div>
        <p>{list.filter(s=>s.done).length} of {list.length} complete</p>
        {level==="daily" && <div className="grid grid-cols-7 gap-2 my-8">
          {week.map(d=><button className="day" aria-pressed={iso(date)===iso(d)} key={iso(d)} onClick={()=>setDate(d)}>
            <small>{format(d,{weekday:"short"}).toLowerCase()}</small>{d.getDate()}</button>)}
        </div>}
        <div className={level==="daily" ? "daily-layout mt-8" : "mt-8"}><div>
        <div className="row"><h3>{level} {level==="daily"?"tasks":"goals"}</h3>
          {focus && selected && <button className="link" onClick={()=>setEditor({kind:"plan",goal:focus})}><Icon name="sparkles"/>break down goal</button>}</div>
        <div {...sort.area}>{sort.shown.map(s=>{
          const goal=goals.find(g=>g.id===s.goal_id);
          if (!goal) return null;
          const parent=steps.find(p=>p.id===s.parent_id);
          return <div key={s.id} {...sort.item(s,"task",s.title)}>
            <input type="checkbox" aria-label={"Complete "+s.title} checked={s.done} onChange={()=>complete(s)}/>
            {/* Clicking the text checks the step off (or back on); the pencil opens the editor. */}
            <button title={s.done?"Mark not done":"Mark done"} onClick={()=>complete(s)}>
              <span className={s.done?"line-through muted":""}>{s.title}</span>
              <small className="block">{goal.title}{parent && " / "+parent.title}</small>
            </button>
            <button className="task-edit" aria-label={"Edit "+s.title} title="Edit" onClick={()=>setEditor({kind:"step",goal,level,step:s})}>
              <Icon name="pencil" place="solo"/></button>
            {level==="daily" ? <Minutes step={s} save={minutes=>setMinutes(s,minutes)}/> :
              <button className="link" onClick={()=>setEditor({kind:"step",goal,parent:s,level:level==="monthly"?"weekly":"daily"})}>
                <Icon name="plus"/>{level==="monthly"?"week":"task"}</button>}
          </div>;
        })}</div>
        {focus ? <button className="mt-6 link" onClick={()=>setEditor({kind:"step",goal:focus,level})}>
          <Icon name="plus"/>add {level==="daily"?"a task":"a goal"}</button> : <p>Add a big goal to start planning.</p>}
        </div>
        {level==="daily" && <DayNotes key={iso(date)} client={client} owner={session.user.id} day={iso(date)}/>}
        </div>
      </section>
    </div>;
  }
  return <div className={light?"shell light":"shell"} data-accent={accent}>
    <header className="site-header">
      <button className="brand" aria-label="GoalKeeper home" onClick={()=>setView("home")}>
        <Image src="/logo.png" alt="" width={34} height={34} priority/>
      </button>
      <nav className="flex gap-4 sm:gap-8">{tabs.map(tab=><button key={tab} aria-current={view===tab?"page":undefined}
        onClick={()=>setView(tab)}>{tab}</button>)}</nav>
      <Settings light={light} setLight={setLight} accent={accent} setAccent={setAccent}/>
    </header>
    <main>
      {notice && <p role="status" className="mb-6">{notice} <button className="link" onClick={()=>load()}>refresh</button></p>}
      {ready ? view==="home" ? home : planner(view) : !notice && "Loading your goals…"}
    </main>
    <Footer action={<button onClick={async()=>{const {error}=await client.auth.signOut({scope:"local"});if(error)setNotice(error.message);}}>sign out</button>}/>
    {editor && <EditDialog client={client} session={session} editor={editor} date={date} goals={goals} steps={steps}
      close={()=>setEditor(undefined)} saved={message=>{setEditor(undefined);void load(message);}}/>}
  </div>;
}
