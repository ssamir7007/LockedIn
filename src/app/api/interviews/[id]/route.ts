import { z } from "zod";
import { apiError, ApiError, json } from "@/lib/api";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { loadInterview } from "@/lib/interview-server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!getSupabaseConfig()) throw new ApiError(503, "The app isn’t connected to Supabase yet.");
    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) throw new ApiError(401, "Sign in again to load this interview.");
    const id = z.uuid().parse((await params).id);
    return json({ snapshot: await loadInterview(supabase, user.id, id) });
  } catch (error) { return apiError(error, "Couldn’t load this interview. Please try again."); }
}
