import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "../src/lib/api";
import { interviewTurnInput, validateInterviewTurn, validateFeedback, validateQuestion } from "../src/lib/interview";
import { readInterviewResponse } from "../src/lib/interview-stream";
import { prepareInterviewStream, generateInterviewFeedback } from "../src/lib/ai/interview";
import { POST as turnRoute } from "../src/app/api/interviews/[id]/turn/route";
import { POST as createRoute } from "../src/app/api/interviews/route";
import { feedback, initialInterview, startedInterview, finishedInterview, requestId, interviewId } from "./interview-fixtures";

const previousKey = process.env.AI_API_KEY;
const previousApp = process.env.APP_URL;
afterEach(() => { mock.restoreAll(); if (previousKey === undefined) delete process.env.AI_API_KEY; else process.env.AI_API_KEY = previousKey; if (previousApp === undefined) delete process.env.APP_URL; else process.env.APP_URL = previousApp; });
function database(allowed: boolean | null = true) {
  let calls = 0;
  return { supabase: { rpc: async (name: string) => { assert.equal(name, "reserve_ai_request"); calls++; return { data: allowed, error: allowed === null ? { code: "offline" } : null }; } } as unknown as SupabaseClient, calls: () => calls };
}
function providerStream(texts: string[], finishReason = "stop") {
  const chunks = texts.map((content) => ({ id: "mock", object: "chat.completion.chunk", created: 1, model: "openai/gpt-oss-120b", choices: [{ index: 0, delta: { content }, finish_reason: null }] }));
  chunks.push({ id: "mock", object: "chat.completion.chunk", created: 1, model: "openai/gpt-oss-120b", choices: [{ index: 0, delta: { content: "" }, finish_reason: finishReason as unknown as null }] });
  return new Response(chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") + "data: [DONE]\n\n", { headers: { "Content-Type": "text/event-stream" } });
}

test("turn validation bounds input and requires a saved question before an answer", () => {
  const input = interviewTurnInput.parse({ request_id: requestId, expected_sequence: 0, action: "question" });
  validateInterviewTurn(initialInterview, input);
  assert.throws(() => validateInterviewTurn(initialInterview, { ...input, answer: "An answer" }), /Start/);
  assert.throws(() => validateInterviewTurn(startedInterview, { ...input, expected_sequence: 1 }), /Write an answer/);
  assert.throws(() => validateInterviewTurn(startedInterview, { ...input, expected_sequence: 1, action: "feedback" }), /at least one/);
  assert.throws(() => validateInterviewTurn(finishedInterview, { ...input, expected_sequence: 2 }), /changed/);
  assert.equal(interviewTurnInput.safeParse({ ...input, answer: "x".repeat(5001) }).success, false);
  assert.equal(interviewTurnInput.safeParse({ ...input, user_id: "forged" }).success, false);
});

test("five-answer bound, transcript sequencing, single questions, and STAR validation are enforced", () => {
  const messages = Array.from({ length: 9 }, (_, sequence) => ({ ...startedInterview.messages[0], sequence, role: sequence % 2 ? "user" as const : "assistant" as const }));
  const input = { request_id: requestId, expected_sequence: 9, action: "question" as const, answer: "Final answer" };
  assert.throws(() => validateInterviewTurn({ ...initialInterview, messages }, input), /five answers/);
  validateInterviewTurn({ ...initialInterview, messages }, { ...input, action: "feedback" });
  assert.throws(() => validateInterviewTurn({ ...initialInterview, messages: [{ ...messages[0], sequence: 4 }] }, { ...input, expected_sequence: 1 }), /inconsistent/);
  assert.equal(validateQuestion("What is your approach?"), "What is your approach?");
  assert.throws(() => validateQuestion("What? Why?")); assert.throws(() => validateQuestion("Visit https://example.com?"));
  assert.throws(() => validateFeedback(feedback, "behavioral"), /STAR/);
  const star = { situation: feedback.scores.substance, task: feedback.scores.structure, action: feedback.scores.communication, result: feedback.scores.substance };
  assert.deepEqual(validateFeedback({ ...feedback, star }, "behavioral").star, star);
  assert.throws(() => validateFeedback({ ...feedback, star }, "dsa"));
  assert.throws(() => validateFeedback({ ...feedback, scores: { ...feedback.scores, substance: { score: 6, feedback: "Bad" } } }, "dsa"));
});

test("actual SDK provider streams deltas, sends only server-held history, and reserves exactly one request", async () => {
  process.env.AI_API_KEY = "test-interview-server-key";
  const db = database(); let calls = 0;
  mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    calls++;
    assert.equal(new Headers(options.headers).get("authorization"), "Bearer test-interview-server-key");
    const body = JSON.parse(String(options.body)); assert.equal(body.stream, true);
    assert.match(body.messages[0].content, /ONE focused follow-up/);
    assert.equal(body.messages.at(-1).content, "I would use a hash map.");
    return providerStream(["Good approach. ", "How would you handle duplicates?"]);
  });
  const chunks = await prepareInterviewStream({ supabase: db.supabase, kind: "dsa", messages: startedInterview.messages, answer: "I would use a hash map.", signal: new AbortController().signal });
  const received = []; for await (const text of chunks) received.push(text);
  assert.deepEqual(received, ["Good approach. ", "How would you handle duplicates?"]);
  assert.equal(db.calls(), 1); assert.equal(calls, 1);
});

test("cancelled interview requests neither consume quota nor start a stream", async () => {
  process.env.AI_API_KEY = "test-key";
  const db = database(); let fetches = 0;
  mock.method(globalThis, "fetch", async () => { fetches++; return providerStream(["Ready?"]); });
  await assert.rejects(prepareInterviewStream({ supabase: db.supabase, kind: "dsa", messages: [], answer: "", signal: AbortSignal.abort() }), (error: unknown) => error instanceof ApiError && error.status === 504);
  assert.equal(db.calls(), 0); assert.equal(fetches, 0);
});

test("stream quota fails closed and missing keys never reserve a request", async () => {
  let fetches = 0; mock.method(globalThis, "fetch", async () => { fetches++; return providerStream(["Ready?"]); });
  const db = database(); delete process.env.AI_API_KEY;
  const args = { supabase: db.supabase, kind: "dsa" as const, messages: [], answer: "", signal: new AbortController().signal };
  await assert.rejects(prepareInterviewStream(args), (error: unknown) => error instanceof ApiError && error.status === 503);
  assert.equal(db.calls(), 0);
  process.env.AI_API_KEY = "test-key";
  for (const allowed of [false, null]) await assert.rejects(prepareInterviewStream({ ...args, supabase: database(allowed).supabase }), (error: unknown) => error instanceof ApiError && error.status === (allowed === null ? 503 : 429));
  assert.equal(fetches, 0);
});

test("incomplete or invalid questions and provider errors cannot become completed turns", async () => {
  process.env.AI_API_KEY = "test-key";
  for (const response of [providerStream(["Half a question"], "length"), providerStream(["What? Why?"]), Response.json({ error: { message: "SECRET PROVIDER DETAIL" } }, { status: 429 })]) {
    const fetch = mock.method(globalThis, "fetch", async () => response);
    const chunks = await prepareInterviewStream({ supabase: database().supabase, kind: "dsa", messages: [], answer: "", signal: new AbortController().signal });
    await assert.rejects(async () => { for await (const text of chunks) assert.equal(typeof text, "string"); }, (error: unknown) => error instanceof ApiError && !error.message.includes("SECRET"));
    assert.equal(fetch.mock.callCount(), 1); fetch.mock.restore();
  }
});

test("feedback uses validated structured output and the shared limiter", async () => {
  process.env.AI_API_KEY = "test-key";
  const db = database();
  mock.method(globalThis, "fetch", async () => Response.json({ id: "feedback", object: "chat.completion", created: 1, model: "openai/gpt-oss-120b", choices: [{ index: 0, message: { role: "assistant", content: JSON.stringify(feedback) }, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 } }));
  const result = await generateInterviewFeedback({ supabase: db.supabase, kind: "dsa", messages: startedInterview.messages, answer: "I would use a hash map.", signal: new AbortController().signal });
  assert.deepEqual(result, feedback); assert.equal(db.calls(), 1);
});

test("NDJSON reader handles fragmented UTF-8, waits for saved confirmation, and rejects truncated streams", async () => {
  const events = [{ type: "delta", text: "Let’s think 🧠" }, { type: "done", snapshot: startedInterview }];
  const encoded = new TextEncoder().encode(events.map((event) => JSON.stringify(event) + "\n").join(""));
  const stream = new ReadableStream({ start(controller) { for (const byte of encoded) controller.enqueue(new Uint8Array([byte])); controller.close(); } });
  let text = "";
  assert.deepEqual(await readInterviewResponse(new Response(stream, { headers: { "Content-Type": "application/x-ndjson" } }), (delta) => { text += delta; }), startedInterview);
  assert.equal(text, "Let’s think 🧠");
  const response = (event: unknown) => new Response(JSON.stringify(event) + "\n", { headers: { "Content-Type": "application/x-ndjson" } });
  await assert.rejects(readInterviewResponse(response(events[0]), () => {}), /save was confirmed/);
  await assert.rejects(readInterviewResponse(response({ type: "error", error: "Try again" }), () => {}), /Try again/);
  assert.deepEqual(await readInterviewResponse(Response.json({ snapshot: startedInterview }), () => {}), startedInterview);
});

test("interview mutation routes reject cross-origin calls before database or provider work", async () => {
  process.env.APP_URL = "http://localhost:3000";
  for (const handler of [createRoute, turnRoute]) {
    const response = await handler(new Request("http://localhost:3000/api/interviews", { method: "POST", headers: { Origin: "https://untrusted.test", "Content-Type": "application/json" }, body: "{}" }), { params: Promise.resolve({ id: interviewId }) });
    assert.equal(response.status, 403);
  }
});
