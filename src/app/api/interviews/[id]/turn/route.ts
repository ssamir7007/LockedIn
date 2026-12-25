import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { apiError, ApiError, authenticateRequest, json, readJson } from "@/lib/api";
import { interviewTurnInput, validateInterviewTurn, type InterviewStreamEvent, type InterviewFeedback } from "@/lib/interview";
import { interviewDatabaseError, loadInterview } from "@/lib/interview-server";
import { generateInterviewFeedback, prepareInterviewStream } from "@/lib/ai/interview";

export const maxDuration = 120;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { supabase, user } = await authenticateRequest(request);
    const id = z.uuid().parse((await params).id);
    const input = interviewTurnInput.parse(await readJson(request));
    const hash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const lease = randomUUID();
    const common = { target_id: id, request_id: input.request_id, request_hash: hash, expected_sequence: input.expected_sequence, lease_id: lease };
    const claim = await supabase.rpc("claim_interview_turn", common);
    interviewDatabaseError(claim.error);
    if (claim.data === false) return json({ snapshot: await loadInterview(supabase, user.id, id) });
    if (claim.data !== true) throw new ApiError(503, "Couldn’t reserve this interview turn.");
    const release = async () => { try { await supabase.rpc("release_interview_turn", { target_id: id, request_id: lease }); } catch { /* The lease also expires after two minutes. */ } };
    async function commit(reply: string | null, report: InterviewFeedback | null) {
      const saved = await supabase.rpc("commit_interview_turn", { ...common, answer: input.answer || null, reply, report });
      interviewDatabaseError(saved.error);
      return loadInterview(supabase, user.id, id);
    }
    try {
      const snapshot = await loadInterview(supabase, user.id, id);
      try { validateInterviewTurn(snapshot, input); } catch (error) { throw new ApiError(409, (error as Error).message); }
      const args = { supabase, kind: snapshot.session.kind, messages: snapshot.messages, answer: input.answer, signal: request.signal };
      if (input.action === "feedback") {
        try {
          const report = await generateInterviewFeedback(args);
          request.signal.throwIfAborted();
          return json({ snapshot: await commit(null, report) });
        } finally { await release(); }
      }
      const abort = new AbortController();
      const signal = AbortSignal.any([request.signal, abort.signal]);
      const chunks = await prepareInterviewStream({ ...args, signal });
      const encoder = new TextEncoder();
      let cancelled = false;
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const emit = (event: InterviewStreamEvent) => { if (!cancelled) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); };
          try {
            let reply = "";
            for await (const text of chunks) { reply += text; emit({ type: "delta", text }); }
            signal.throwIfAborted();
            const saved = await commit(reply.trim(), null);
            emit({ type: "done", snapshot: saved });
          } catch (error) {
            emit({ type: "error", error: error instanceof ApiError ? error.message : "The response was interrupted. Reload the saved session before retrying." });
          } finally { await release(); if (!cancelled) controller.close(); }
        },
        cancel() { cancelled = true; abort.abort(); },
      });
      return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "private, no-store, no-transform", "X-Accel-Buffering": "no" } });
    } catch (error) { await release(); throw error; }
  } catch (error) { return apiError(error, "Couldn’t complete this interview turn. Reload the saved session before retrying."); }
}
