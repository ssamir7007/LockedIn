import "server-only";
import { generateText, Output, APICallError, NoObjectGeneratedError } from "ai";
import { createGroq } from "@ai-sdk/groq";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "@/lib/api";
import { generateValidated } from "./validation";
import { reserveAiRequest } from "./quota";

// Called only by authenticated route handlers. No browser or Server Component AI calls.
export async function generateJson<T>({ supabase, system, prompt, validate, signal, maxOutputTokens = 4800 }: {
  supabase: SupabaseClient; system: string; prompt: string; validate: (value: unknown) => T; signal: AbortSignal; maxOutputTokens?: number;
}) {
  const key = process.env.AI_API_KEY;
  if (!key) throw new ApiError(503, "AI is not configured yet. Add a Groq free-tier key to AI_API_KEY in .env.local and restart the app.");
  const groq = createGroq({ apiKey: key });
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(90000)]);
  return generateValidated(async (repair) => {
    if (timeout.aborted) throw new ApiError(504, "Generation was cancelled before the next AI attempt.");
    await reserveAiRequest(supabase);
    try {
      const result = await generateText({
        model: groq(process.env.AI_MODEL || "openai/gpt-oss-120b"),
        output: Output.json(), system,
        prompt: `${prompt}${repair ? `\nYour previous response failed validation. Return a corrected complete JSON object. Errors: ${repair}` : ""}`,
        providerOptions: { groq: { reasoningEffort: "low" } },
        maxOutputTokens, maxRetries: 0, abortSignal: timeout,
      });
      return result.output;
    } catch (error) {
      if (timeout.aborted) throw new ApiError(504, "Generation took too long or was cancelled. Your saved roadmap is unchanged. Try again.");
      if (NoObjectGeneratedError.isInstance(error)) return null; // Eligible for one JSON repair.
      if (APICallError.isInstance(error)) {
        if (error.statusCode === 400 && error.responseBody?.includes('"json_validate_failed"')) return null;
        if (error.statusCode === 429) throw new ApiError(429, "The AI provider’s free-tier limit is busy. Please wait a minute and try again.", 60);
        if (error.statusCode === 401 || error.statusCode === 403) throw new ApiError(503, "The AI key was rejected. Check the server’s Groq API key.");
      }
      throw new ApiError(502, "The AI provider couldn’t complete the request. Please try again shortly.");
    }
  }, validate);
}
