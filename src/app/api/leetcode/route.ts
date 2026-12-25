import { apiError, ApiError, authenticateRequest, json, readJson } from "@/lib/api";
import { createLogInput, logColumns } from "@/lib/leetcode";
import { validatePracticeDate } from "@/lib/leetcode-server";

export async function POST(request: Request) {
  try {
    const { supabase, user } = await authenticateRequest(request);
    const input = createLogInput.parse(await readJson(request));
    await validatePracticeDate(supabase, user.id, input.practiced_on);
    const { data, error } = await supabase.from("leetcode_logs").insert({ ...input, user_id: user.id }).select(logColumns).single();
    if (error?.code === "23505") {
      // Keep the draft's ID on retry so an ambiguous network failure cannot duplicate a session.
      const existing = await supabase.from("leetcode_logs").select(logColumns).eq("id", input.id).eq("user_id", user.id).maybeSingle();
      if (existing.error) throw new ApiError(503, "Couldn’t check whether this session was saved. Refresh before retrying.");
      const existingLog = existing.data;
      if (existingLog && (Object.keys(input) as (keyof typeof input)[]).every((key) => existingLog[key] === input[key])) return json({ log: existingLog });
      throw new ApiError(409, "This session was already saved with different details. Refresh to review it before making changes.");
    }
    if (error || !data) throw new ApiError(503, "Couldn’t save this session. Check your connection and try again.");
    return json({ log: data }, 201);
  } catch (error) { return apiError(error, "Couldn’t save this session. Refresh to check your history before retrying."); }
}
