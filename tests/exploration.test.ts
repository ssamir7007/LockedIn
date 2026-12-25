import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { availableBenchmarks, compactExplorationHistory, explorationInputSchema, salaryBenchmarks, validateExploration } from "../src/lib/exploration";
import { generateExploration } from "../src/lib/ai/exploration";
import { ApiError } from "../src/lib/api";
import { POST } from "../src/app/api/ai/explore/route";
import { exploreInput, explorationResponse, softwareId, courseId } from "./exploration-fixtures";

const previousKey = process.env.AI_API_KEY;
const previousApp = process.env.APP_URL;
afterEach(() => { mock.restoreAll(); if (previousKey === undefined) delete process.env.AI_API_KEY; else process.env.AI_API_KEY = previousKey; if (previousApp === undefined) delete process.env.APP_URL; else process.env.APP_URL = previousApp; });
function database(empty = false) {
  let reservations = 0;
  const supabase = { from(table: string) {
    if (table === "resources") return { select() { return { order: async () => ({ data: empty ? [] : explorationResponse.resources, error: null }) }; } };
    assert.equal(table, "profiles");
    return { select(columns: string) { assert.ok(!columns.includes("full_name")); return { eq(column: string, id: string) { assert.equal(column, "id"); assert.equal(id, "signed-in-user"); return { single: async () => ({ data: { school_year: 2, target_field: "swe", weekly_hours: 5, languages: ["Python"], dsa_level: "beginner", goals: ["internship"] }, error: null }) }; } }; } };
  }, async rpc(name: string) { assert.equal(name, "reserve_ai_request"); reservations++; return { data: true, error: null }; } } as unknown as SupabaseClient;
  return { supabase, reservations: () => reservations };
}
function completion(value: unknown) {
  return Response.json({ id: "test", object: "chat.completion", created: 1, model: "openai/gpt-oss-120b", choices: [{ index: 0, message: { role: "assistant", content: JSON.stringify(value) }, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 } });
}

test("exploration input requires market context and bounds questions/history without accepting a forged profile", () => {
  assert.deepEqual(explorationInputSchema.parse(exploreInput), exploreInput);
  for (const invalid of [{ ...exploreInput, question: "Hi" }, { ...exploreInput, question: "x".repeat(1201) }, { ...exploreInput, market: "other", location: "" }, { ...exploreInput, profile: { id: "forged" } }, { ...exploreInput, history: Array(3).fill({ question: "Earlier", answer: "Earlier answer" }) }]) assert.equal(explorationInputSchema.safeParse(invalid).success, false);
});

test("career answers reject invented resources, URLs, pay figures, duplicate references, and foreign-market benchmarks", () => {
  const ids = new Set([softwareId, courseId]);
  const answer = explorationResponse.answer;
  validateExploration(answer, exploreInput, ids);
  for (const invalid of [{ ...answer, resource_ids: ["99999999-0000-4000-8000-000000000001"] }, { ...answer, resource_ids: [courseId, courseId] }, { ...answer, summary: "Visit https://invented.example/" }, { ...answer, summary: "Expect $250,000 annually." }, { ...answer, summary: "Expect 150k annually." }, { ...answer, salary: { ...answer.salary!, resource_ids: [softwareId, softwareId] } }]) assert.throws(() => validateExploration(invalid, exploreInput, ids));
  assert.throws(() => validateExploration(answer, { ...exploreInput, market: "other", location: "Canada" }, ids), /market and field/);
  assert.throws(() => validateExploration(answer, { ...exploreInput, field: "security" }, ids));
});

test("salary references are dated fixed data, gated by market, field, and catalog membership", () => {
  const ids = new Set(salaryBenchmarks.map((item) => item.resource_id));
  assert.equal(availableBenchmarks("swe", "us", ids)[0].median, 135980);
  assert.deepEqual(availableBenchmarks("ml_ai", "us", ids).map((item) => item.occupation), ["Data scientists", "Computer and information research scientists"]);
  assert.deepEqual(availableBenchmarks("swe", "other", ids), []);
  assert.deepEqual(availableBenchmarks("swe", "us", new Set()), []);
  for (const item of salaryBenchmarks) assert.ok(item.lower < item.median && item.median < item.upper);
});

test("follow-up context is capped to the latest two exchanges and bounded plain-text excerpts", () => {
  const exchanges = Array.from({ length: 4 }, (_, i) => ({ question: `${i}`.repeat(1000), response: explorationResponse }));
  const history = compactExplorationHistory(exchanges);
  assert.equal(history.length, 2); assert.equal(history[0].question, "2".repeat(500));
  assert.ok(history.every((item) => item.answer.length <= 1800 && !item.answer.includes("https://")));
});

test("career generation uses the owner's profile, hides catalog URLs from the model, and resolves recommended IDs", async () => {
  process.env.AI_API_KEY = "test-server-key";
  const db = database();
  mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    assert.equal(new Headers(options.headers).get("authorization"), "Bearer test-server-key");
    const body = JSON.parse(String(options.body));
    const prompt = JSON.parse(body.messages.at(-1).content);
    assert.equal(prompt.profile.school_year, 2); assert.equal(prompt.catalog[0].url, undefined);
    assert.equal(prompt.salary_benchmarks[0].resource_id, softwareId);
    assert.equal(body.response_format.type, "json_object");
    return completion(explorationResponse.answer);
  });
  const result = await generateExploration(db.supabase, "signed-in-user", exploreInput, new AbortController().signal);
  assert.deepEqual(result, explorationResponse); assert.equal(db.reservations(), 1);
});

test("invalid resource references receive one repair, charged to the shared quota, then fail with a career-specific error", async () => {
  process.env.AI_API_KEY = "test-server-key";
  const db = database(); let calls = 0;
  mock.method(globalThis, "fetch", async () => { calls++; return completion({ ...explorationResponse.answer, resource_ids: ["99999999-0000-4000-8000-000000000001"] }); });
  await assert.rejects(generateExploration(db.supabase, "signed-in-user", exploreInput, new AbortController().signal), (error: unknown) => error instanceof ApiError && error.status === 502 && error.message.includes("career guide"));
  assert.equal(db.reservations(), 2); assert.equal(calls, 2);
});

test("an unavailable catalog fails before consuming quota or contacting the provider", async () => {
  const db = database(true); let calls = 0;
  mock.method(globalThis, "fetch", async () => { calls++; return completion(explorationResponse.answer); });
  await assert.rejects(generateExploration(db.supabase, "signed-in-user", exploreInput, new AbortController().signal), (error: unknown) => error instanceof ApiError && error.status === 503);
  assert.equal(calls, 0); assert.equal(db.reservations(), 0);
});

test("exploration route rejects cross-origin calls before loading private profile data", async () => {
  process.env.APP_URL = "http://localhost:3000";
  const response = await POST(new Request("http://localhost:3000/api/ai/explore", { method: "POST", headers: { Origin: "https://untrusted.test", "Content-Type": "application/json" }, body: "{}" }));
  assert.equal(response.status, 403); assert.equal(response.headers.get("cache-control"), "private, no-store");
});
