import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { JSDOM } from "jsdom";
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { ResourceLibrary } from "../../src/components/resource-library";
import type { CatalogResource } from "../../src/lib/roadmap/schema";

const resources: CatalogResource[] = [
  { id: "1", title: "CS50x", url: "https://cs50.harvard.edu/x/", type: "course", field: "undecided", difficulty: "beginner", cost: "free" },
  { id: "2", title: "Interview Book", url: "https://example.com/book", type: "book", field: "swe", difficulty: "intermediate", cost: "paid" },
  { id: "3", title: "Security Labs", url: "https://example.com/security", type: "practice", field: "security", difficulty: "beginner", cost: "free" },
];
let root: Root;
let dom: JSDOM;
let container: HTMLElement;
beforeEach(() => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost:3000/resources" });
  Object.assign(globalThis, { window: dom.window, self: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  container = document.getElementById("root")!;
  root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); dom.window.close(); });
async function render(items = resources) { await act(async () => root.render(<ResourceLibrary resources={items} targetField="swe" />)); }
async function select(key: string, value: string) {
  const element = container.querySelector(`#resource-${key}`) as HTMLSelectElement;
  await act(async () => { element.value = value; element.dispatchEvent(new dom.window.Event("change", { bubbles: true })); });
}
async function click(text: string) { await act(async () => Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes(text))!.click()); }
const titles = () => Array.from(container.querySelectorAll("li h2")).map((element) => element.textContent);

test("filters combine, announce results, and recover from no matches", async () => {
  await render();
  await select("field", "swe");
  assert.deepEqual(titles(), ["Interview Book"]);
  await select("cost", "free");
  assert.deepEqual(titles(), []);
  assert.match(container.querySelector('[role="status"]')!.textContent!, /0 of 3/);
  await click("Show all resources");
  assert.equal(titles().length, 3);
  await select("type", "practice");
  await select("difficulty", "beginner");
  assert.deepEqual(titles(), ["Security Labs"]);
  await select("difficulty", "advanced");
  assert.deepEqual(titles(), []);
});

test("path and free shortcuts reset other filters; outbound URLs stay catalog-derived", async () => {
  await render();
  await select("difficulty", "advanced");
  await click("For my path");
  assert.deepEqual(titles(), ["Interview Book"]);
  await click("Browse free resources");
  assert.deepEqual(titles(), ["CS50x", "Security Labs"]);
  const links = [...container.querySelectorAll("li a")];
  assert.deepEqual(links.map((link) => link.getAttribute("href")), [resources[0].url, resources[2].url]);
  for (const link of links) { assert.equal(link.getAttribute("target"), "_blank"); assert.equal(link.getAttribute("rel"), "noopener noreferrer"); }
});

test("an empty catalog has a distinct empty state", async () => {
  await render([]);
  assert.match(container.textContent!, /library is getting ready/);
  assert.equal(container.querySelector("input"), null);
});
