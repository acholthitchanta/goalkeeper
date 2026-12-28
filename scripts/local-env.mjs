import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";

if (existsSync(".env.local")) {
  console.log("Kept existing .env.local. Check that it points to the intended project.");
} else {
  const raw = execFileSync("supabase", ["status", "-o", "json"], {
    encoding: "utf8",
    shell: process.platform === "win32"
  });
  const status = JSON.parse(raw);
  const key = status.PUBLISHABLE_KEY || status.ANON_KEY;
  if (!key || !status.API_URL) throw new Error("Use the manual setup instructions in README.md.");
  writeFileSync(".env.local", [
    "NEXT_PUBLIC_SUPABASE_URL=" + status.API_URL,
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=" + key,
    "OPENAI_MODEL=gpt-5.4-mini",
    "OPENAI_API_KEY=",
    "PLANNER_AI_USER_ID=",
    ""
  ].join("\n"), { flag: "wx", mode: 0o600 });
  console.log("Configured .env.local for local Supabase.");
}
