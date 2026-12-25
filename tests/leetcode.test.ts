import { test } from "node:test";
import assert from "node:assert/strict";
import { canonicalProblemUrl, createLogInput, updateLogInput, deleteLogInput, leetcodeProgress, type LeetcodeLog } from "../src/lib/leetcode";
import { POST } from "../src/app/api/leetcode/route";
import { PATCH, DELETE } from "../src/app/api/leetcode/[id]/route";

const today = "2026-12-07";
function entry(id: string, date: string, status: LeetcodeLog["status"] = "solved", overrides: Partial<LeetcodeLog> = {}): LeetcodeLog {
  return { id, title: "Two Sum", url: "https://leetcode.com/problems/two-sum/", difficulty: "easy", topic: "Arrays", status, practiced_on: date, notes: "", created_at: `${date}T12:00:00Z`, updated_at: `${date}T12:00:00Z`, ...overrides };
}

test("problem URLs normalize tabs, tracking, and www while rejecting unsafe destinations", () => {
  assert.equal(canonicalProblemUrl("https://www.leetcode.com/problems/two-sum/description/?envType=daily-question#notes"), "https://leetcode.com/problems/two-sum/");
  for (const url of ["javascript:alert(1)", "http://leetcode.com/problems/two-sum/", "https://leetcode.com.evil.test/problems/two-sum/", "https://leetcode.com@evil.test/problems/two-sum/", "https://user@leetcode.com/problems/two-sum/", "https://leetcode.com:9000/problems/two-sum/", "https://leetcode.com/problemset/", "https://leetcode.com/problems/two-sum/../../", "https://leetcode.com\\@evil.test/problems/two-sum/", "https://leetcode.com/problems/two%2Dsum/"]) assert.equal(canonicalProblemUrl(url), null, url);
});

test("log inputs normalize topics and reject forged ownership, invalid dates, and unbounded notes", () => {
  const { created_at, updated_at, ...input } = entry("10000000-0000-4000-8000-000000000001", today, "attempted", { topic: "  dynamic   PROGRAMMING  " });
  assert.equal(created_at, updated_at);
  assert.equal(createLogInput.parse(input).topic, "Dynamic programming");
  for (const invalid of [{ ...input, user_id: "forged" }, { ...input, practiced_on: "2026-02-30" }, { ...input, status: "accepted" }, { ...input, notes: "x".repeat(10001) }, { ...input, title: "  " }]) assert.equal(createLogInput.safeParse(invalid).success, false);
  assert.equal(updateLogInput.safeParse(input).success, false);
  assert.equal(deleteLogInput.safeParse({ expected_updated_at: "2026-12-07T12:00:00+00:00" }).success, true);
  assert.equal(deleteLogInput.safeParse({ expected_updated_at: "bad" }).success, false);
});

test("unique problem progress uses latest session, canonical URLs, and normalized topics", () => {
  const logs = [entry("1", "2026-12-05"), entry("2", today, "review", { url: "https://www.leetcode.com/problems/two-sum/?tracking=x", topic: "arrays" }), entry("3", today, "solved", { url: "https://leetcode.com/problems/three-sum/", topic: " Arrays " })];
  const progress = leetcodeProgress(logs, today);
  assert.equal(progress.unique, 2); assert.equal(progress.solved, 1); assert.equal(progress.weeklySessions, 2);
  assert.deepEqual(progress.topicProgress, [{ topic: "Arrays", total: 2, solved: 1, review: 1, percent: 50 }]);
  assert.equal(progress.weakest[0].topic, "Arrays");
  assert.equal(leetcodeProgress(logs.slice(0, 1), today).solved, 1, "removing later review restores earlier status");
});

test("same-day ties use creation time; backdated sessions do not replace newer practice", () => {
  const logs = [entry("1", today), entry("2", today, "review", { created_at: `${today}T15:00:00Z` }), entry("3", "2026-12-06", "solved", { created_at: "2026-12-08T12:00:00Z" })];
  assert.equal(leetcodeProgress(logs, today).solved, 0);
});

test("streak deduplicates solved dates, keeps yesterday grace, and ignores future entries", () => {
  const logs = [entry("1", "2026-12-05"), entry("2", "2026-12-06"), entry("3", "2026-12-06"), entry("4", today, "attempted"), entry("5", "2026-12-08")];
  assert.equal(leetcodeProgress(logs, today).streak, 2);
  assert.equal(leetcodeProgress(logs, today).solvedToday, false);
  assert.equal(leetcodeProgress([...logs, entry("6", today)], today).streak, 3);
  assert.equal(leetcodeProgress([entry("1", "2026-12-05")], today).streak, 0);
  assert.equal(leetcodeProgress([entry("1", "2026-12-08")], today).unique, 0);
});

test("weak topics rank by solved ratio then unfinished count without treating unpracticed topics as weak", () => {
  const logs = [entry("1", today, "attempted", { topic: "Trees" }), entry("2", today, "review", { topic: "Graphs", url: "https://leetcode.com/problems/a/" }), entry("3", today, "attempted", { topic: "Graphs", url: "https://leetcode.com/problems/b/" }), entry("4", today, "solved", { topic: "Arrays", url: "https://leetcode.com/problems/c/" })];
  assert.deepEqual(leetcodeProgress(logs, today).weakest.map((topic) => topic.topic), ["Graphs", "Trees"]);
  const empty = leetcodeProgress([], today);
  assert.equal(empty.streak, 0); assert.deepEqual(empty.topicProgress, []); assert.deepEqual(empty.weakest, []);
});

test("all tracker mutations reject cross-origin requests before database work", async () => {
  const original = process.env.APP_URL;
  process.env.APP_URL = "http://localhost:3000";
  try {
    for (const [method, handler] of [["POST", POST], ["PATCH", PATCH], ["DELETE", DELETE]] as const) {
      const response = await handler(new Request("http://localhost:3000/api/leetcode", { method, headers: { Origin: "https://untrusted.test", "Content-Type": "application/json" }, body: "{}" }), { params: Promise.resolve({ id: "10000000-0000-4000-8000-000000000001" }) });
      assert.equal(response.status, 403); assert.equal(response.headers.get("cache-control"), "private, no-store");
    }
  } finally { if (original === undefined) delete process.env.APP_URL; else process.env.APP_URL = original; }
});
