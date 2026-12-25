import { apiError, authenticateRequest, json, readJson } from "@/lib/api";
import { explorationInputSchema } from "@/lib/exploration";
import { generateExploration } from "@/lib/ai/exploration";

export const maxDuration = 120;
export async function POST(request: Request) {
  try {
    const { supabase, user } = await authenticateRequest(request);
    const input = explorationInputSchema.parse(await readJson(request));
    return json(await generateExploration(supabase, user.id, input, request.signal));
  } catch (error) { return apiError(error, "Couldn’t answer that career question. Try again shortly."); }
}
