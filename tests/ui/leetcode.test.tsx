import React, { act } from "react";
import type { Root } from "react-dom/client";
import { JSDOM } from "jsdom";
import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { LeetcodeTracker } from "../../src/components/leetcode-tracker";
import type { LeetcodeLog } from "../../src/lib/leetcode";

const today = "2026-12-07";
const saved: LeetcodeLog = { id: "10000000-0000-4000-8000-000000000001", title: "Two Sum", url: "https://leetcode.com/problems/two-sum/", difficulty: "easy", topic: "Arrays", status: "attempted", practiced_on: today, notes: "Try a hash map", created_at: `${today}T12:00:00Z`, updated_at: `${today}T12:00:00Z` };
let root: Root;
let dom: JSDOM;
let container: HTMLElement;
const originalFormData = globalThis.FormData;
beforeEach(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost:3000/leetcode" });
  Object.assign(globalThis, { window: dom.window, self: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, FormData: dom.window.FormData, IS_REACT_ACT_ENVIRONMENT: true });
  container = document.getElementById("root")!;
  const { createRoot } = await import("react-dom/client");
  root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); mock.restoreAll(); dom.window.close(); globalThis.FormData = originalFormData; });
async function render(logs: LeetcodeLog[] = []) { await act(async () => root.render(<LeetcodeTracker initialLogs={logs} today={today} />)); }
async function click(text: string) { await act(async () => Array.from(container.querySelectorAll("button")).find((button) => button.textContent === text)!.click()); }
function value(name: string, value: string) { (container.querySelector(`[name="${name}"]`) as HTMLInputElement).value = value; }
async function submit() { await act(async () => container.querySelector("form")!.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }))); }
async function fillNew() {
  await click("Log a problem");
  value("title", "Two Sum"); value("url", "https://leetcode.com/problems/two-sum/description/?x=1"); value("topic", "Arrays"); value("status", "solved");
}

test("adding a session saves normalized input and updates history, topic progress, and streak", async () => {
  mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    const input = JSON.parse(String(options.body));
    assert.equal(options.method, "POST"); assert.equal(input.url, saved.url); assert.equal(input.user_id, undefined);
    return Response.json({ log: { ...saved, ...input } }, { status: 201 });
  });
  await render(); await fillNew(); await submit();
  assert.equal(container.querySelector("form"), null);
  assert.match(container.querySelector('[data-testid="solved-count"]')!.textContent!, /1 \/ 1/);
  assert.match(container.querySelector('[data-testid="streak-count"]')!.textContent!, /1 day/);
  assert.equal(container.querySelector('progress[aria-label="Arrays solved"]')!.getAttribute("value"), "100");
  assert.equal(container.querySelector("li h3 a")!.getAttribute("href"), saved.url);
});

test("failed save preserves the draft and retries with the same id; pending submissions are deduplicated", async () => {
  let resolve!: (response: Response) => void;
  const inputs: Record<string, string>[] = [];
  mock.method(globalThis, "fetch", (_url: string, options: RequestInit) => { inputs.push(JSON.parse(String(options.body))); return new Promise<Response>((done) => { resolve = done; }); });
  await render(); await fillNew(); await submit(); await submit();
  assert.equal(inputs.length, 1); assert.equal(container.querySelector("fieldset")!.disabled, true);
  await act(async () => resolve(Response.json({ error: "Database unavailable" }, { status: 503 })));
  assert.match(container.querySelector('[role="alert"]')!.textContent!, /Database unavailable/);
  assert.equal((container.querySelector('[name="title"]') as HTMLInputElement).value, "Two Sum");
  assert.equal(container.querySelectorAll("li h3").length, 0);
  await submit(); assert.equal(inputs[0].id, inputs[1].id);
  await act(async () => resolve(Response.json({ log: { ...saved, ...inputs[1] } })));
  assert.equal(container.querySelectorAll("li h3").length, 1);
});

test("editing sends a version check and a conflict keeps the original history and entered notes", async () => {
  mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, `/api/leetcode/${saved.id}`); assert.equal(options.method, "PATCH");
    assert.equal(JSON.parse(String(options.body)).expected_updated_at, saved.updated_at);
    return Response.json({ error: "Session changed. Refresh before editing." }, { status: 409 });
  });
  await render([saved]); await click("Edit"); value("notes", "New notes"); value("status", "solved"); await submit();
  assert.match(container.querySelector('[role="alert"]')!.textContent!, /Session changed/);
  assert.match(container.querySelector('[data-testid="solved-count"]')!.textContent!, /0 \/ 1/);
  assert.equal((container.querySelector("textarea") as HTMLTextAreaElement).value, "New notes");
});

test("delete requires confirmation, supports cancellation, and recalculates after server success", async () => {
  let calls = 0;
  mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => { calls++; assert.equal(options.method, "DELETE"); assert.equal(JSON.parse(String(options.body)).expected_updated_at, saved.updated_at); return Response.json({ id: saved.id }); });
  await render([{ ...saved, status: "solved" }]); await click("Delete"); assert.equal(calls, 0);
  await click("Keep session"); assert.equal(calls, 0);
  await click("Delete"); await click("Delete session"); assert.equal(calls, 1);
  assert.match(container.querySelector('[data-testid="streak-count"]')!.textContent!, /0 days/);
  assert.equal(container.querySelectorAll("li h3").length, 0);
});

test("invalid problem URLs and future dates never send a save request", async () => {
  let calls = 0;
  mock.method(globalThis, "fetch", async () => { calls++; return Response.json({}); });
  await render(); await fillNew(); value("url", "https://evil.test/problems/two-sum/"); await submit();
  assert.match(container.querySelector('[role="alert"]')!.textContent!, /HTTPS LeetCode problem/);
  value("url", saved.url); value("practiced_on", "2026-12-08"); await submit();
  assert.match(container.querySelector('[role="alert"]')!.textContent!, /future/); assert.equal(calls, 0);
});
