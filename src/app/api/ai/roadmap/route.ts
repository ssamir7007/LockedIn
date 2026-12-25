import { apiError, ApiError, authenticateRequest, json, readJson } from "@/lib/api";
import { quizSchema } from "@/lib/onboarding/schema";
import { generateRoadmap } from "@/lib/roadmap/generate";

export const maxDuration = 120;
export async function POST(request: Request) {
  try {
    const { supabase, user } = await authenticateRequest(request);
    const quiz = quizSchema.parse(await readJson(request));
    const { data: existing, error } = await supabase.from("roadmaps").select("id").eq("user_id", user.id).eq("status", "active").maybeSingle();
    if (error) throw new ApiError(503, "Couldn't check your existing roadmap. Please try again.");
    if (existing) return json({ id: existing.id });
    const { plan, tasks } = await generateRoadmap(supabase, user.id, quiz, request.signal);
    const { data: id, error: saveError } = await supabase.rpc("save_initial_roadmap", { quiz, document: plan, tasks });
    if (saveError || !id) throw new ApiError(503, "Your plan was generated but could not be saved. No partial roadmap was stored. Please try again.");
    return json({ id });
  } catch (error) { return apiError(error); }
}
