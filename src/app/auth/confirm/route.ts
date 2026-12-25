import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAppUrl } from "@/lib/env";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const token_hash = params.get("token_hash");
  if (token_hash && params.get("type") === "email") {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.verifyOtp({ token_hash, type: "email" });
      if (!error) return NextResponse.redirect(`${getAppUrl()}/dashboard`);
    } catch { /* Invalid, expired, or unavailable auth service. */ }
  }
  return NextResponse.redirect(`${getAppUrl()}/login?error=confirmation`);
}
