"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { db } from "@/lib/client";
import Planner from "@/views/Planner";
import Footer from "@/components/Footer";
import Preview from "@/views/Preview";
import Icon from "@/components/Icon";
import Image from "next/image";

export default function Page() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  // The login dialog shows the log in form, the sign-up form, or (after signing up) a page asking to verify the email.
  const [mode, setMode] = useState<"login" | "join" | "verify">("login");
  const [pending, setPending] = useState(""); // the email waiting for verification
  const dialog = useRef<HTMLDialogElement>(null);
  const signedOut = !!db && session === null;
  // Logging in is a modal over a sample home page. It opens on load and can be closed to look around;
  // any action on the sample page opens it again.
  useEffect(() => {
    const box = dialog.current;
    if (!signedOut || !box) return;
    box.showModal();
    return () => box.close();
  }, [signedOut]);

  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((event, current) => {
      setSession(current);
      // Signing out returns to the sample home page with the log in dialog open, from the top and on the log in form.
      if (event === "SIGNED_OUT") {
        setMode("login");
        setMessage("");
        window.scrollTo(0, 0);
      }
      if (event !== "INITIAL_SESSION" || current) return;
      // A cancelled or failed Google login returns with the reason in the URL.
      const returned = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
      const failure = returned.get("error_description");
      if (failure) {
        setMessage(failure);
        window.history.replaceState(null, "", window.location.pathname);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!db) return <><main className="intro">
    <h1>GoalKeeper</h1>
    <p>Connect your Supabase project to get started. Copy .env.example to .env.local, add the project URL and publishable key, then restart Next.js.</p>
    <p>See README.md for database and photo storage setup.</p>
  </main><Footer/></>;

  if (session === undefined) return <main>Opening your planner…</main>;
  if (session) return <Planner key={session.user.id} session={session} client={db} />;

  // A plain submit handler (not a form action) so the fields keep their values when logging in fails.
  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db) return;
    const form = new FormData(event.currentTarget);
    const credentials = { email: String(form.get("email")).trim(), password: String(form.get("password")) };
    if (mode === "join" && credentials.password !== form.get("confirm")) return setMessage("The passwords don't match.");
    setBusy(true);
    setMessage("");
    try {
      const result = mode === "join"
        // The confirmation link returns to the site that sent it (localhost in development), if Supabase allows that URL.
        ? await db.auth.signUp({ ...credentials, options: { emailRedirectTo: window.location.origin } })
        : await db.auth.signInWithPassword(credentials);
      if (result.error) setMessage(result.error.message);
      // No session yet means Supabase wants the email confirmed first.
      else if (!result.data.session) {
        setPending(credentials.email);
        setMode("verify");
      }
    } catch { setMessage("Could not connect to Supabase."); }
    finally { setBusy(false); }
  }
  const switchTo = (next: "login" | "join") => { setMode(next); setMessage(""); };
  async function resend() {
    if (!db) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await db.auth.resend({ type: "signup", email: pending, options: { emailRedirectTo: window.location.origin } });
      setMessage(error ? error.message : "Sent a new link. It can take a minute to arrive.");
    } catch { setMessage("Could not connect to Supabase."); }
    finally { setBusy(false); }
  }
  async function continueWithGoogle() {
    if (!db) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await db.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin }
      });
      if (error) { setMessage(error.message); setBusy(false); }
    } catch { setMessage("Could not connect to Supabase."); setBusy(false); }
  }

  const logIn = () => { if (!dialog.current?.open) dialog.current?.showModal(); };
  return <><Preview logIn={logIn}/>
  <dialog ref={dialog} className="auth" aria-labelledby="auth-title">
    <div className="row"><h1 id="auth-title">{mode === "join" ? "Create an account" : mode === "verify" ? "Almost done!" : "Log in"}</h1>
      <button aria-label="Close" disabled={busy} onClick={() => dialog.current?.close()}><Icon name="close" size={18} place="solo"/></button></div>
    {mode === "verify" ? <>
      <p>We sent a verification link to <strong className="email">{pending}</strong>. Please check your inbox and confirm your email.</p>
      <p>Don&apos;t see it? Check your spam folder, or <button type="button" className="link" disabled={busy} onClick={resend}>send a new link</button>.</p>
      <button className="primary mt-6" disabled={busy} onClick={() => switchTo("login")}>back to log in</button>
    </> : <>
    <p>{mode === "join" ? "Start your GoalKeeper board: your goals, why they matter, and we'll help you break them down so you can actually achieve them."
      : "Welcome to GoalKeeper! Log in to see your board or sign up to get started."}</p>
    {/* Keyed by mode so switching forms starts with empty fields. */}
    <form key={mode} onSubmit={authenticate}>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" minLength={8} required
        autoComplete={mode === "join" ? "new-password" : "current-password"} /></label>
      {mode === "join" && <label>Confirm password<input name="confirm" type="password" minLength={8} required autoComplete="new-password" /></label>}
      <button className="primary" disabled={busy}>{busy ? "working…" : mode === "join" ? "create account" : "log in"}</button>
    </form>
    <p>{mode === "join"
      ? <>Already have an account? <button type="button" className="link" disabled={busy} onClick={() => switchTo("login")}>Log in</button></>
      : <>Don&apos;t have an account? <button type="button" className="link" disabled={busy} onClick={() => switchTo("join")}>Sign up!</button></>}</p>
    <div className="oauth">
      <span>or</span>
      <button type="button" className="google" disabled={busy} onClick={continueWithGoogle}>
        <Image src="/google.svg" alt="" width={18} height={18}/>continue with Google</button>
    </div>
    </>}
    <p role="status">{message}</p>
  </dialog></>;
}
