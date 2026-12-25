import { z } from "zod";
import { plainText, type Quiz } from "../onboarding/schema";
import { shiftDate, weekBounds } from "../progress";
import type { Reservations } from "./deadlines";

const taskSchema = z.strictObject({
  title: plainText(160), description: plainText(300),
  kind: z.enum(["course", "project", "leetcode", "networking", "resume"]),
  resource_id: z.uuid().nullable(), estimated_minutes: z.number().int().min(15).max(4800),
});
const planSchema = (taskLimit: number) => z.strictObject({
  title: plainText(160), summary: plainText(600),
  semesters: z.array(z.strictObject({
    label: plainText(80),
    months: z.array(z.strictObject({
      month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), goal: plainText(240),
      weeks: z.array(z.strictObject({ week: z.number().int().min(1).max(6), milestone: plainText(200), tasks: z.array(taskSchema).min(1).max(taskLimit) })).min(1).max(6),
    })).min(1).max(6),
  })).min(1).max(3),
});
export const generatedRoadmapSchema = planSchema(2);
export const roadmapSchema = planSchema(48);
export type RoadmapPlan = z.infer<typeof roadmapSchema>;
export type Schedule = { label: string; months: { month: string; weeks: { week: number; due_date: string; max_minutes: number }[] }[] }[];
export type CatalogResource = { id: string; title: string; url: string; type: string; field: string; difficulty: string; cost: string };

// Six calendar months, shortened by graduation. Dates are deterministic, never invented by AI.
export function buildSchedule(today: string, graduation: string, weeklyHours: number): Schedule {
  const [year, month] = today.split("-").map(Number);
  const horizon = new Date(Date.UTC(year, month + 5, 0)).toISOString().slice(0, 10);
  const last = graduation < horizon ? graduation : horizon;
  const semesters: Schedule = [];
  // One slot per local Monday–Sunday week, grouped by its due date even across terms.
  for (let start = today; start <= last;) {
    const sunday = weekBounds(start).end;
    const due = sunday < last ? sunday : last;
    const days = (Date.parse(due) - Date.parse(start)) / 86400000 + 1;
    const maxMinutes = Math.max(15, Math.floor(weeklyHours * 4 * days / 7) * 15);
    const key = due.slice(0, 7);
    const first = new Date(`${key}-01T00:00:00Z`);
    const week = Math.ceil((Number(due.slice(8)) + (first.getUTCDay() + 6) % 7) / 7);
    const term = first.getUTCMonth() < 5 ? "Spring" : first.getUTCMonth() < 7 ? "Summer" : "Fall";
    const label = `${term} ${first.getUTCFullYear()}`;
    let semester = semesters.find((s) => s.label === label);
    if (!semester) { semester = { label, months: [] }; semesters.push(semester); }
    let group = semester.months.find((m) => m.month === key);
    if (!group) { group = { month: key, weeks: [] }; semester.months.push(group); }
    group.weeks.push({ week, due_date: due, max_minutes: maxMinutes });
    start = shiftDate(due, 1);
  }
  return semesters;
}

export function planningPriorities(quiz: Quiz, schedule: Schedule) {
  const slots = schedule.flatMap(s => s.months.flatMap(m => m.weeks));
  const nearGraduation = slots.at(-1)?.due_date === quiz.graduation_date;
  return {
    earlyApplications: quiz.goals.includes("full_time") && nearGraduation && slots.length >= 4,
    starterML: quiz.target_field === "ml_ai" && !quiz.languages.length && !quiz.projects.trim() && quiz.dsa_level === "beginner",
  };
}

export function validatePlan(raw: unknown, schedule: Schedule, quiz: Quiz, resourceIds: Set<string>, blocks: Reservations = new Map()): RoadmapPlan {
  const plan = generatedRoadmapSchema.parse(raw);
  if (plan.semesters.length !== schedule.length || plan.semesters.some((s, i) => s.months.length !== schedule[i].months.length)) throw new Error("Preserve the semester grouping from the supplied schedule.");
  const expected = schedule.flatMap((s) => s.months.map((m) => `${s.label}/${m.month}/${m.weeks.map((w) => w.week).join(",")}`));
  const actual = plan.semesters.flatMap((s) => s.months.map((m) => `${s.label}/${m.month}/${m.weeks.map((w) => w.week).join(",")}`));
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error("Use every semester, month, and week in the supplied schedule exactly once and in order.");
  const slots = schedule.flatMap(s => s.months.flatMap(m => m.weeks));
  const weeks = plan.semesters.flatMap(s => s.months.flatMap(m => m.weeks));
  for (const [index, slot] of slots.entries()) {
    const reserved = blocks.get(slot.due_date);
    if (!reserved?.length) continue;
    const week = weeks[index];
    if (reserved.reduce((sum, b) => sum + b.task.estimated_minutes, 0) === slot.max_minutes) {
      week.tasks = [];
      week.milestone = "Graduate application deadlines";
    }
    week.tasks.unshift(...reserved.map(b => b.task));
  }
  const tasks = weeks.flatMap(w => w.tasks);
  if (tasks.length > 48) throw new Error("Keep all weeks, with at most 48 tasks total.");
  const { earlyApplications, starterML } = planningPriorities(quiz, schedule);
  const issues: string[] = [];
  if (earlyApplications && !weeks.slice(0, 4).some(w => w.tasks.some(t => {
    const text = t.title + " " + t.description;
    return /\b(apply|submit|send)\b/i.test(text) && /\b(jobs?|roles?|positions?|openings?|employers?|full.?(?:time))\b/i.test(text);
  }))) issues.push("Include a task to apply to a full-time role within the first four scheduled weeks.");
  if (starterML) {
    const work = tasks.map(t => t.title + " " + t.description).join(" ");
    if (/\b(transformers?|llms?|fine.?(?:tun\w+)|deep learning)\b/i.test(work))
      issues.push("Keep this first ML project to a simple baseline, evaluation and error analysis. Omit advanced models.");
    if (weeks.length >= 8 && quiz.weekly_hours >= 3 && !/\b(accuracy|precision|recall|f1|mae|rmse|mse|metrics?|confusion matrix)\b/i.test(work))
      issues.push("Include a task to measure the baseline on held-out data with a concrete metric such as accuracy.");
  }
  if (issues.length) throw new Error(issues.join(" "));
  let practiceWeeks = 0;
  for (const [index, week] of weeks.entries()) {
    const slot = slots[index];
    const limit = Math.min(slot.max_minutes, quiz.weekly_hours * 60);
    if (week.tasks.reduce((sum, task) => sum + task.estimated_minutes, 0) > limit) throw new Error(`Tasks due ${slot.due_date} exceed the combined budget of ${limit} minutes.`);
    if (index === 0 && quiz.goals.includes("grad_school") && !blocks.has(slot.due_date) && !week.tasks.some(task => {
      const text = task.title + " " + task.description;
      return /\b(deadlines?|due dates?|cutoffs?)\b/i.test(text) && /\b(grad(?:uate)?|admissions?|programs?|universit(?:y|ies)|masters?|phd)\b/i.test(text);
    })) throw new Error("Include a first-week task to check graduate program application deadlines.");
    for (const task of week.tasks) {
      if (task.resource_id !== null && !resourceIds.has(task.resource_id)) throw new Error("Unknown resource_id. Use only the supplied catalog IDs.");
      if (["course", "leetcode"].includes(task.kind) && task.resource_id === null) throw new Error("Course and LeetCode tasks require a catalog resource_id.");
      if (quiz.dsa_level === "beginner" && task.kind === "leetcode" && (index < 4 || practiceWeeks < 3)
        && /\b(medium|hard|advanced|trees?|graphs?|dynamic programming|dp|backtracking|heaps?|tries|bfs|dfs)\b/i.test(task.title + " " + task.description)) {
        throw new Error(`Keep beginner practice due ${slot.due_date} easy. Start with arrays, strings and hash maps for at least three practice weeks before increasing difficulty.`);
      }
    }
    if (week.tasks.some(task => task.kind === "leetcode")) practiceWeeks++;
  }
  return blocks.size ? roadmapSchema.parse(plan) : plan;
}

export function flattenTasks(plan: RoadmapPlan, schedule: Schedule, blocks: Reservations = new Map()) {
  let order = 0;
  return plan.semesters.flatMap((semester, si) => semester.months.flatMap((month, mi) => month.weeks.flatMap((week, wi) => {
    const due = schedule[si].months[mi].weeks[wi].due_date;
    const reserved = blocks.get(due);
    return week.tasks.map((task, i) => ({
      ...task, semester: si + 1, month: Number(month.month.slice(5)), week: week.week,
      due_date: reserved?.[i]?.due ?? due, sort_order: order++,
    }));
  })));
}
