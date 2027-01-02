export type Goal = {
  id: string; title: string; motivation: string; meaning: string; photo: string | null;
  position: number; // home page order, lowest first
};
export const levels = ["monthly","weekly","daily"] as const;
export type Level = typeof levels[number];
export type Step = {
  id: string; goal_id: string; parent_id: string | null; level: Level; title: string;
  scheduled: string; minutes: number | null; done: boolean; completed_at: string | null;
  position: number | null; // order within its day/week/month list once dragged; null keeps date order
};
export type Editor =
  | { kind: "goal"; goal?: Goal }
  | { kind: "step"; goal: Goal; level: Level; step?: Step; parent?: Step }
  | { kind: "plan"; goal: Goal }
  // Replans one goal's unfinished weekly goals and daily tasks from this week on.
  | { kind: "adjust"; goal: Goal };

export function iso(date: Date) {
  const digits = (n: number) => String(n).padStart(2,"0");
  return [date.getFullYear(), digits(date.getMonth()+1), digits(date.getDate())].join("-");
}
export function shift(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate()+days);
  return d;
}
export function monday(date: Date) {
  return shift(date, -((date.getDay()+6)%7));
}
export function period(d: Date, level: Level) {
  if (level === "monthly") return iso(d).slice(0,7);
  return iso(level === "weekly" ? monday(d) : d);
}

// A generated breakdown. Steps are in calendar order, with parents (by key) listed before their children.
export type Scope = "weekly" | "monthly" | "yearly" | "open";
export type PlanStep = {
  key: string; level: Level; scheduled: string; parent: string | null; label: string;
  title: string; minutes: number | null;
};
export type Plan = { scope: Scope; deadline?: string; steps: PlanStep[] };
// What a breakdown's daily tasks are grouped under. The database links daily → weekly → monthly,
// so a monthly milestone always holds weekly goals, which hold the daily tasks.
export const groupings = ["monthly","weekly","none"] as const;
export type Grouping = typeof groupings[number];
