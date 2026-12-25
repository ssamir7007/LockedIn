import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "@/lib/api";

export async function reserveAiRequest(supabase: SupabaseClient) {
  const { data: allowed, error } = await supabase.rpc("reserve_ai_request");
  if (error) throw new ApiError(503, "The AI request limiter is unavailable. Apply the latest database migration and try again.");
  if (!allowed) {
    const now = new Date();
    const reset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    throw new ApiError(429, "You’ve used your 30 daily AI requests. Your quota resets at midnight UTC.", Math.ceil((reset - now.getTime()) / 1000));
  }
}
