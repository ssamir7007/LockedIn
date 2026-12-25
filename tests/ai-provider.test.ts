import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateJson } from "../src/lib/ai/generate";
import { ApiError, readJson } from "../src/lib/api";
import { POST as roadmapRoute } from "../src/app/api/ai/roadmap/route";

const previousKey = process.env.AI_API_KEY;
const previousApp = process.env.APP_URL;
afterEach(() => {
  mock.restoreAll();
  if (previousKey === undefined) delete process.env.AI_API_KEY; else process.env.AI_API_KEY = previousKey;
  if (previousApp === undefined) delete process.env.APP_URL; else process.env.APP_URL = previousApp;
});
const schema = z.strictObject({ message: z.string() });
function client(allowed: boolean | null = true) {
  let reservations = 0;
  return {
    db: { rpc: async (name: string) => { assert.equal(name, "reserve_ai_request"); reservations++; return { data: allowed, error: allowed === null ? { message: "offline" } : null }; } } as unknown as SupabaseClient,
    count: () => reservations,
  };
}
function completion(content: string) {
  return Response.json({ id: "test-completion", object: "chat.completion", created: 1, model: "openai/gpt-oss-120b", choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 } });
}
function generate(supabase: SupabaseClient) {
  return generateJson({ supabase, system: "Return JSON", prompt: "A test", validate: (value) => schema.parse(value), signal: new AbortController().signal, maxOutputTokens: 100 });
}

test("cancelled generation never reserves quota or contacts the provider", async () => {
  process.env.AI_API_KEY = "test-key";
  const db = client(); let calls = 0;
  mock.method(globalThis, "fetch", async () => { calls++; return completion('{"message":"Ready"}'); });
  await assert.rejects(generateJson({ supabase: db.db, system: "JSON", prompt: "Test", validate: schema.parse, signal: AbortSignal.abort() }), (error: unknown) => error instanceof ApiError && error.status === 504);
  assert.equal(db.count(), 0); assert.equal(calls, 0);
});

test("cancellation during validation prevents the repair attempt from consuming quota", async () => {
  process.env.AI_API_KEY = "test-key";
  const db = client(); const controller = new AbortController(); let calls = 0;
  mock.method(globalThis, "fetch", async () => { calls++; return completion('{"unexpected":true}'); });
  await assert.rejects(generateJson({ supabase: db.db, system: "JSON", prompt: "Test", validate: (value) => { controller.abort(); return schema.parse(value); }, signal: controller.signal }), (error: unknown) => error instanceof ApiError && error.status === 504);
  assert.equal(db.count(), 1); assert.equal(calls, 1);
});

test("real provider adapter sends server key and JSON mode; malformed output retries once and reserves both calls", async () => {
  process.env.AI_API_KEY = "test-server-only-key";
  const db = client(); let calls = 0;
  mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(String(url), "https://api.groq.com/openai/v1/chat/completions");
    assert.equal(new Headers(options.headers).get("authorization"), "Bearer test-server-only-key");
    const body = JSON.parse(String(options.body));
    assert.equal(body.response_format.type, "json_object");
    calls++;
    return completion(calls === 1 ? "{invalid" : '{"message":"Ready"}');
  });
  assert.deepEqual(await generate(db.db), { message: "Ready" });
  assert.equal(calls, 2); assert.equal(db.count(), 2);
});
test("schema-invalid JSON retries once, then fails without returning raw output", async () => {
  process.env.AI_API_KEY = "test-server-only-key";
  const db = client(); let calls = 0;
  mock.method(globalThis, "fetch", async () => { calls++; return completion('{"unexpected":"value"}'); });
  await assert.rejects(generate(db.db), /invalid plan twice/);
  assert.equal(calls, 2); assert.equal(db.count(), 2);
});
test("missing key, exhausted quota, and unavailable limiter fail before provider calls", async () => {
  let calls = 0;
  mock.method(globalThis, "fetch", async () => { calls++; throw new Error("Must not run"); });
  delete process.env.AI_API_KEY;
  const missing = client();
  await assert.rejects(generate(missing.db), (error: unknown) => error instanceof ApiError && error.status === 503);
  assert.equal(missing.count(), 0);
  process.env.AI_API_KEY = "test-server-only-key";
  await assert.rejects(generate(client(false).db), (error: unknown) => error instanceof ApiError && error.status === 429 && !!error.retryAfter);
  await assert.rejects(generate(client(null).db), (error: unknown) => error instanceof ApiError && error.status === 503);
  assert.equal(calls, 0);
});
test("provider rate limiting does not trigger hidden SDK retries or expose provider errors", async () => {
  process.env.AI_API_KEY = "test-server-only-key";
  const db = client(); let calls = 0;
  mock.method(globalThis, "fetch", async () => { calls++; return Response.json({ error: { message: "private upstream details", type: "rate_limit_error" } }, { status: 429 }); });
  await assert.rejects(generate(db.db), (error: unknown) => error instanceof ApiError && error.status === 429 && !error.message.includes("private upstream"));
  assert.equal(calls, 1); assert.equal(db.count(), 1);
});
test("request bodies reject malformed JSON and oversized streams without trusting Content-Length", async () => {
  await assert.rejects(readJson(new Request("http://localhost:3000/api", { method: "POST", headers: { "Content-Type": "application/json" }, body: "bad" })), (e: unknown) => e instanceof ApiError && e.status === 400);
  await assert.rejects(readJson(new Request("http://localhost:3000/api", { method: "POST", headers: { "Content-Type": "application/json", "Content-Length": "1" }, body: JSON.stringify({ data: "x".repeat(25000) }) })), (e: unknown) => e instanceof ApiError && e.status === 413);
});
test("roadmap route rejects cross-origin requests before any provider work", async () => {
  process.env.APP_URL = "http://localhost:3000";
  const response = await roadmapRoute(new Request("http://localhost:3000/api/ai/roadmap", { method: "POST", headers: { Origin: "https://untrusted.test", "Content-Type": "application/json" }, body: "{}" }));
  assert.equal(response.status, 403); assert.equal(response.headers.get("cache-control"), "private, no-store");
});
