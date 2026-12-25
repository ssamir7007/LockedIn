import { test } from "node:test";
import assert from "node:assert/strict";
import { dashboardProgress, taskStreak, upcomingMilestones, weekBounds, type RoadmapTask } from "../src/lib/progress";
import { adjustmentInput, completionInput } from "../src/lib/task-input";
import type { RoadmapPlan } from "../src/lib/roadmap/schema";

function task(id: string, due: string | null, completed = false): RoadmapTask {
  return { id, roadmap_id: "roadmap", title: id, description: "Practice", kind: "project", resource_id: null, semester: 1, month: 12, week: 1, due_date: due, sort_order: Number(id) || 0, estimated_minutes: 60, completed, completed_at: completed ? "2026-12-07T16:00:00Z" : null };
}
test("week boundaries use Monday–Sunday across year changes", () => {
  assert.deepEqual(weekBounds("2027-01-01"), { start: "2026-12-28", end: "2027-01-03" });
  assert.deepEqual(weekBounds("2026-12-07"), { start: "2026-12-07", end: "2026-12-13" });
  assert.deepEqual(weekBounds("2026-12-13"), { start: "2026-12-07", end: "2026-12-13" });
});
test("daily focus sorts overdue first, excludes completed tasks, and limits to three", () => {
  const tasks = [task("1", "2026-12-07"), task("2", "2026-12-01"), task("3", "2026-12-02", true), task("4", "2026-12-03"), task("5", "2026-12-04"), task("6", "2026-12-14")];
  const result = dashboardProgress(tasks, tasks, "2026-12-07", "UTC");
  assert.deepEqual(result.todayTasks.map((t) => t.id), ["2", "4", "5"]);
  assert.equal(result.overdue, 3); assert.equal(result.percentage, 17);
});
test("weekly progress uses scheduled dates, independent of completion dates", () => {
  const tasks = [task("1", "2026-12-06", true), task("2", "2026-12-07", true), task("3", "2026-12-13"), task("4", "2026-12-14")];
  const result = dashboardProgress(tasks, tasks, "2026-12-07", "UTC");
  assert.equal(result.scheduled.length, 2); assert.equal(result.weeklyDone, 1); assert.equal(result.weeklyPercentage, 50);
});
test("empty and finished plans never divide by zero or suggest finished work", () => {
  const empty = dashboardProgress([], [], "2026-12-07", "UTC");
  assert.equal(empty.percentage, 0); assert.equal(empty.weeklyPercentage, 0);
  assert.deepEqual(empty.todayTasks, []);
  const finished = dashboardProgress([task("1", "2026-12-08", true)], [], "2026-12-07", "UTC");
  assert.equal(finished.percentage, 100); assert.deepEqual(finished.todayTasks, []);
});
test("ahead-of-schedule suggestions use the next incomplete tasks", () => {
  const result = dashboardProgress([task("1", null), task("2", "2026-12-14")], [], "2026-12-07", "UTC");
  assert.equal(result.isAhead, true); assert.equal(result.todayTasks[0].id, "2");
});
test("daily focus keeps next week's tasks out until this week's work is finished", () => {
  const tasks = [task("1", "2026-12-27"), task("2", "2027-01-03")];
  assert.deepEqual(dashboardProgress(tasks, tasks, "2026-12-24", "UTC").todayTasks.map(t => t.id), ["1"]);
  tasks[0].completed = true;
  assert.deepEqual(dashboardProgress(tasks, tasks, "2026-12-24", "UTC").todayTasks.map(t => t.id), ["2"]);
});
test("streak uses local dates, deduplicates days, includes yesterday grace, and respects undo", () => {
  const completions = ["2026-12-08T02:00:00Z", "2026-12-07T19:00:00Z", "2026-12-07T02:00:00Z", "2026-12-06T02:00:00Z"].map((completed_at) => ({ completed: true, completed_at }));
  assert.equal(taskStreak(completions, "2026-12-07", "America/Chicago").count, 3);
  assert.equal(taskStreak(completions, "2026-12-08", "America/Chicago").count, 3);
  assert.equal(taskStreak(completions, "2026-12-09", "America/Chicago").count, 0);
  assert.equal(taskStreak(completions.map((t) => ({ ...t, completed: false })), "2026-12-07", "America/Chicago").count, 0);
});
test("streak handles daylight saving and ignores future completions", () => {
  const completions = ["2026-03-08T07:30:00Z", "2026-03-09T05:30:00Z", "2026-03-10T05:30:00Z"].map((completed_at) => ({ completed: true, completed_at }));
  assert.equal(taskStreak(completions, "2026-03-09", "America/Chicago").count, 2);
});
test("milestones exclude overdue and finished groups", () => {
  const plan = { title: "Plan", summary: "Go", semesters: [{ label: "Fall 2026", months: [{ month: "2026-12", goal: "Learn", weeks: [{ week: 1, milestone: "Learn arrays", tasks: [] }, { week: 2, milestone: "Build a project", tasks: [] }] }] }] } as RoadmapPlan;
  const tasks = [task("1", "2026-12-07", true), { ...task("2", "2026-12-14"), week: 2 }];
  const milestones = upcomingMilestones(plan, tasks, "2026-12-07");
  assert.equal(milestones.length, 1); assert.equal(milestones[0].title, "Build a project");
});
test("task and adjustment inputs reject privilege fields and invalid values", () => {
  assert.ok(completionInput.safeParse({ completed: true, expected_completed: false }).success);
  assert.equal(completionInput.safeParse({ completed: "true", expected_completed: false }).success, false);
  assert.equal(completionInput.safeParse({ completed: true, expected_completed: false, user_id: "other" }).success, false);
  assert.equal(adjustmentInput.safeParse({ weekly_hours: 0, instructions: "" }).success, false);
  assert.equal(adjustmentInput.safeParse({ weekly_hours: 5, instructions: "x".repeat(1001) }).success, false);
});
