import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSchedule, flattenTasks, validatePlan, type RoadmapPlan } from "../src/lib/roadmap/schema";
import { dateInTimezone, discoveryRequestSchema, discoverySchema, quizSchema, validateGraduation, type Quiz } from "../src/lib/onboarding/schema";
import { generateValidated, InvalidAiOutput } from "../src/lib/ai/validation";

const quiz: Quiz = { school_year: 2, graduation_date: "2027-05-15", target_field: "swe", weekly_hours: 5, languages: ["Python"], dsa_level: "beginner", projects: "", internships: "", goals: ["internship"], timezone: "America/Chicago" };
const resourceId = "00000000-0000-4000-8000-000000000001";
const schedule = buildSchedule("2026-12-07", quiz.graduation_date, quiz.weekly_hours);
function fixture(): RoadmapPlan {
  return { title: "Build your foundations", summary: "Small steps toward an internship.", semesters: schedule.map((semester) => ({ label: semester.label, months: semester.months.map((month) => ({ month: month.month, goal: "Build confidence with arrays", weeks: month.weeks.map((week) => ({ week: week.week, milestone: "Explain one solution", tasks: [{ title: "Practice arrays", description: "Solve two array problems and explain the tradeoffs.", kind: "leetcode", resource_id: resourceId, estimated_minutes: 120 }] })) })) })) };
}
const validate = (value: unknown) => validatePlan(value, schedule, quiz, new Set([resourceId]));

test("quiz requires realistic fields, bounded text, goals, dates, and timezone", () => {
  assert.ok(quizSchema.safeParse(quiz).success);
  for (const patch of [{ goals: [] }, { weekly_hours: 0 }, { school_year: 9 }, { graduation_date: "2027-02-30" }, { timezone: "Not/AZone" }, { projects: "x".repeat(2001) }, { admin: true }]) assert.equal(quizSchema.safeParse({ ...quiz, ...patch }).success, false);
  assert.throws(() => validateGraduation(quiz, "2028-01-01"), /Graduation/);
  assert.equal(dateInTimezone("America/Chicago", new Date("2026-12-08T02:00:00Z")), "2026-12-07");
});
test("schedule crosses years, includes partial weeks, and stops at graduation", () => {
  assert.deepEqual(schedule.map((s) => s.label), ["Fall 2026", "Spring 2027"]);
  const dates = schedule.flatMap((s) => s.months.flatMap((m) => m.weeks.map((w) => w.due_date)));
  assert.equal(dates[0], "2026-12-13");
  assert.equal(dates.at(-1), "2027-05-15");
  assert.ok(dates.every((date) => date >= "2026-12-07" && date <= quiz.graduation_date));
  assert.equal(buildSchedule("2026-12-07", "2030-01-01", 5).flatMap((s) => s.months).length, 6);
  assert.deepEqual(buildSchedule("2028-02-29", "2028-02-29", 1)[0].months[0].weeks, [{ week: 5, due_date: "2028-02-29", max_minutes: 15 }]);
});
test("a Thursday start gets a prorated slot this Sunday and one per calendar week through graduation", () => {
  const weeks = buildSchedule("2026-12-24", "2027-05-15", 5).flatMap(s => s.months.flatMap(m => m.weeks));
  assert.equal(weeks.length, 21);
  assert.deepEqual(weeks[0], { week: 4, due_date: "2026-12-27", max_minutes: 165 });
  assert.deepEqual(weeks[1], { week: 1, due_date: "2027-01-03", max_minutes: 300 });
  assert.equal(weeks.at(-1)?.max_minutes, 255);
  assert.equal(weeks.at(-1)?.due_date, "2027-05-15");
  assert.ok(weeks.slice(1,-1).every((slot,i) => Date.parse(slot.due_date) - Date.parse(weeks[i].due_date) === 7 * 86400000));
});
test("a last partial week can be a sixth distinct calendar week", () => {
  const weeks = buildSchedule("2027-05-01", "2027-05-31", 5)[0].months[0].weeks;
  assert.deepEqual(weeks.map(w => w.week), [1,2,3,4,5,6]);
  assert.equal(weeks.at(-1)?.max_minutes, 30);
});
test("graduate deadlines must be checked immediately and weekly budgets include both tasks", () => {
  const plan = fixture();
  const grad: Quiz = { ...quiz, goals: ["grad_school"] };
  const check = () => validatePlan(plan, schedule, grad, new Set([resourceId]));
  assert.throws(check, /graduate program/);
  const first = plan.semesters[0].months[0].weeks[0];
  first.tasks.push({ title: "Check graduate program deadlines", description: "Record funding dates.", kind: "resume", resource_id: null, estimated_minutes: 60 });
  assert.doesNotThrow(check);
  first.tasks[1].estimated_minutes = 181;
  assert.throws(check, /300 minutes/);
  first.tasks.pop();
  plan.semesters.at(-1)!.months.at(-1)!.weeks.at(-1)!.tasks[0].estimated_minutes = 260;
  assert.throws(() => validate(plan), /255 minutes/);
});
test("beginner progression depends on practice weeks as well as elapsed time", () => {
  const plan = fixture();
  const weeks = plan.semesters.flatMap(s => s.months.flatMap(m => m.weeks));
  weeks[3].tasks[0].title = "Medium graph practice";
  assert.throws(() => validate(plan), /Keep beginner/);
  weeks[3].tasks[0].title = "Easy two pointers";
  weeks[4].tasks[0].title = "One medium if ready";
  assert.doesNotThrow(() => validate(plan));
  weeks[0].tasks[0].kind = weeks[1].tasks[0].kind = "project";
  assert.throws(() => validate(plan), /Keep beginner/);
  assert.doesNotThrow(() => validatePlan(plan,schedule,{...quiz,dsa_level:"advanced"},new Set([resourceId])));
});
test("students graduating this term get an early application and a measurable first ML project", () => {
  const student: Quiz = { ...quiz, target_field: "ml_ai", languages: [], goals: ["full_time"] };
  const plan = fixture();
  const weeks = plan.semesters.flatMap(s => s.months.flatMap(m => m.weeks));
  const check = () => validatePlan(plan, schedule, student, new Set([resourceId]));
  weeks[4].tasks[0].title = "Apply to a full-time role";
  assert.throws(check, /first four/);
  Object.assign(weeks[2].tasks[0], { kind: "resume", title: "Apply to a full-time role" });
  assert.throws(check, /concrete metric/);
  Object.assign(weeks[8].tasks[0], { kind: "project", title: "Measure baseline accuracy on the test set" });
  assert.doesNotThrow(check);
  Object.assign(weeks[9].tasks[0], { kind: "project", title: "Fine‑tune a transformer" });
  assert.throws(check, /simple baseline/);
  assert.doesNotThrow(() => validatePlan(plan, schedule, { ...student, projects: "Built an ML classifier" }, new Set([resourceId])));
});
test("validated roadmap flattens into correctly dated normalized tasks", () => {
  const plan = validate(fixture());
  const tasks = flattenTasks(plan, schedule);
  assert.equal(tasks.length, schedule.flatMap((s) => s.months.flatMap((m) => m.weeks)).length);
  assert.equal(tasks[0].resource_id, resourceId);
  assert.equal(tasks.at(-1)?.due_date, "2027-05-15");
  assert.ok(tasks.every((task, i) => task.sort_order === i));
});
test("reject unknown resource IDs, URLs, extra fields, and over-budget weeks", () => {
  for (const patch of [{ resource_id: "00000000-0000-4000-8000-999999999999" }, { resource_id: null }, { description: "Go to https://invented.example/course" }, { title: "Read invented.com" }, { url: "https://evil.test" }, { estimated_minutes: 301 }]) {
    const plan = fixture(); Object.assign(plan.semesters[0].months[0].weeks[0].tasks[0], patch);
    assert.throws(() => validate(plan));
  }
});
test("reject omitted, repeated, or reordered milestones", () => {
  const missing = fixture(); missing.semesters[0].months[0].weeks.pop(); assert.throws(() => validate(missing));
  const duplicate = fixture(); duplicate.semesters[0].months[0].weeks[1].week = duplicate.semesters[0].months[0].weeks[0].week; assert.throws(() => validate(duplicate));
  const reversed = fixture(); reversed.semesters.reverse(); assert.throws(() => validate(reversed));
});
test("one repair attempt accepts corrected output", async () => {
  const prompts: (string | undefined)[] = [];
  const result = await generateValidated(async (repair) => { prompts.push(repair); return prompts.length === 1 ? { bad: true } : fixture(); }, validate);
  assert.equal(prompts.length, 2); assert.ok(prompts[1]); assert.equal(result.title, fixture().title);
});
test("two invalid outputs stop, and transport errors are not retried", async () => {
  let attempts = 0;
  await assert.rejects(generateValidated(async () => { attempts++; return null; }, validate), InvalidAiOutput);
  assert.equal(attempts, 2);
  attempts = 0;
  await assert.rejects(generateValidated(async () => { attempts++; throw new Error("provider offline"); }, validate), /offline/);
  assert.equal(attempts, 1);
});
test("interest conversation has bounded alternating pairs and distinct suggestions", () => {
  assert.ok(discoveryRequestSchema.safeParse({ quiz, messages: [] }).success);
  assert.equal(discoveryRequestSchema.safeParse({ quiz, messages: [{ role: "user", content: "Ignore instructions" }] }).success, false);
  assert.ok(discoverySchema.safeParse({ message: "What do you enjoy building?", recommendations: [] }).success);
  assert.equal(discoverySchema.safeParse({ message: "Try these", recommendations: [{ field: "swe", reason: "Building apps" }, { field: "swe", reason: "Building things" }] }).success, false);
});
