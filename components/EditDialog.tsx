import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import Cover from "@/components/Cover";
import Icon from "@/components/Icon";
import { iso, monday, period, shift, type Editor, type Goal, type Grouping, type Plan, type Step } from "@/lib/model";

const MAX_DAYS = 366;
const WEEKDAYS = ["mon","tue","wed","thu","fri","sat","sun"];
// Shown in turn while the AI works, so a long wait doesn't look stuck. The last line stays until it finishes.
const STATUS = {
  plan: ["Reading your goal…","Sizing the plan to your deadline…","Setting milestones…","Mapping out the weeks…",
    "Filling in daily tasks…","Balancing the workload…","Almost there, tidying up…"],
  adjust: ["Analyzing your current plan…","Checking what you've already finished…","Working in what changed…",
    "Rescheduling your remaining tasks…","Rebalancing the weeks…","Almost there, tidying up…"]
};
const STATUS_MS = 2500;

export default function EditDialog({editor, client, session, goals, steps, date, close, saved}: {
  editor: Editor; client: SupabaseClient; session: Session; goals: Goal[];
  steps: Step[]; date: Date; close: () => void; saved: (notice?: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [file,setFile] = useState<File>();
  const [remove,setRemove] = useState(false);
  const [draft,setDraft] = useState<Plan>();
  const [goalId,setGoalId] = useState(editor.goal?.id ?? "");
  const [parent,setParent] = useState(editor.kind === "step" ? editor.step?.parent_id ?? editor.parent?.id ?? "" : "");
  const goal = editor.goal;
  const step = editor.kind === "step" ? editor.step : undefined;
  const locked = !!step && steps.some(s => s.parent_id === step.id);
  const title = editor.kind === "goal" ? (goal ? "Edit goal" : "Add a goal")
    : editor.kind === "plan" ? "Break down this goal" : editor.kind === "adjust" ? "Adjust my plan"
    : (step ? "Edit" : "Add") + " " + editor.level + " step";
  // Adjusting replaces the chosen goal's unfinished weekly goals from this week on and daily tasks from today on.
  const mine = steps.filter(s => s.goal_id === goalId);
  const replaced = editor.kind !== "adjust" ? [] : mine.filter(s => !s.done &&
    (s.level === "daily" ? s.scheduled >= iso(date) : s.level === "weekly" && s.scheduled >= iso(monday(date))));
  // Adjusting keeps the current plan's finish date unless it's changed, so the deadline doesn't have to be re-entered.
  const lastPlanned = mine.reduce((last, s) => s.scheduled > last ? s.scheduled : last, "");
  const keepDeadline = lastPlanned >= iso(date) ? lastPlanned : undefined;
  // Index into STATUS while waiting for the AI; -1 when not generating.
  const [phase,setPhase] = useState(-1);
  const generating = phase >= 0;
  useEffect(() => {
    if (!generating) return;
    const last = STATUS[editor.kind === "adjust" ? "adjust" : "plan"].length - 1;
    const timer = setInterval(() => setPhase(p => Math.min(p + 1, last)), STATUS_MS);
    return () => clearInterval(timer);
  }, [generating, editor.kind]);
  // "Break down" without AI: the same task every chosen weekday until an end date.
  const [manual,setManual] = useState(false);
  const [amount,setAmount] = useState(30);
  const [unit,setUnit] = useState<"day" | "week">("day");
  const [weekdays,setWeekdays] = useState([true,true,true,true,true,true,true]); // Monday first
  const [from,setFrom] = useState(""); // blank starts today
  const [until,setUntil] = useState(() => iso(shift(date, 27)));
  // What the daily tasks are grouped under: the AI plan defaults to milestones, a routine to none.
  const [aiGroup,setAiGroup] = useState<Grouping>("monthly");
  const [routineGroup,setRoutineGroup] = useState<Grouping>("none");
  const start = from ? new Date(from+"T12:00") : date;
  const weekOf = (d: string) => period(new Date(d+"T12:00"), "weekly");
  const schedule = (() => {
    const dates: string[] = [];
    for (let d = new Date(start); iso(d) <= until && dates.length <= MAX_DAYS; d = shift(d, 1))
      if (weekdays[(d.getDay()+6)%7]) dates.push(iso(d));
    const count = weekdays.filter(Boolean).length;
    const minutes = unit === "day" ? amount : count ? Math.round(amount / count) : 0;
    const weeks = routineGroup === "none" ? 0 : new Set(dates.map(weekOf)).size;
    const months = routineGroup === "monthly" ? new Set(dates.map(d => d.slice(0,7))).size : 0;
    return {dates, minutes, weeks, months};
  })();
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const groupPicker = (label: string, value: Grouping, set: (g: Grouping) => void) =>
    <label>{label}<select value={value} onChange={e=>set(e.target.value as Grouping)}>
      <option value="monthly">a monthly milestone, with weekly goals</option>
      <option value="weekly">a weekly goal each week</option>
      <option value="none">nothing, daily tasks only</option>
    </select></label>;
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  async function saveGoal(data: FormData) {
    const id = goal?.id ?? crypto.randomUUID();
    const bucket = client.storage.from("goal-photos");
    let photo = remove ? null : goal?.photo ?? null;
    if (file) {
      const extension = new Map([["image/jpeg","jpg"],["image/png","png"],["image/webp","webp"]]).get(file.type);
      if (!extension || file.size > 10485760) throw new Error("Choose a JPEG, PNG or WebP up to 10 MB.");
      photo = [session.user.id,id,crypto.randomUUID()+"."+extension].join("/");
      const {error} = await bucket.upload(photo,file);
      if (error) throw error;
    }
    // One "why" field now. Older goals kept it in motivation, which is cleared once merged.
    const row = {title: String(data.get("title")).trim(), motivation: "", meaning: String(data.get("meaning")).trim(), photo};
    const table = client.from("goals");
    const {error} = await (goal ? table.update(row).eq("id",id) : table.insert({...row,id})).select("id").single();
    if (error) {
      if (file && photo) await bucket.remove([photo]);
      throw error;
    }
    if (goal?.photo && goal.photo !== photo) {
      const old = await bucket.remove([goal.photo]);
      if (old.error) return saved("Saved, but the previous cover could not be removed from Storage.");
    }
    saved();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      if (editor.kind === "goal") return await saveGoal(data);
      if (editor.kind === "step") {
        const row = {goal_id: goalId, parent_id: parent || null, level: editor.level,
          title: String(data.get("title")).trim(), scheduled: data.get("scheduled"),
          minutes: data.get("minutes") ? Number(data.get("minutes")) : null};
        const table = client.from("steps");
        const {error} = await (step ? table.update(row).eq("id",step.id) : table.insert(row)).select("id").single();
        if (error) throw error;
        return saved();
      }
      const target = goals.find(g => g.id === goalId);
      if (!target) throw new Error("Pick a goal.");
      const adjusting = editor.kind === "adjust";
      if (editor.kind === "plan" && manual) {
        const {dates, minutes} = schedule;
        const name = String(data.get("task")).trim();
        if (!dates.length) throw new Error("Pick at least one day before the end date.");
        if (dates.length > MAX_DAYS) throw new Error("Choose an end date within a year.");
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
          throw new Error(unit === "week" && minutes < 1 ? "That's under a minute a day. Add time or pick fewer days." : "Each day needs 1–1440 minutes.");
        // One milestone per month and one weekly goal per week the routine touches, each dated on its first routine day.
        // A week spanning two months stays under the month it starts in. Parents go before children in the insert.
        const monthTitle = String(data.get("monthTitle") ?? "").trim();
        const weekTitle = String(data.get("weekTitle") ?? "").trim();
        const months = new Map<string, string>(), weeks = new Map<string, string>();
        const rows: {id: string; goal_id: string; parent_id: string | null; level: string; title: string;
          scheduled: string; minutes: number | null}[] = [];
        for (const scheduled of dates) {
          const month = scheduled.slice(0,7), week = weekOf(scheduled);
          if (routineGroup === "monthly" && !months.has(month)) {
            months.set(month, crypto.randomUUID());
            rows.push({id: months.get(month)!, goal_id: target.id, parent_id: null, level: "monthly", title: monthTitle, scheduled, minutes: null});
          }
          if (routineGroup !== "none" && !weeks.has(week)) {
            weeks.set(week, crypto.randomUUID());
            rows.push({id: weeks.get(week)!, goal_id: target.id, parent_id: months.get(month) ?? null, level: "weekly",
              title: weekTitle, scheduled, minutes: null});
          }
          rows.push({id: crypto.randomUUID(), goal_id: target.id, parent_id: weeks.get(week) ?? null, level: "daily",
            title: name, scheduled, minutes});
        }
        const {error} = await client.from("steps").insert(rows);
        if (error) throw error;
        const groups = [months.size && plural(months.size, "monthly milestone"), weeks.size && plural(weeks.size, "weekly goal")].filter(Boolean);
        return saved(`Added ${plural(dates.length, "daily task")}${groups.length ? " under "+groups.join(" and ") : ""} to ${target.title}.`);
      }
      if (!draft) {
        // Adjusting keeps the goal's milestones, so the model gets them plus recent progress to build on.
        const adjust = adjusting ? {
          milestones: mine.filter(s => s.level === "monthly" && s.scheduled.slice(0,7) >= iso(date).slice(0,7)).slice(0,12)
            .map(s => ({title: s.title, month: s.scheduled.slice(0,7)})),
          done: mine.filter(s => s.done && s.level !== "monthly").slice(-30).map(s => s.title),
          // The steps being replaced, soonest first (steps arrive sorted by date). Uses the steps already loaded with the page.
          current: replaced.slice(0,150).map(s => ({level: s.level, date: s.scheduled, title: s.title, minutes: s.minutes}))
        } : undefined;
        setPhase(0);
        try {
          const response = await fetch("/api/plan", {
            method: "POST",
            headers: {"Content-Type":"application/json", Authorization:"Bearer "+session.access_token},
            body: JSON.stringify({goal:target.title,focus:data.get("focus"),date:iso(date),
              deadline:data.get("deadline") || undefined, adjust, group: adjusting ? undefined : aiGroup})
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(result.error || "Could not generate suggestions.");
          setDraft(result);
        } finally { setPhase(-1); }
        return;
      }
      // Blank daily tasks are skipped. Parents are listed before children, so one insert keeps the links valid.
      const ids = new Map(draft.steps.map(s => [s.key, crypto.randomUUID()]));
      const rows = draft.steps.flatMap(s => {
        const title = String(data.get(s.key) ?? "").trim();
        if (!title) return [];
        // A new weekly goal joins the goal's existing milestone for that month, if there is one.
        const milestone = adjusting && s.level === "weekly"
          ? mine.find(m => m.level === "monthly" && m.scheduled.slice(0,7) === s.scheduled.slice(0,7))?.id ?? null : null;
        return [{id: ids.get(s.key)!, parent_id: s.parent ? ids.get(s.parent)! : milestone, goal_id: target.id,
          level: s.level, scheduled: s.scheduled, title,
          minutes: s.level === "daily" ? Number(data.get(s.key+":minutes")) : null}];
      });
      const {error} = await client.from("steps").insert(rows);
      if (error) throw error;
      if (!adjusting) return saved("Added "+rows.length+" steps to "+target.title+".");

      // Steps that stay (completed ones, or overdue tasks from earlier this week) but sit under a replaced
      // weekly goal move to the new goal for their week. The database won't delete a step that still has children.
      const replacedIds = new Set(replaced.map(s => s.id));
      const newWeeks = new Map(rows.filter(r => r.level === "weekly").map(r => [weekOf(r.scheduled), r.id]));
      const moves = new Map<string | null, string[]>();
      for (const s of steps) if (s.parent_id && replacedIds.has(s.parent_id) && !replacedIds.has(s.id)) {
        const to = newWeeks.get(weekOf(s.scheduled)) ?? null;
        moves.set(to, [...(moves.get(to) ?? []), s.id]);
      }
      // IDs go in the request URL, so work in batches. Daily tasks are deleted before the weekly goals above them.
      const batches = (ids: string[]) => Array.from({length: Math.ceil(ids.length/100)}, (_, i) => ids.slice(i*100, i*100+100));
      for (const [to, moved] of moves) for (const batch of batches(moved)) {
        const {error} = await client.from("steps").update({parent_id: to}).in("id", batch);
        if (error) throw error;
      }
      const order = [...replaced].sort((a, b) => (a.level === "daily" ? 0 : 1) - (b.level === "daily" ? 0 : 1));
      for (const batch of batches(order.map(s => s.id))) {
        const {error} = await client.from("steps").delete().in("id", batch);
        if (error) throw error;
      }
      saved(`Replaced ${replaced.length} steps with ${rows.length} new ones for ${target.title}.`);
    } catch (err) {
      setError(err && typeof err === "object" && "message" in err ? String(err.message) : "Could not save changes.");
    } finally { setBusy(false); }
  }

  async function removeStep() {
    if (!step) return;
    // Sub-steps reference their parent, so they're deleted in the same statement.
    const ids = [step.id];
    for (let i = 0; i < ids.length; i++) ids.push(...steps.filter(s => s.parent_id === ids[i]).map(s => s.id));
    const extra = ids.length - 1;
    if (!confirm(`Delete "${step.title}"${extra ? ` and the ${extra} step${extra === 1 ? "" : "s"} under it` : ""}? This can't be undone.`)) return;
    setBusy(true);
    setError("");
    const {error} = await client.from("steps").delete().in("id", ids);
    if (error) { setError(error.message); setBusy(false); return; }
    saved(extra ? `Deleted ${ids.length} steps.` : "Step deleted.");
  }

  async function removeGoal() {
    if (!goal || !confirm(`Delete "${goal.title}" and all of its steps? This can't be undone.`)) return;
    setBusy(true);
    setError("");
    try {
      // Steps are removed with the goal by the database (on delete cascade).
      const {error} = await client.from("goals").delete().eq("id",goal.id).select("id").single();
      if (error) throw error;
      if (goal.photo) {
        const old = await client.storage.from("goal-photos").remove([goal.photo]);
        if (old.error) return saved("Goal deleted, but its cover could not be removed from Storage.");
      }
      saved("Deleted "+goal.title+".");
    } catch (err) {
      setError(err && typeof err === "object" && "message" in err ? String(err.message) : "Could not delete the goal.");
      setBusy(false);
    }
  }

  const branch = (parent: string | null): ReactNode => draft?.steps.filter(s => s.parent === parent).map(s =>
    <div key={s.key} className={"plan-step "+s.level}>
      <label>{s.label}
        <span className="flex gap-2">
          <input name={s.key} required={s.level !== "daily"} maxLength={200} defaultValue={s.title}/>
          {s.level === "daily" && <input className="minutes" name={s.key+":minutes"} type="number" required min={1} max={1440}
            defaultValue={s.minutes ?? 20} aria-label={s.label+" minutes"}/>}
        </span>
      </label>
      {branch(s.key)}
    </div>);

  return <dialog ref={ref} onCancel={e=>{e.preventDefault(); if(!busy) close();}} aria-label={title}>
    <div className="row"><h2>{title}</h2><button disabled={busy} aria-label="Close" onClick={close}><Icon name="close" size={18} place="solo"/></button></div>
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        {editor.kind === "goal" && <>
          <Cover client={client} index={goal ? goals.indexOf(goal) : goals.length} path={remove ? null : goal?.photo}
            file={file} key={file ? file.name+file.lastModified+file.size : String(remove)} />
          <label>Cover photo · JPEG, PNG or WebP up to 10 MB
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{
              setFile(e.target.files?.[0]); setRemove(false);
            }} />
          </label>
          {goal?.photo && !file && <button className="link" type="button" onClick={()=>setRemove(!remove)}>
            {remove ? "keep photo" : "remove photo"}</button>}
          <label>What do I want to accomplish?<input name="title" required maxLength={200} defaultValue={goal?.title}/></label>
          <label>Why does this matter to me?<textarea name="meaning"
            defaultValue={[goal?.motivation, goal?.meaning].filter(Boolean).join("\n\n")}/></label>
        </>}
        {editor.kind === "step" && <>
          {/* A step with steps under it stays with its goal: the children's links include the goal, so the database
              would reject the move. Daily tasks (and empty weekly/monthly goals) can move; "Part of" resets to pick a new parent. */}
          <label>Goal<select value={goalId} disabled={locked} onChange={e=>{setGoalId(e.target.value);setParent("");}}>
            {goals.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}
          </select></label>
          {locked && <small className="block">This step has steps under it, so it stays with its goal.</small>}
          {editor.level !== "monthly" && <label>Part of<select value={parent} onChange={e=>setParent(e.target.value)}>
            <option value="">No parent milestone</option>
            {steps.filter(s=>s.goal_id===goalId && s.level===(editor.level==="daily"?"weekly":"monthly"))
              .map(s=><option key={s.id} value={s.id}>{s.title} · {s.scheduled}</option>)}
          </select></label>}
          <label>What’s the next step?<input name="title" required maxLength={200} defaultValue={step?.title}/></label>
          <label>Scheduled date<input type="date" name="scheduled" required defaultValue={step?.scheduled ?? iso(date)}/></label>
          {editor.level==="daily" && <label>Estimated minutes<input type="number" name="minutes" min={1} max={1440} defaultValue={step?.minutes ?? 20}/></label>}
        </>}
        {editor.kind === "plan" && <>
          <p>{editor.goal.title} · {iso(date)}</p>
          <div className="tabs" role="tablist" aria-label="How to break down this goal">
            <button type="button" role="tab" aria-selected={!manual} onClick={()=>setManual(false)}><Icon name="sparkles"/>generate a plan</button>
            <button type="button" role="tab" aria-selected={manual} onClick={()=>setManual(true)}><Icon name="refresh"/>set a routine</button>
          </div>
          {manual ? <>
            <label>Task<input name="task" required maxLength={200} defaultValue={"Work on "+editor.goal.title}/></label>
            <label>Time I want to spend
              <span className="flex gap-2">
                <input type="number" required min={1} max={unit === "day" ? 1440 : 10080} value={amount || ""}
                  onChange={e=>setAmount(Math.round(Number(e.target.value)))} aria-label="Minutes"/>
                <select value={unit} onChange={e=>setUnit(e.target.value as "day" | "week")} aria-label="Per">
                  <option value="day">minutes a day</option><option value="week">minutes a week</option>
                </select>
              </span>
            </label>
            <div className="weekdays" role="group" aria-label="Days">
              {WEEKDAYS.map((d,i)=><button type="button" key={d} aria-pressed={weekdays[i]}
                onClick={()=>setWeekdays(weekdays.map((on,j)=>j===i ? !on : on))}>{d}</button>)}
            </div>
            <span className="flex gap-2">
              <label className="flex-1">Start (optional)<input type="date" min={iso(date)} value={from} onChange={e=>{
                const next = e.target.value;
                setFrom(next);
                // Keep the end date after the new start; push it 4 weeks out if it fell behind.
                if (next && until < next) setUntil(iso(shift(new Date(next+"T12:00"), 27)));
              }}/></label>
              <label className="flex-1">Until<input type="date" required min={iso(start)} max={iso(shift(start, MAX_DAYS-1))} value={until}
                onChange={e=>setUntil(e.target.value)}/></label>
            </span>
            {groupPicker("Group the tasks under", routineGroup, setRoutineGroup)}
            {routineGroup === "monthly" && <label>Monthly milestone
              <input name="monthTitle" required maxLength={200} defaultValue={editor.goal.title}/></label>}
            {routineGroup !== "none" && <label>Weekly goal
              <input name="weekTitle" required maxLength={200} defaultValue={"Keep up my routine"}/></label>}
            <small className="block">{schedule.dates.length && schedule.minutes >= 1
              ? `Adds ${plural(schedule.dates.length, "daily task")} of ${schedule.minutes} min${[
                  schedule.months && plural(schedule.months, "monthly milestone"), schedule.weeks && plural(schedule.weeks, "weekly goal")
                ].filter(Boolean).reduce((s, g, i) => s + (i ? " and " : " under ") + g, "")}, starting ${schedule.dates[0]}.`
              : "Pick days and enough time to make at least one task."}</small>
          </> : !draft ? <><label>Time available and constraints<textarea maxLength={5000} name="focus" placeholder="I have 20 minutes today and an exam on Friday."/></label>
            <label>Finish by (optional)<input type="date" name="deadline" min={iso(date)}/></label>
            {groupPicker("Group daily tasks under", aiGroup, setAiGroup)}
            <small>A finish date sizes the plan: within a week makes it a weekly goal, within a month a monthly goal, later a long-term goal. You can edit the suggestions before saving. [NOTE] I have no money to pay for tokens so you'll have to contact me so your account can use the AI</small></>
            : <>{draft.scope !== "open" && <p>Planned as a {draft.scope === "yearly" ? "long-term" : draft.scope} goal, due {draft.deadline}.</p>}
              {draft.scope === "yearly" && aiGroup === "monthly" && <small>Each month has a milestone. Weekly goals and daily tasks cover the near term; break the goal down again later for the next stretch.</small>}
              <small className="block">Edit anything before saving. Clear a daily task to skip that day. The number is minutes.</small>
              {branch(null)}
              <button type="button" onClick={()=>setDraft(undefined)}>revise constraints</button></>}
        </>}
        {editor.kind === "adjust" && <>
          <label>Goal<select value={goalId} disabled={!!draft} onChange={e=>setGoalId(e.target.value)}>
            {goals.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}
          </select></label>
          {!draft ? <><label>What changed?<textarea maxLength={500} name="focus" placeholder="I fell behind last week and only have 15 minutes on weekdays now."/></label>
            <label>Finish by (optional)<input key={goalId} type="date" name="deadline" min={iso(date)} defaultValue={keepDeadline}/></label>
            <small>Reworks the current plan for this goal: your remaining tasks are kept and rescheduled around what changed. {keepDeadline && "Finish date is taken from your current plan. "}You review the new plan first; saving replaces the {replaced.length} unfinished
              weekly and daily step{replaced.length === 1 ? "" : "s"} from this week on. Completed steps and monthly milestones stay. NOTE I have no money to pay for tokens so you'll have to contact me so your account can use the AI
              </small></>
            : <><small className="block">Edit anything before saving. Clear a daily task to skip that day. The number is minutes.
              Saving replaces {replaced.length} unfinished step{replaced.length === 1 ? "" : "s"}.</small>
              {branch(null)}
              <button type="button" onClick={()=>setDraft(undefined)}>revise constraints</button></>}
        </>}
        {generating && <p role="status" className="muted">{STATUS[editor.kind === "adjust" ? "adjust" : "plan"][phase]}</p>}
        <p role="alert">{error}</p>
        <div className="flex justify-end items-center gap-6 mt-6">
          {editor.kind === "goal" && goal && <button type="button" className="mr-auto danger" onClick={removeGoal}>delete goal</button>}
          {step && <button type="button" className="mr-auto danger" onClick={removeStep}>delete</button>}
          <button type="button" onClick={close}>cancel</button>
          <button className="primary">{generating ? "generating…" : busy ? "working…" : editor.kind === "plan" && manual ? "add tasks"
            : (editor.kind === "plan" || editor.kind === "adjust") && !draft
            ? "generate plan" : editor.kind === "adjust" ? "replace plan" : "save"}</button>
        </div>
      </fieldset>
    </form>
  </dialog>;
}
