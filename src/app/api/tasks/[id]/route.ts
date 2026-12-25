import { apiError, ApiError, authenticateRequest, json, readJson } from "@/lib/api";
import { completionInput, taskIdInput } from "@/lib/task-input";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { supabase } = await authenticateRequest(request);
    const id = taskIdInput.parse((await params).id);
    const input = completionInput.parse(await readJson(request));
    const { data, error } = await supabase.rpc("set_task_completion", {
      task_id: id, is_completed: input.completed, expected_completed: input.expected_completed,
    }).single();
    if (error?.code === "P0002") throw new ApiError(404, "This task is unavailable or belongs to an archived plan. Refresh the page.");
    if (error?.code === "40001") throw new ApiError(409, "This task changed in another tab. Refresh and try again.");
    if (error || !data) throw new ApiError(503, "Couldn’t save this task. Check your connection and try again.");
    return json({ task: data });
  } catch (error) { return apiError(error); }
}
