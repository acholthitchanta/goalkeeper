"use client";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { db } from "./client";
import Planner from "./planner";

export default function Page() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((_, current) => setSession(current));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!db) return <main className="intro">
    <h1>Vision planner</h1>
    <p>Connect your Supabase project to get started. Copy .env.example to .env.local, add the project URL and publishable key, then restart Next.js.</p>
    <p>See README.md for database and photo storage setup.</p>
  </main>;

  if (session === undefined) return <main>Opening your planner…</main>;
  if (session) return <Planner key={session.user.id} session={session} client={db} />;

  async function authenticate(form: FormData) {
    if (!db) return;
    const credentials = { email: String(form.get("email")).trim(), password: String(form.get("password")) };
    setBusy(true);
    setMessage("");
    try {
      const result = form.get("mode") === "join"
        ? await db.auth.signUp(credentials)
        : await db.auth.signInWithPassword(credentials);
      if (result.error) setMessage(result.error.message);
      else if (!result.data.session) setMessage("Check your email for a confirmation link, then sign in.");
    } catch { setMessage("Could not connect to Supabase."); }
    finally { setBusy(false); }
  }
  return <main className="intro">
    <h1>Vision planner</h1>
    <p>Your goals, why they matter, and the next small step.</p>
    <form action={authenticate}>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" minLength={8} required /></label>
      <div className="flex gap-6 items-center">
        <button className="primary" disabled={busy} name="mode" value="login">sign in</button>
        <button disabled={busy} name="mode" value="join">create account</button>
      </div>
      <p role="status">{message}</p>
    </form>
  </main>;
}
