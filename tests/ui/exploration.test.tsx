import React, { act } from "react";
import type { Root } from "react-dom/client";
import { JSDOM } from "jsdom";
import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { explorationResponse } from "../exploration-fixtures";

let root: Root;
let dom: JSDOM;
let container: HTMLElement;
const router: AppRouterInstance = { bfcacheId: "test", back() {}, forward() {}, refresh() {}, push() {}, replace() {}, prefetch: async () => {} };
beforeEach(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost:3000/explore" });
  Object.assign(globalThis, { window: dom.window, self: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  container = document.getElementById("root")!;
  const { createRoot } = await import("react-dom/client"); root = createRoot(container);
  const { FieldExplorer } = await import("../../src/components/field-explorer");
  await act(async () => root.render(<AppRouterContext.Provider value={router}><FieldExplorer initialField="swe" /></AppRouterContext.Provider>));
});
afterEach(async () => { await act(async () => root.unmount()); mock.restoreAll(); dom.window.close(); });
async function click(text: string) { await act(async () => [...container.querySelectorAll("button")].find((button) => button.textContent === text)!.click()); }
async function select(id: string, value: string) { await act(async () => { const input = container.querySelector(`#${id}`) as HTMLSelectElement; input.value = value; input.dispatchEvent(new dom.window.Event("change", { bubbles: true })); }); }
async function input(id: string, value: string) {
  await act(async () => { const element = container.querySelector(`#${id}`)!; const prototype = element.tagName === "TEXTAREA" ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(element, value); element.dispatchEvent(new dom.window.Event("input", { bubbles: true })); });
}
async function submit() { await act(async () => container.querySelector("form")!.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }))); }

test("presets only fill the draft; an answer renders catalog links and dated wage benchmarks", async () => {
  let calls = 0;
  mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => { calls++; const body = JSON.parse(String(options.body)); assert.equal(body.field, "swe"); assert.deepEqual(body.history, []); return Response.json(explorationResponse); });
  await click("Salary context"); assert.equal(calls, 0); await submit(); assert.equal(calls, 1);
  const conversation = container.querySelector('[aria-label="Career conversation"]')!;
  assert.match(conversation.textContent!, /\$82,460–\$214,670/); assert.match(conversation.textContent!, /May 2025/); assert.match(conversation.textContent!, /All experience levels/);
  const links = [...conversation.querySelectorAll("a")].map((link) => link.getAttribute("href"));
  assert.deepEqual(new Set(links), new Set(explorationResponse.resources.map((resource) => resource.url)));
  assert.equal(container.querySelector("textarea")!.value, "");
});

test("follow-ups send bounded context and a failed request preserves earlier answers and the draft", async () => {
  let calls = 0; let resolve!: (response: Response) => void;
  mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    calls++;
    if (calls === 1) return Response.json(explorationResponse);
    const body = JSON.parse(String(options.body)); assert.equal(body.history.length, 1); assert.match(body.history[0].answer, /Software engineers/);
    return new Promise<Response>((done) => { resolve = done; });
  });
  await click("Day in the life"); await submit();
  await click("How can I practice code review?"); assert.equal(calls, 1);
  await submit(); await submit(); assert.equal(calls, 2); assert.equal(container.querySelector("fieldset")!.disabled, true);
  await act(async () => resolve(Response.json({ error: "Daily quota exhausted" }, { status: 429 })));
  assert.match(container.querySelector('[role="alert"]')!.textContent!, /quota/);
  assert.equal(container.querySelector("textarea")!.value, "How can I practice code review?");
  assert.equal(container.querySelectorAll('[aria-label="Career conversation"] article').length, 1);
});

test("changing market clears old context and requires a location; other markets do not display US wage figures", async () => {
  const requests: Record<string, unknown>[] = [];
  mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body)); requests.push(body);
    return Response.json(body.market === "us" ? explorationResponse : { ...explorationResponse, answer: { ...explorationResponse.answer, salary: { context: "Compare current local postings for the same level.", resource_ids: [] } } });
  });
  await click("Salary context"); await submit(); await select("explore-market", "other");
  assert.equal(container.querySelectorAll('[aria-label="Career conversation"] article').length, 0);
  await click("Salary context"); await submit(); assert.equal(requests.length, 1);
  assert.match(container.querySelector('[role="alert"]')!.textContent!, /country or region/);
  await input("explore-location", "Canada"); await submit(); assert.equal(requests.length, 2); assert.deepEqual(requests[1].history, []);
  const conversation = container.querySelector('[aria-label="Career conversation"]')!;
  assert.doesNotMatch(conversation.textContent!, /\$135,980|\$82,460/); assert.match(conversation.textContent!, /local wage figures are not available/);
});

test("six-question conversations are bounded and starting fresh restores the composer", async () => {
  let calls = 0;
  mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => { const body = JSON.parse(String(options.body)); assert.ok(body.history.length <= 2); calls++; return Response.json(explorationResponse); });
  for (let i = 0; i < 6; i++) { await click("Skills to build"); await submit(); }
  assert.equal(calls, 6); await submit(); assert.equal(calls, 6);
  assert.match(container.textContent!, /explored six questions/);
  await click("New conversation"); assert.equal(container.querySelectorAll('[aria-label="Career conversation"] article').length, 0);
  await click("How to break in"); await submit(); assert.equal(calls, 7);
});
