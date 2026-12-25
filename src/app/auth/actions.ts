"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { readAuthSettings } from "@/lib/supabase/auth-settings.mjs";
import { getAppUrl } from "@/lib/env";

export type AuthState = { error?: string; message?: string };
const credentials = z.object({
  email: z.email("Enter a valid email address.").max(254),
  password: z.string().min(1, "Enter your password.").max(128),
});

export async function authenticate(mode: "login" | "signup", _state: AuthState, form: FormData): Promise<AuthState> {
  if (!getSupabaseConfig()) return { error: "Sign-in isn’t configured yet." };
  const result = credentials.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!result.success) return { error: result.error.issues[0].message };
  if (mode === "signup" && result.data.password.length < 8) return { error: "Use a password with at least 8 characters." };

  try {
    const supabase = await createClient();
    if (mode === "signup") {
      const name = z.string().trim().min(1).max(80).safeParse(form.get("name"));
      if (!name.success) return { error: "Enter your name (up to 80 characters)." };
      const { data, error } = await supabase.auth.signUp({
        ...result.data,
        options: { data: { full_name: name.data }, emailRedirectTo: `${getAppUrl()}/auth/callback` },
      });
      if (error?.code === "email_address_not_authorized") return { error: "Email delivery is currently limited to project team members. Ask the app owner to enable email delivery for your address." };
      if (error?.code === "over_email_send_rate_limit") return { error: "Too many confirmation emails have been requested. Check your inbox or try again later." };
      if (error) return { error: "We couldn’t create your account. Try again, or sign in if you already have one." };
      if (!data.session) return { message: "Check your inbox and open the confirmation link in this browser to finish signing up." };
    } else {
      const { error } = await supabase.auth.signInWithPassword(result.data);
      if (error) return { error: "We couldn’t sign you in. Check your email and password, and confirm your email first." };
    }
  } catch {
    return { error: "Unable to reach the sign-in service. Please try again shortly." };
  }
  redirect("/dashboard");
}

export async function signInWithGoogle(): Promise<AuthState> {
  const config = getSupabaseConfig();
  if (!config) return { error: "Sign-in isn’t configured yet." };
  let destination: string;
  try {
    // The SDK creates an OAuth URL even when the provider is disabled.
    const settings = await readAuthSettings(config);
    if (!settings.google) {
      return { error: "Google sign-in is unavailable right now. Please use email instead." };
    }
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${getAppUrl()}/auth/callback` },
    });
    if (error || !data.url) return { error: "Google sign-in is unavailable right now. Please use email instead." };
    destination = data.url;
  } catch {
    return { error: "Unable to start Google sign-in. Please try again." };
  }
  redirect(destination);
}

export async function signOut(): Promise<AuthState> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) return { error: "Couldn’t sign out. Please try again." };
  } catch {
    return { error: "Couldn’t reach Supabase. Please try again." };
  }
  redirect("/login");
}
