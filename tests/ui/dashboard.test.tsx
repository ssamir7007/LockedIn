import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { JSDOM } from "jsdom";
import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { DashboardView } from "../../src/components/dashboard-view";
import { ApplicationTracker } from "../../src/components/application-tracker";
import { RoadmapView } from "../../src/components/roadmap-view";
import ErrorPage from "../../src/app/error";
import type { RoadmapTask } from "../../src/lib/progress";
import type { RoadmapPlan } from "../../src/lib/roadmap/schema";

let root: Root;
let dom: JSDOM;
let container: HTMLElement;
let refreshes: number;
const task: RoadmapTask = { id: "10000000-0000-4000-8000-000000000001", roadmap_id: "plan", title: "Build an API", description: "Add a route and document it.", kind: "project", resource_id: null, semester: 1, month: 12, week: 1, due_date: "2026-12-07", sort_order: 0, estimated_minutes: 60, completed: false, completed_at: null };
const plan: RoadmapPlan = { title: "Your plan", summary: "Build skills", semesters: [{ label: "Fall 2026", months: [{ month: "2026-12", goal: "Build a project", weeks: [{ week: 1, milestone: "Ship a route", tasks: [{ title: task.title, description: task.description, kind: "project", resource_id: null, estimated_minutes: 60 }] }] }] }] };
const router: AppRouterInstance = { bfcacheId: "test", back() {}, forward() {}, refresh() { refreshes++; }, push() {}, replace() {}, prefetch: async () => {} };
beforeEach(() => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost:3000" });
  Object.assign(globalThis, { window: dom.window, self: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  container = document.getElementById("root")!; root = createRoot(container); refreshes = 0;
});
afterEach(async () => { await act(async () => root.unmount()); mock.restoreAll(); dom.window.close(); });
async function renderDashboard(initialTasks = [task]) {
  await act(async () => root.render(<AppRouterContext.Provider value={router}><DashboardView name="Alex" timezone="UTC" today="2026-12-07" weeklyHours={5} plan={plan} initialTasks={initialTasks} archivedCompletions={[]} resources={[]} /></AppRouterContext.Provider>));
}
test("a week without deadlines points to the next milestone without showing 0/0", async () => {
  await renderDashboard([{ ...task, due_date: "2026-12-20" }]);
  assert.match(container.textContent!, /Next milestone Dec 20/);
  assert.doesNotMatch(container.textContent!, /0\s*\/\s*0 tasks/);
});
test("the grad tracker sorts dates, marks submitted, reopens and confirms removal without generating a plan", async () => {
  const first = { id:"10000000-0000-4000-8000-000000000003", school:"Example College", program:"MS CS", deadline:"2027-01-15", submitted:false, updated_at:"2026-12-07T12:00:00Z" };
  const methods: string[] = [];
  mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url,"/api/applications");
    methods.push(options.method!);
    const body = JSON.parse(String(options.body));
    assert.equal(body.updated_at,first.updated_at);
    return Response.json({application:{...first,...body}});
  });
  await act(async () => root.render(<AppRouterContext.Provider value={router}>
    <ApplicationTracker initial={[first]} today="2027-01-13" weeklyHours={5} graduation="2027-05-15" planCreated="2026-12-07T13:00:00Z" />
  </AppRouterContext.Provider>));
  async function click(text:string) {
    const button = [...container.querySelectorAll("button")].find(b => b.textContent === text || b.getAttribute("aria-label") === text);
    assert.ok(button);
    await act(async () => button.click());
  }
  assert.match(container.textContent!, /2 days left/);
  await click("Mark submitted");
  assert.match(container.textContent!, /No upcoming deadlines/);
  await click("Reopen");
  await click("Remove Example College");
  assert.deepEqual(methods,["PATCH","PATCH"]);
  await click("Confirm removal");
  assert.deepEqual(methods,["PATCH","PATCH","DELETE"]);
  assert.doesNotMatch(container.textContent!, /Example College/);
});
test("saving a task updates both checklist copies, progress, and streak; undo reverses them", async () => {
  mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    assert.equal(options.method, "PATCH");
    assert.equal(body.expected_completed, !body.completed);
    return Response.json({ task: { ...task, completed: body.completed, completed_at: body.completed ? "2026-12-07T12:00:00Z" : null } });
  });
  await renderDashboard();
  assert.equal(container.querySelectorAll('[role="checkbox"]').length, 2);
  await act(async () => (container.querySelector('[role="checkbox"]') as HTMLButtonElement).click());
  assert.equal(container.querySelectorAll('[role="checkbox"]').length, 1);
  assert.equal(container.querySelector('[role="checkbox"]')?.getAttribute("aria-checked"), "true");
  assert.match(container.textContent!, /You’ve completed your roadmap/);
  assert.equal(container.querySelector('progress[aria-label="Active roadmap completion"]')?.getAttribute("value"), "100");
  assert.match(container.textContent!, /You showed up today/); assert.equal(refreshes, 1);
  await act(async () => (container.querySelector('[role="checkbox"]') as HTMLButtonElement).click());
  assert.equal(container.querySelectorAll('[role="checkbox"]').length, 2);
  assert.equal(container.querySelector('progress[aria-label="Active roadmap completion"]')?.getAttribute("value"), "0");
  assert.equal(refreshes, 2);
});
test("failed save keeps tasks unchecked and displays a recoverable error", async () => {
  mock.method(globalThis, "fetch", async () => Response.json({ error: "Couldn’t save this task. Try again." }, { status: 503 }));
  await renderDashboard();
  await act(async () => (container.querySelector('[role="checkbox"]') as HTMLButtonElement).click());
  assert.equal(container.querySelector('[role="checkbox"]')?.getAttribute("aria-checked"), "false");
  assert.match(container.querySelector('[role="alert"]')!.textContent!, /Couldn’t save/);
  assert.equal(refreshes, 0);
});
test("pending saves disable all checklist copies to prevent duplicate clicks", async () => {
  let resolve!: (response: Response) => void;
  let calls = 0;
  mock.method(globalThis, "fetch", () => { calls++; return new Promise<Response>((done) => { resolve = done; }); });
  await renderDashboard();
  await act(async () => {
    const buttons = container.querySelectorAll<HTMLButtonElement>('[role="checkbox"]');
    buttons[0].click(); buttons[1].click();
  });
  for (const element of container.querySelectorAll('[role="checkbox"]')) assert.equal((element as HTMLButtonElement).disabled, true);
  await act(async () => (container.querySelector('[role="checkbox"]') as HTMLButtonElement).click());
  assert.equal(calls, 1);
  await act(async () => resolve(Response.json({ task: { ...task, completed: true, completed_at: "2026-12-07T12:00:00Z" } })));
});
test("archived roadmaps render completion history without interactive checkboxes", async () => {
  await act(async () => root.render(<AppRouterContext.Provider value={router}><RoadmapView plan={plan} initialTasks={[{ ...task, completed: true }]} resources={[]} today="2026-12-07" archived /></AppRouterContext.Provider>));
  assert.equal(container.querySelectorAll('[role="checkbox"]').length, 0);
  assert.match(container.textContent!, /1\/1 done/);
});

test("adjustment disables task edits while generating and preserves the current dashboard on failure", async () => {
  let resolve!: (response: Response) => void;
  let calls = 0;
  mock.method(globalThis, "fetch", () => { calls++; return new Promise<Response>((done) => { resolve = done; }); });
  await renderDashboard();
  const open = Array.from(container.querySelectorAll("button")).find((button) => button.textContent === "Adjust my roadmap")!;
  await act(async () => open.click());
  const form = container.querySelector("form")!;
  await act(async () => {
    form.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
    form.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
  });
  assert.equal(calls, 1);
  for (const element of container.querySelectorAll('[role="checkbox"]')) assert.equal((element as HTMLButtonElement).disabled, true);
  await act(async () => resolve(Response.json({ error: "Provider unavailable. Your current roadmap is still active." }, { status: 503 })));
  assert.match(container.querySelector('[role="alert"]')!.textContent!, /current roadmap is still active/);
  assert.equal((container.querySelector('[role="checkbox"]') as HTMLButtonElement).disabled, false);
  assert.equal(refreshes, 0);
});

test("page recovery invokes Next's retry callback without displaying raw errors", async () => {
  let retries = 0;
  await act(async () => root.render(<AppRouterContext.Provider value={router}><ErrorPage error={new Error("PRIVATE DETAILS")} retry={() => { retries++; }} /></AppRouterContext.Provider>));
  assert.doesNotMatch(container.textContent!, /PRIVATE DETAILS/);
  await act(async () => container.querySelector<HTMLButtonElement>("button")!.click());
  assert.equal(retries, 1);
  assert.equal(container.querySelector('a[href="/"]')?.textContent, "Back home");
});
