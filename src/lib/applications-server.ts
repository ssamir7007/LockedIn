import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "./api";
import { applicationColumns, applicationUpdate } from "./applications";

export async function loadApplications(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase.from("grad_applications").select(applicationColumns)
    .eq("user_id", userId).order("deadline").order("school");
  if (error) throw new ApiError(503, "Couldn’t load graduate deadlines. Refresh and try again.");
  return applicationUpdate.array().parse(data);
}
