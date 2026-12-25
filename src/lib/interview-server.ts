import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "./api";
import { interviewSessionColumns, interviewMessageColumns, interviewSnapshotSchema, type InterviewSnapshot } from "./interview";

export async function loadInterview(supabase: SupabaseClient, userId: string, id: string): Promise<InterviewSnapshot> {
  const [session, messages] = await Promise.all([
    supabase.from("interview_sessions").select(interviewSessionColumns).eq("id", id).eq("user_id", userId).maybeSingle(),
    supabase.from("interview_messages").select(interviewMessageColumns).eq("session_id", id).eq("user_id", userId).order("sequence").limit(11),
  ]);
  if (session.error || messages.error) throw new ApiError(503, "Couldn’t load this interview. Please try again shortly.");
  if (!session.data) throw new ApiError(404, "Interview not found.");
  const result = interviewSnapshotSchema.safeParse({ session: session.data, messages: messages.data });
  if (!result.success) throw new ApiError(409, "This saved interview has an unsupported format. Start a new session.");
  return result.data;
}
export function interviewDatabaseError(error: { code?: string } | null) {
  if (!error) return;
  if (error.code === "P0002") throw new ApiError(404, "Interview not found.");
  if (error.code === "40001") throw new ApiError(409, "This interview changed or another response is still running. Reload the saved session; after an interrupted request, allow up to two minutes before retrying.");
  throw new ApiError(503, "Couldn’t save this interview turn. Reload the saved session before retrying.");
}
