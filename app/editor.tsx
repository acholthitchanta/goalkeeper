import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import Cover from "./cover";
import { iso, levels, type Editor, type Goal, type Step } from "./model";

export default function EditDialog({editor, client, session, goals, steps, date, close, saved}: {
  editor: Editor; client: SupabaseClient; session: Session; goals: Goal[];
  steps: Step[]; date: Date; close: () => void; saved: (notice?: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [file,setFile] = useState<File>();
  const [remove,setRemove] = useState(false);
  const [draft,setDraft] = useState<Record<string,string | number>>();
  const [goalId,setGoalId] = useState(editor.goal?.id ?? "");
  const [parent,setParent] = useState(editor.kind === "step" ? editor.step?.parent_id ?? editor.parent?.id ?? "" : "");
  const goal = editor.goal;
  const step = editor.kind === "step" ? editor.step : undefined;
  const title = editor.kind === "goal" ? (goal ? "Edit goal" : "Add a goal")
    : editor.kind === "plan" ? "Break down this goal" : (step ? "Edit" : "Add") + " " + editor.level + " step";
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
    const row = {title: String(data.get("title")).trim(), motivation: data.get("motivation"), meaning: data.get("meaning"), photo};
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
      if (!draft) {
        const response = await fetch("/api/plan", {
          method: "POST",
          headers: {"Content-Type":"application/json", Authorization:"Bearer "+session.access_token},
          body: JSON.stringify({goal:editor.goal.title,focus:data.get("focus"),date:iso(date)})
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not generate suggestions.");
        setDraft(result);
        return;
      }
      const ids = levels.map(() => crypto.randomUUID());
      const {error} = await client.from("steps").insert(levels.map((level,index) => ({
        id: ids[index], parent_id: ids[index-1] ?? null, goal_id: editor.goal.id,
        level, scheduled: iso(date), title: String(data.get(level)).trim(),
        minutes: level === "daily" ? Number(data.get("minutes")) : null
      })));
      if (error) throw error;
      saved("Plan added for "+iso(date)+".");
    } catch (err) {
      setError(err && typeof err === "object" && "message" in err ? String(err.message) : "Could not save changes.");
    } finally { setBusy(false); }
  }

  return <dialog ref={ref} onCancel={e=>{e.preventDefault(); if(!busy) close();}} aria-label={title}>
    <div className="row"><h2>{title}</h2><button disabled={busy} aria-label="Close" onClick={close}>×</button></div>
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
          <label>Why do I want this?<textarea name="motivation" defaultValue={goal?.motivation}/></label>
          <label>What does it mean to me?<textarea name="meaning" defaultValue={goal?.meaning}/></label>
        </>}
        {editor.kind === "step" && <>
          <label>Goal<select value={goalId} disabled={!!step} onChange={e=>{setGoalId(e.target.value);setParent("");}}>
            {goals.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}
          </select></label>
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
          {!draft ? <><label>Time available and constraints<textarea maxLength={500} name="focus" placeholder="I have 20 minutes today and an exam on Friday."/></label>
            <small>Generating sends the goal title, date and these notes to OpenAI. You can edit the suggestions before saving.</small></>
            : <>{levels.map(level=><label key={level}>{level}<input name={level} required maxLength={200} defaultValue={draft[level]}/></label>)}
              <label>Minutes today<input name="minutes" type="number" required min={1} max={1440} defaultValue={draft.minutes}/></label>
              <button type="button" onClick={()=>setDraft(undefined)}>revise constraints</button></>}
        </>}
        <p role="alert">{error}</p>
        <div className="flex justify-end items-center gap-6 mt-6"><button type="button" onClick={close}>cancel</button>
          <button className="primary">{busy ? "working…" : editor.kind === "plan" && !draft ? "generate plan" : "save"}</button>
        </div>
      </fieldset>
    </form>
  </dialog>;
}
