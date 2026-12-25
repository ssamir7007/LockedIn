import { apiError, ApiError, authenticateRequest, json, readJson } from "@/lib/api";
import { createInterviewInput } from "@/lib/interview";

export async function POST(request: Request) {
  try {
    const { supabase, user } = await authenticateRequest(request);
    const input = createInterviewInput.parse(await readJson(request));
    const { data, error } = await supabase.from("interview_sessions").insert({ ...input, user_id: user.id }).select("id").single();
    if (error?.code === "23505") {
      const existing = await supabase.from("interview_sessions").select("id,kind").eq("id", input.id).eq("user_id", user.id).maybeSingle();
      if (!existing.error && existing.data?.kind === input.kind) return json({ id: existing.data.id });
      throw new ApiError(409, "This interview request changed. Reload your sessions before trying again.");
    }
    if (error || !data) throw new ApiError(503, "Couldn’t create an interview. Please try again shortly.");
    return json({ id: data.id }, 201);
  } catch (error) { return apiError(error, "Couldn’t create an interview. Please try again."); }
}
