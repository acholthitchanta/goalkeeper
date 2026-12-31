import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

const MAX_LENGTH = 10000; // matches the check on public.days.notes
const DELAY = 700; // ms of no typing before a save

// Reads and writes run one at a time, in order, so reopening a day always sees the save made when you left it.
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(task: () => PromiseLike<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.catch(() => {});
  return next;
}

// Notes for one day. Render with key={day} so switching days starts fresh; unsaved text is saved on the way out.
export default function DayNotes({client, owner, day}: {client: SupabaseClient; owner: string; day: string}) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"loading" | "unavailable" | "idle" | "saving" | "saved" | "error">("loading");
  const saved = useRef("");
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  async function save(value: string) {
    pending.current = null;
    if (value === saved.current) return;
    setStatus("saving");
    const {error} = await enqueue(() => client.from("days")
      .upsert({owner, day, notes: value, updated_at: new Date().toISOString()}, {onConflict: "owner,day"}));
    if (error) { setStatus("error"); return; }
    saved.current = value;
    if (pending.current === null) setStatus("saved");
  }
  function flush() {
    clearTimeout(timer.current);
    if (pending.current !== null) void save(pending.current);
  }

  useEffect(() => {
    let active = true;
    void enqueue(() => client.from("days").select("notes").eq("day", day).maybeSingle()).then(({data, error}) => {
      if (!active) return;
      // Keep the box locked so typing can't overwrite notes we couldn't read.
      if (error) { setStatus("unavailable"); return; }
      saved.current = data?.notes ?? "";
      setText(saved.current);
      setStatus("idle");
    });
    return () => { active = false; flush(); };
    // flush only reads refs, so it doesn't need to be a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, day]);

  return <div className="day-notes">
    <div className="row"><h3>notes</h3>
      <small aria-live="polite">{status === "saving" ? "saving…" : status === "saved" ? "saved" : status === "error" ? "couldn't save" : status === "unavailable" ? "couldn't load notes" : ""}</small>
    </div>
    <textarea aria-label="Notes for this day" placeholder={status === "loading" ? "Loading…" : "Anything to remember today?"}
      disabled={status === "loading" || status === "unavailable"} maxLength={MAX_LENGTH} value={text}
      onChange={e => {
        setText(e.target.value);
        pending.current = e.target.value;
        clearTimeout(timer.current);
        timer.current = setTimeout(flush, DELAY);
      }}
      onBlur={flush}/>
  </div>;
}
