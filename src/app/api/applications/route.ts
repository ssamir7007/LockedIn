import { apiError, ApiError, authenticateRequest, json, readJson } from "@/lib/api";
import { applicationColumns, applicationInput, applicationKey, applicationUpdate } from "@/lib/applications";

async function save(request: Request) {
  try {
    const { supabase, user } = await authenticateRequest(request);
    const body = await readJson(request);
    const table = supabase.from("grad_applications");
    const create = request.method === "POST";
    let query;
    if (create) {
      query = table.insert({ ...applicationInput.parse(body), user_id: user.id });
    } else {
      const remove = request.method === "DELETE";
      const { id, updated_at, ...fields } = (remove ? applicationKey : applicationUpdate).parse(body);
      query = (remove ? table.delete() : table.update(fields))
        .eq("user_id", user.id).eq("id", id).eq("updated_at", updated_at);
    }
    const { data, error } = await query.select(applicationColumns).maybeSingle();
    if (error?.code === "23505") throw new ApiError(409, "This school, program and deadline are already saved.");
    if (error) throw new ApiError(503, "Couldn’t save this change. Please try again.");
    if (!data) throw new ApiError(409, "This application changed elsewhere. Refresh before trying again.");
    return json({ application: data }, create ? 201 : 200);
  } catch (error) { return apiError(error, "Couldn’t update your applications. Refresh to check your saved deadlines."); }
}

export { save as POST, save as PATCH, save as DELETE };
