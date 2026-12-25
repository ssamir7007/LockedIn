import { z } from "zod";
import { apiError, ApiError, authenticateRequest, json, readJson } from "@/lib/api";
import { updateLogInput, deleteLogInput, logColumns } from "@/lib/leetcode";
import { validatePracticeDate } from "@/lib/leetcode-server";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { supabase, user } = await authenticateRequest(request);
    const id = z.uuid().parse((await params).id);
    const { expected_updated_at, ...input } = updateLogInput.parse(await readJson(request));
    await validatePracticeDate(supabase, user.id, input.practiced_on);
    const { data, error } = await supabase.from("leetcode_logs").update(input).eq("id", id).eq("user_id", user.id)
      .eq("updated_at", expected_updated_at).select(logColumns).maybeSingle();
    if (error) throw new ApiError(503, "Couldn’t update this session. Try again.");
    if (!data) throw new ApiError(409, "This session changed or is no longer available. Refresh before editing again.");
    return json({ log: data });
  } catch (error) { return apiError(error, "Couldn’t update this session. Refresh to check your history before retrying."); }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const { supabase, user } = await authenticateRequest(request);
    const id = z.uuid().parse((await params).id);
    const { expected_updated_at } = deleteLogInput.parse(await readJson(request));
    const { data, error } = await supabase.from("leetcode_logs").delete().eq("id", id).eq("user_id", user.id)
      .eq("updated_at", expected_updated_at).select("id").maybeSingle();
    if (error) throw new ApiError(503, "Couldn’t delete this session. Try again.");
    if (!data) throw new ApiError(409, "This session changed or is no longer available. Refresh before deleting again.");
    return json({ id: data.id });
  } catch (error) { return apiError(error, "Couldn’t delete this session. Refresh to check your history before retrying."); }
}
