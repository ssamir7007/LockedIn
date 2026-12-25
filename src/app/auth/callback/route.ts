import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAppUrl } from "@/lib/env";

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code");
  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(`${getAppUrl()}/dashboard`);
    } catch { /* Show a recoverable error without exposing provider details. */ }
  }
  return NextResponse.redirect(`${getAppUrl()}/login?error=callback`);
}
