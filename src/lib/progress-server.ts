import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Completion } from "./progress";

// Avoid PostgREST's row cap silently cutting off an older streak.
export async function loadCompletionHistory(supabase: SupabaseClient, userId: string, activeId: string): Promise<Completion[]> {
  const history: Completion[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from("roadmap_tasks")
      .select("completed,completed_at").eq("user_id", userId).eq("completed", true).neq("roadmap_id", activeId)
      .order("id").range(offset, offset + 499);
    if (error) throw new Error("Could not load completion history.");
    history.push(...data);
    if (data.length < 500) return history;
  }
}
