import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "./api";
import { dateInTimezone } from "./onboarding/schema";
import { logColumns, type LeetcodeLog } from "./leetcode";

export async function validatePracticeDate(supabase: SupabaseClient, userId: string, date: string) {
  const { data, error } = await supabase.from("profiles").select("timezone").eq("id", userId).single();
  if (error || !data) throw new ApiError(503, "Couldn’t check your practice date. Try again.");
  if (date > dateInTimezone(data.timezone)) throw new ApiError(400, "Practice dates cannot be in the future.");
}

// Page through the database cap so long histories do not silently lose streak days.
export async function loadLeetcodeLogs(supabase: SupabaseClient, userId: string): Promise<LeetcodeLog[]> {
  const logs: LeetcodeLog[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from("leetcode_logs").select(logColumns).eq("user_id", userId)
      .order("id").range(offset, offset + 499);
    if (error) throw new Error("Could not load practice history.");
    logs.push(...data as LeetcodeLog[]);
    if (data.length < 500) return logs;
  }
}
