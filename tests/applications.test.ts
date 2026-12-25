import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { applicationInput, applicationUpdate, countdown, type Application } from "../src/lib/applications";
import { reserveDeadlines } from "../src/lib/roadmap/deadlines";
import { buildSchedule, flattenTasks, validatePlan, type Schedule } from "../src/lib/roadmap/schema";
import { generateRoadmap } from "../src/lib/roadmap/generate";
import type { Quiz } from "../src/lib/onboarding/schema";
import { shiftDate } from "../src/lib/progress";

const today = "2026-12-07";
const quiz: Quiz = { graduation_date:"2027-05-15", timezone:"UTC", goals:["internship"], school_year: 2,
  languages:["Python"], dsa_level:"beginner", projects:"", internships:"", target_field:"swe", weekly_hours:5 };
const schedule = buildSchedule(today, quiz.graduation_date, 5);
const school: Application = { id:"10000000-0000-4000-8000-000000000001", updated_at:"2026-12-07T12:00:00+00:00",
  school:"Example University", program:"MS in CS", deadline:"2027-01-15", submitted:false };
function sample(slots: Schedule) {
  return { title:"Software engineering", summary:"Build and document a small app.", semesters: slots.map(s => ({
    label:s.label, months:s.months.map(m => ({ month:m.month, goal:"Build foundations", weeks:m.weeks.map(w => ({
      week:w.week, milestone:"One test", tasks:[{ title:"Add tests", description:"Test a component", kind:"project",
        resource_id:null, estimated_minutes:w.max_minutes }]
    })) }))
  })) };
}

test("application inputs reject URLs, forged ownership, bad dates and stale-key omissions", () => {
  assert.equal(applicationUpdate.safeParse(school).success, true);
  for (const input of [{ school:" " }, { program:"example.com" }, { deadline:"2027-02-29" }, { user_id:school.id }, { updated_at:undefined }]) {
    assert.equal(applicationUpdate.safeParse({ ...school, ...input }).success, false);
  }
  assert.equal(applicationInput.safeParse(school).success, false);
  assert.equal(countdown("2027-01-01", "2026-12-31"), "Due tomorrow");
});
test("a Friday cutoff produces exact weekday tasks and leaves only the unreserved minutes for AI", () => {
  const { available, blocks } = reserveDeadlines([school],today,schedule);
  const plan = validatePlan(sample(available),schedule,quiz,new Set(),blocks);
  const tasks = flattenTasks(plan,schedule,blocks);
  const reserved = tasks.filter(t => t.title.includes(school.school));
  assert.deepEqual(reserved.map(t => t.due_date),["2026-12-18","2027-01-13"]);
  assert.ok(reserved.every(t => t.description.includes(school.program) && t.description.includes(school.deadline)));
  const raw = sample(available);
  raw.semesters[0].months[0].weeks[1].tasks[0].estimated_minutes++;
  assert.throws(() => validatePlan(raw,schedule,quiz,new Set(),blocks), /budget/);
});
test("same-day, simultaneous and out-of-window deadlines preserve the horizon and skip submitted or past schools", () => {
  const { blocks, schools, available } = reserveDeadlines([school, { ...school, deadline:today },
    { ...school, school:"Second", deadline:"2027-01-16" }, { ...school, deadline:"2027-06-01" },
    { ...school, school:"Past", deadline:"2026-12-06" }, { ...school, school:"Sent", submitted:true }],today,schedule);
  assert.equal(schools.length,4);
  assert.equal(blocks.get("2026-12-13")![0].due,today);
  assert.equal(blocks.get("2027-01-17")!.length,2);
  const tasks = flattenTasks(validatePlan(sample(available),schedule,quiz,new Set(),blocks),schedule,blocks);
  assert.ok(tasks.every(t => t.due_date >= today && t.due_date <= quiz.graduation_date));
  assert.equal(tasks.filter(t => t.title.startsWith("Review and submit")).length,3);
});
test("a one-day plan favors today's deadline and warns when mandatory tasks cannot fit", () => {
  const short = buildSchedule(today,today,1);
  const urgent = { ...school, deadline:today };
  const { available,blocks } = reserveDeadlines([urgent],today,short);
  const tasks = flattenTasks(validatePlan(sample(available),short,quiz,new Set(),blocks),short,blocks);
  assert.equal(tasks.length,1);
  assert.match(tasks[0].title, /Review and submit/);
  assert.throws(() => reserveDeadlines([urgent, { ...urgent, school:"Second" }],today,short), /overlapping/);
});
test("the provider receives only active school data and the server adds dated tasks even if the model omits them", async t => {
  const oldKey = process.env.AI_API_KEY;
  process.env.AI_API_KEY = "test";
  t.after(() => { if (oldKey === undefined) delete process.env.AI_API_KEY; else process.env.AI_API_KEY = oldKey; });
  const start = new Date().toISOString().slice(0,10);
  const deadline = shiftDate(start,36);
  const db = {
    from(name:string) {
      const chain = { select: () => name === "resources" ? { data:[{id:school.id,title:"Example",field:"swe",type:"course"}] } : chain,
        eq(key:string,value:string) { assert.equal(key,"user_id"); assert.equal(value,"owner"); return chain; },
        order: () => chain, data:[{ ...school,deadline }, { ...school,school:"Already submitted",deadline,submitted:true }] };
      return chain;
    },
    rpc: async () => ({data:true}),
  } as unknown as SupabaseClient;
  let sent;
  t.mock.method(globalThis,"fetch",async (_url:string, init:RequestInit) => {
    const input = JSON.parse(JSON.parse(String(init.body)).messages.at(-1).content);
    sent = input.graduate_applications;
    return Response.json({id:"test",object:"chat.completion",created:1,model:"openai/gpt-oss-120b",
      choices:[{index:0,message:{role:"assistant",content:JSON.stringify(sample(input.schedule))},finish_reason:"stop"}]});
  });
  const {tasks} = await generateRoadmap(db,"owner",{...quiz,graduation_date:shiftDate(start,56)},new AbortController().signal);
  assert.deepEqual(sent,[{school:school.school,program:school.program,deadline}]);
  assert.ok(tasks.some(t => t.title.includes(school.school) && t.due_date === shiftDate(deadline,-2)));
});
