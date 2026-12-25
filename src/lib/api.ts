import "server-only";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { getAppUrl } from "@/lib/env";
import { InvalidAiOutput } from "@/lib/ai/validation";

export class ApiError extends Error {
  constructor(public status: number, message: string, public retryAfter?: number) { super(message); }
}
export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store", ...headers } });
}
export function apiError(error: unknown, fallback = "Something went wrong. Your saved roadmap is unchanged. Please try again.") {
  if (error instanceof ApiError) return json({ error: error.message }, error.status, error.retryAfter ? { "Retry-After": String(error.retryAfter) } : {});
  if (error instanceof z.ZodError) return json({ error: error.issues[0]?.message ?? "Check your answers and try again." }, 400);
  if (error instanceof InvalidAiOutput) return json({ error: error.message }, 502);
  return json({ error: fallback }, 500);
}
export async function authenticateRequest(request: Request) {
  if (request.headers.get("origin") !== new URL(getAppUrl()).origin) throw new ApiError(403, "Refresh the app and try again from its configured address.");
  if (!getSupabaseConfig()) throw new ApiError(503, "The app isn’t connected to Supabase yet.");
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) throw new ApiError(401, "Your session has expired. Sign in again.");
  return { supabase, user };
}
export async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.includes("application/json")) throw new ApiError(415, "Send a JSON request.");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "A request body is required.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 24000) { await reader.cancel(); throw new ApiError(413, "Your answers are too long. Please shorten them."); }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new ApiError(400, "The request is not valid JSON."); }
}
