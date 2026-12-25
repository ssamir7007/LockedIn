import { apiError, ApiError, authenticateRequest, json, readJson } from "@/lib/api";
import { dateInTimezone, quizSchema } from "@/lib/onboarding/schema";
import { generateRoadmap } from "@/lib/roadmap/generate";
import { adjustmentInput } from "@/lib/task-input";
import { leetcodeProgress } from "@/lib/leetcode";
import { loadLeetcodeLogs } from "@/lib/leetcode-server";

export const maxDuration = 120;
export async function POST(request: Request) {
  try {
    const { supabase, user } = await authenticateRequest(request);
    const input = adjustmentInput.parse(await readJson(request));
    const { data: current, error } = await supabase.from("roadmaps").select("id,revision,quiz_snapshot").eq("user_id", user.id).eq("status", "active").maybeSingle();
    if (error || !current) throw new ApiError(404, "Create a roadmap before adjusting it.");
    const quiz = quizSchema.parse({ ...current.quiz_snapshot, weekly_hours: input.weekly_hours });
    const { data: existingTasks, error: taskError } = await supabase.from("roadmap_tasks").select("title,completed").eq("user_id", user.id).eq("roadmap_id", current.id).order("sort_order");
    if (taskError) throw new ApiError(503, "Couldn’t read your current progress. Please try again.");
    const practice = leetcodeProgress(await loadLeetcodeLogs(supabase, user.id), dateInTimezone(quiz.timezone));
    const generalTasks = existingTasks.filter(t => !/^(Prepare materials for |Review and submit to )/.test(t.title));
    const { plan, tasks } = await generateRoadmap(supabase, user.id, quiz, request.signal, {
      completed: generalTasks.filter(t => t.completed).map(t => t.title),
      unfinished: generalTasks.filter(t => !t.completed).slice(0, 8).map(t => t.title),
      practice: { solved: practice.solved, weakest: practice.weakest, strengths: practice.topicProgress.filter(t => t.solved > 0 && t.percent === 100).slice(0, 5) },
      preferences: input.instructions,
    });
    const { data: id, error: saveError } = await supabase.rpc("replace_roadmap", {
      expected_id: current.id, expected_revision: current.revision, quiz, document: plan, tasks,
    });
    if (saveError?.code === "40001") throw new ApiError(409, "Your progress or deadlines changed during generation. Your current plan is safe. Refresh and try again.");
    if (saveError || !id) throw new ApiError(503, "Couldn’t save the adjustment. Your current roadmap is still active. Please try again.");
    return json({ id });
  } catch (error) { return apiError(error); }
}
