"use client";
import { useActionState } from "react";
import { signOut, type AuthState } from "@/app/auth/actions";

export function SignOut() {
  const [state, action, pending] = useActionState(signOut, {} as AuthState);
  return <form action={action}><button type="submit" className="button-secondary" disabled={pending}>{pending ? "Signing out…" : "Sign out"}</button>{state.error && <p role="alert" className="error mt-2">{state.error}</p>}</form>;
}
