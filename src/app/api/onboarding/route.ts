import { apiError, ApiError, authenticateRequest, json, readJson } from "@/lib/api";
import { dateInTimezone, quizSchema, validateGraduation } from "@/lib/onboarding/schema";

export async function POST(request: Request) {
  try {
    const { supabase, user } = await authenticateRequest(request);
    const quiz = quizSchema.parse(await readJson(request));
    try { validateGraduation(quiz, dateInTimezone(quiz.timezone)); } catch (e) { throw new ApiError(400, (e as Error).message); }
    const { error, data } = await supabase.from("profiles").update(quiz).eq("id", user.id).eq("onboarding_completed", false).select("id").single();
    if (error || !data) throw new ApiError(409, "Couldn’t save your answers. If you already have a roadmap, open your dashboard.");
    return json({ saved: true });
  } catch (error) { return apiError(error); }
}
