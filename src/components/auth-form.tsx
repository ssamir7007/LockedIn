"use client";

import Link from "next/link";
import { useActionState } from "react";
import { authenticate, signInWithGoogle, type AuthState } from "@/app/auth/actions";

export function AuthForm({ mode, configured, initialError }: { mode: "login" | "signup"; configured: boolean; initialError?: string }) {
  const [state, action, pending] = useActionState(authenticate.bind(null, mode), {} as AuthState);
  const [googleState, googleAction, googlePending] = useActionState(signInWithGoogle, {} as AuthState);
  const signup = mode === "signup";
  const disabled = !configured || pending || googlePending;

  return <div className="w-full max-w-md">
    <p className="eyebrow mb-4">{signup ? "YOUR NEXT CHAPTER" : "BACK TO YOUR GOALS"}</p>
    <h1 className="text-4xl font-semibold tracking-tight">{signup ? "Make your ambition a plan." : "Welcome back."}</h1>
    <p className="mt-4 leading-relaxed text-zinc-400">{signup ? "Your CS career starts with one focused step. Let’s take it together." : "A little progress today. A lot more possibilities tomorrow."}</p>
    {!configured && <div className="notice mt-6" role="status">Sign-in is unavailable until this app is connected to its Supabase project.</div>}
    {initialError && <p className="error mt-6" role="alert">{initialError}</p>}
    <form action={googleAction} className="mt-8">
      <button className="button-secondary w-full" disabled={disabled} type="submit"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.8 12.2c0-.7-.1-1.5-.2-2.2H12v4.2h5.5a4.8 4.8 0 0 1-2 3.1v2.6h3.3c1.9-1.8 3-4.4 3-7.7ZM12 22c2.7 0 5-.9 6.8-2.4l-3.3-2.6c-.9.6-2.1.9-3.5.9-2.7 0-5-1.8-5.8-4.3H2.8v2.7A10.2 10.2 0 0 0 12 22ZM6.2 13.6A6.1 6.1 0 0 1 6 12c0-.6.1-1.1.2-1.6V7.7H2.8A10 10 0 0 0 2 12c0 1.5.3 3 .8 4.3l3.4-2.7ZM12 6.1c1.5 0 2.8.5 3.8 1.5l2.9-2.8A9.7 9.7 0 0 0 12 2a10.2 10.2 0 0 0-9.2 5.7l3.4 2.7C7 7.9 9.3 6.1 12 6.1Z" /></svg>{googlePending ? "Connecting…" : "Continue with Google"}</button>
      {googleState.error && <p role="alert" className="error mt-3">{googleState.error}</p>}
    </form>
    <div className="my-6 flex items-center gap-4 text-sm text-zinc-500"><span className="h-px flex-1 bg-white/10" />or use your email<span className="h-px flex-1 bg-white/10" /></div>
    <form action={action} className="space-y-5" aria-busy={pending}>
      {signup && <div><label htmlFor="name">Your name</label><input id="name" name="name" autoComplete="name" placeholder="Alex Chen" maxLength={80} required disabled={disabled} /></div>}
      <div><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" placeholder="you@university.edu" maxLength={254} required disabled={disabled} /></div>
      <div><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} placeholder={signup ? "At least 8 characters" : "Your password"} minLength={signup ? 8 : 1} maxLength={128} required disabled={disabled} /></div>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.message && <p className="notice" role="status">{state.message}</p>}
      <button className="button-primary w-full" type="submit" disabled={disabled}>{pending ? "One moment…" : signup ? "Create your account" : "Sign in"}</button>
    </form>
    <p className="mt-7 text-center text-sm text-zinc-400">{signup ? "Already building your future?" : "New here?"} <Link className="font-medium text-lime-300 hover:underline" href={signup ? "/login" : "/signup"}>{signup ? "Sign in" : "Create an account"}</Link></p>
  </div>;
}
