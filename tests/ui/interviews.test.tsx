import React, { act } from "react";
import type { Root } from "react-dom/client";
import { JSDOM } from "jsdom";
import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import type { InterviewSnapshot } from "../../src/lib/interview";
import { initialInterview, startedInterview, finishedInterview, feedback, requestId, time } from "../interview-fixtures";

let root: Root;
let dom: JSDOM;
let container: HTMLElement;
const router: AppRouterInstance = { bfcacheId: "test", back() {}, forward() {}, refresh() {}, push() {}, replace() {}, prefetch: async () => {} };
beforeEach(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost:3000/interviews" });
  Object.assign(globalThis, { window: dom.window, self: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  container = document.getElementById("root")!;
  const { createRoot } = await import("react-dom/client"); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); mock.restoreAll(); dom.window.close(); });
async function render(initial = startedInterview) {
  const { InterviewRoom } = await import("../../src/components/interview-room");
  await act(async () => root.render(<AppRouterContext.Provider value={router}><InterviewRoom initial={initial} /></AppRouterContext.Provider>));
}
async function click(text: string) { await act(async () => [...container.querySelectorAll("button")].find((button) => button.textContent === text)!.click()); }
async function typeAnswer(value: string) {
  const input = container.querySelector("textarea")!;
  await act(async () => { Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, "value")!.set!.call(input, value); input.dispatchEvent(new dom.window.Event("input", { bubbles: true })); });
}
function nextSnapshot(): InterviewSnapshot {
  return { ...startedInterview, messages: [...finishedInterview.messages, { id: "60000000-0000-4000-8000-000000000004", role: "assistant", content: "How would you test that approach?", sequence: 2, created_at: time }] };
}

test("interviewer text appears incrementally but joins saved history only after confirmation", async () => {
  let stream!: ReadableStreamDefaultController<Uint8Array>;
  mock.method(globalThis, "fetch", async () => new Response(new ReadableStream<Uint8Array>({ start(controller) { stream = controller; } }), { headers: { "Content-Type": "application/x-ndjson" } }));
  await render(initialInterview); await click("Start interview");
  const emit = (event: unknown) => stream.enqueue(new TextEncoder().encode(JSON.stringify(event) + "\n"));
  await act(async () => emit({ type: "delta", text: "How would you find " }));
  assert.match(container.querySelector('[aria-label="Response in progress"]')!.textContent!, /How would you find/);
  assert.equal(container.querySelector("textarea"), null);
  await act(async () => { emit({ type: "done", snapshot: startedInterview }); stream.close(); });
  assert.equal(container.querySelector('[aria-label="Response in progress"]'), null);
  assert.equal(container.querySelectorAll('[aria-label="Interview transcript"] article').length, 1);
  assert.ok(container.querySelector("textarea"));
});

test("failed answer preserves draft and history; retry reuses the request id and cannot duplicate in-flight submits", async () => {
  let resolve!: (response: Response) => void;
  const inputs: Record<string, unknown>[] = [];
  mock.method(globalThis, "fetch", (_url: string, options: RequestInit) => { inputs.push(JSON.parse(String(options.body))); return new Promise<Response>((done) => { resolve = done; }); });
  await render(); await typeAnswer("I would use a hash map."); await click("Send answer");
  assert.equal(container.querySelector("textarea")!.disabled, true);
  await click("Send answer"); assert.equal(inputs.length, 1);
  await act(async () => resolve(Response.json({ error: "Daily limit reached" }, { status: 429 })));
  assert.match(container.querySelector('[role="alert"]')!.textContent!, /Daily limit/);
  assert.equal(container.querySelector("textarea")!.value, "I would use a hash map.");
  assert.equal(container.querySelectorAll('[aria-label="Interview transcript"] article').length, 1);
  await click("Send answer"); assert.equal(inputs[0].request_id, inputs[1].request_id); assert.equal(inputs[1].expected_sequence, 1);
  await act(async () => resolve(Response.json({ snapshot: nextSnapshot() })));
  assert.equal(container.querySelector("textarea")!.value, "");
  assert.equal(container.querySelectorAll('[aria-label="Interview transcript"] article').length, 3);
});

test("early behavioral feedback includes the current answer and displays the saved STAR breakdown", async () => {
  const star = { situation: feedback.scores.substance, task: feedback.scores.structure, action: feedback.scores.communication, result: feedback.scores.substance };
  mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    const input = JSON.parse(String(options.body)); assert.equal(input.action, "feedback"); assert.equal(input.answer, "I led the team through a disagreement.");
    return Response.json({ snapshot: { ...finishedInterview, session: { ...finishedInterview.session, kind: "behavioral", feedback: { ...feedback, star } } } });
  });
  await render({ ...startedInterview, session: { ...startedInterview.session, kind: "behavioral" } });
  assert.match(container.textContent!, /Build your answer with STAR/);
  await typeAnswer("I led the team through a disagreement."); await click("Finish early & get feedback");
  assert.match(container.textContent!, /Your STAR breakdown/); assert.match(container.textContent!, /80/);
  assert.equal(container.querySelector("textarea"), null);
});

test("an interrupted stream keeps the draft; reloading a committed turn clears it to avoid resending", async () => {
  mock.method(globalThis, "fetch", async (_url: string, options?: RequestInit) => options?.method === "POST" ? new Response(JSON.stringify({ type: "delta", text: "Partial text" }) + "\n", { headers: { "Content-Type": "application/x-ndjson" } }) : Response.json({ snapshot: nextSnapshot() }));
  await render(); await typeAnswer("I would use a hash map."); await click("Send answer");
  assert.match(container.querySelector('[role="alert"]')!.textContent!, /save was confirmed/);
  assert.equal(container.querySelector("textarea")!.value, "I would use a hash map.");
  assert.doesNotMatch(container.textContent!, /Partial text/);
  await click("Reload saved session");
  assert.equal(container.querySelector("textarea")!.value, "");
  assert.equal(container.querySelectorAll('[aria-label="Interview transcript"] article').length, 3);
});

test("completed sessions are read-only and the fifth question only offers final feedback", async () => {
  await render(finishedInterview);
  assert.equal(container.querySelector("form"), null); assert.match(container.textContent!, /Your next rep starts here/);
  await act(async () => root.unmount());
  const { createRoot } = await import("react-dom/client"); root = createRoot(container);
  const messages = Array.from({ length: 9 }, (_, sequence) => ({ ...startedInterview.messages[0], id: `${requestId.slice(0, -1)}${sequence}`, sequence, role: sequence % 2 ? "user" as const : "assistant" as const }));
  await render({ ...startedInterview, messages });
  assert.match(container.textContent!, /Finish & get feedback/);
  assert.equal([...container.querySelectorAll("button")].some((button) => button.textContent === "Send answer"), false);
});
