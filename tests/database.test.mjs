import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

// Real PostgreSQL engine, with only Supabase's auth schema/roles stubbed.
// Does not replace a full Supabase Auth/PostgREST integration test.
const db = new PGlite();
const alice = "10000000-0000-4000-8000-000000000001";
const bob = "10000000-0000-4000-8000-000000000002";
const roadmap = "20000000-0000-4000-8000-000000000001";
const session = "30000000-0000-4000-8000-000000000001";
const owned = ["roadmaps", "roadmap_tasks", "leetcode_logs", "interview_sessions", "interview_messages"];

async function asUser(user, callback, role = "authenticated") {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? ""]);
    return callback(tx);
  });
}

before(async () => {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users(id uuid primary key, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  for (const file of (await readdir("supabase/migrations")).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  }
  const seed = await readFile("supabase/seed.sql", "utf8");
  const migratedCatalog = (await db.query("select * from public.resources order by id")).rows;
  assert.equal(migratedCatalog.length, 13, "migration populates existing databases without a reset or reseed");
  await db.exec(seed);
  await db.exec(seed); // Seed is idempotent.
  assert.deepEqual((await db.query("select * from public.resources order by id")).rows, migratedCatalog);
  await db.query("insert into auth.users(id, raw_user_meta_data) values ($1, $2), ($3, $4)", [alice, { full_name: "Alice" }, bob, { full_name: "Bob" }]);
  await asUser(alice, async (tx) => {
    await tx.query("insert into public.roadmaps(id, user_id, field, plan) values ($1, $2, 'swe', '{}')", [roadmap, alice]);
    await tx.query("insert into public.roadmap_tasks(user_id, roadmap_id, title, kind, semester, month, week) values ($1, $2, 'Learn arrays', 'leetcode', 1, 1, 1)", [alice, roadmap]);
    await tx.query("insert into public.leetcode_logs(user_id, title, url, difficulty, topic) values ($1, 'Two Sum', 'https://leetcode.com/problems/two-sum/', 'easy', 'Arrays')", [alice]);
    await tx.query("insert into public.interview_sessions(id, user_id, kind) values ($1, $2, 'dsa')", [session, alice]);
    await tx.query("insert into public.interview_messages(user_id, session_id, role, content, sequence) values ($1, $2, 'user', 'Hello', 0)", [alice, session]);
  });
});
after(() => db.close());

test("practice sessions preserve repeat attempts, reject duplicate IDs, and enforce stale edit/delete checks", async () => {
  const id = "70000000-0000-4000-8000-000000000001";
  const original = await asUser(bob, async (tx) => (await tx.query("insert into public.leetcode_logs(id,user_id,title,url,difficulty,topic,status,practiced_on,notes) values ($1,$2,'Two Sum','https://leetcode.com/problems/two-sum/','easy','Arrays','attempted','2026-12-06','First try') returning updated_at::text", [id, bob])).rows[0]);
  await assert.rejects(asUser(bob, (tx) => tx.query("insert into public.leetcode_logs(id,user_id,title,url,difficulty,topic) values ($1,$2,'Two Sum','https://leetcode.com/problems/two-sum/','easy','Arrays')", [id, bob])), /duplicate key/);
  const changed = await asUser(bob, async (tx) => (await tx.query("update public.leetcode_logs set status='solved',notes='Hash map' where id=$1 and user_id=$2 and updated_at=$3 returning updated_at::text", [id, bob, original.updated_at])).rows);
  assert.equal(changed.length, 1);
  await asUser(bob, async (tx) => {
    assert.equal((await tx.query("update public.leetcode_logs set notes='Stale edit' where id=$1 and updated_at=$2 returning id", [id, original.updated_at])).rows.length, 0);
    assert.equal((await tx.query("delete from public.leetcode_logs where id=$1 and updated_at=$2 returning id", [id, original.updated_at])).rows.length, 0);
    const revisit = await tx.query("insert into public.leetcode_logs(user_id,title,url,difficulty,topic,status,practiced_on,notes) values ($1,'Two Sum','https://leetcode.com/problems/two-sum/','easy','Arrays','review','2026-12-07','Revisit') returning id", [bob]);
    assert.equal((await tx.query("select id from public.leetcode_logs where user_id=$1", [bob])).rows.length, 2);
    await tx.query("delete from public.leetcode_logs where id=$1", [revisit.rows[0].id]);
  });
  await asUser(alice, async (tx) => assert.equal((await tx.query("delete from public.leetcode_logs where id=$1 returning id", [id])).rows.length, 0));
  await asUser(bob, async (tx) => assert.equal((await tx.query("delete from public.leetcode_logs where id=$1 and updated_at=$2 returning id", [id, changed[0].updated_at])).rows.length, 1));
});

test("all eight application tables enable RLS", async () => {
  const { rows } = await db.query("select relname, relrowsecurity from pg_class join pg_namespace n on n.oid = relnamespace where n.nspname = 'public' and relkind = 'r'");
  assert.equal(rows.length, 8);
  assert.ok(rows.every((row) => row.relrowsecurity));
});

test("signup trigger creates private profiles and owners can edit theirs", async () => {
  await asUser(alice, async (tx) => {
    const { rows } = await tx.query("select id, full_name from public.profiles");
    assert.deepEqual(rows, [{ id: alice, full_name: "Alice" }]);
    assert.equal((await tx.query("update public.profiles set weekly_hours = 8 where id = $1 returning id", [alice])).rows.length, 1);
    assert.equal((await tx.query("update public.profiles set full_name = 'Hacked' where id = $1 returning id", [bob])).rows.length, 0);
  });
  await assert.rejects(asUser(alice, (tx) => tx.query("update public.profiles set id = $1 where id = $2", [bob, alice])), /row-level security/);
});

test("graduate deadlines are owner-only, reject duplicates and invalidate in-flight adjustments", async () => {
  const add = "insert into public.grad_applications(user_id,school,deadline) values ($1, 'Example University', '2027-01-15') returning id";
  const revision = async () => Number((await db.query("select revision from public.roadmaps where id=$1", [roadmap])).rows[0].revision);
  const before = await revision();
  const id = (await asUser(alice, tx => tx.query(add, [alice]))).rows[0].id;
  await assert.rejects(asUser(bob, tx => tx.query(add, [alice])), /row-level security/);
  await assert.rejects(asUser(alice, tx => tx.query(add, [alice])), /duplicate key/);
  await asUser(bob, async tx => {
    assert.equal((await tx.query("select * from public.grad_applications")).rows.length, 0);
    assert.equal((await tx.query("update public.grad_applications set submitted=true returning id")).rows.length, 0);
    assert.equal((await tx.query("delete from public.grad_applications returning id")).rows.length, 0);
  });
  await asUser(alice, async tx => {
    assert.equal((await tx.query("update public.grad_applications set submitted=true where id=$1 returning submitted", [id])).rows[0].submitted, true);
    assert.equal((await tx.query("delete from public.grad_applications where id=$1 returning id", [id])).rows.length, 1);
  });
  assert.equal(await revision(), before + 3);
});

test("owner CRUD works and another user cannot read, update, or delete rows", async () => {
  for (const table of owned) {
    await asUser(alice, async (tx) => {
      assert.equal((await tx.query(`select * from public.${table}`)).rows.length, 1, table);
      assert.equal((await tx.query(`update public.${table} set user_id = user_id returning id`)).rows.length, 1, table);
    });
    await asUser(bob, async (tx) => {
      assert.equal((await tx.query(`select * from public.${table}`)).rows.length, 0, table);
      assert.equal((await tx.query(`update public.${table} set user_id = $1 returning id`, [bob])).rows.length, 0, table);
      assert.equal((await tx.query(`delete from public.${table} returning id`)).rows.length, 0, table);
    });
    await assert.rejects(asUser(alice, (tx) => tx.query(`update public.${table} set user_id = $1`, [bob])), /row-level security/, table);
  }
});

test("forged ownership on insert is denied on every owned table", async () => {
  const inserts = [
    ["insert into public.roadmaps(user_id, field, plan) values ($1, 'swe', '{}')", [alice]],
    ["insert into public.roadmap_tasks(user_id, roadmap_id, title, kind, semester, month, week) values ($1, $2, 'Bad', 'course', 1, 1, 1)", [alice, roadmap]],
    ["insert into public.leetcode_logs(user_id, title, url, difficulty, topic) values ($1, 'Bad', 'https://leetcode.com/problems/two-sum/', 'easy', 'Arrays')", [alice]],
    ["insert into public.interview_sessions(user_id, kind) values ($1, 'dsa')", [alice]],
    ["insert into public.interview_messages(user_id, session_id, role, content, sequence) values ($1, $2, 'user', 'Bad', 1)", [alice, session]],
  ];
  for (const [sql, args] of inserts) await assert.rejects(asUser(bob, (tx) => tx.query(sql, args)), /row-level security/);
});

test("composite foreign keys block cross-user parent references", async () => {
  await assert.rejects(asUser(bob, (tx) => tx.query("insert into public.roadmap_tasks(user_id, roadmap_id, title, kind, semester, month, week) values ($1, $2, 'Bad', 'project', 1, 1, 1)", [bob, roadmap])), /foreign key/);
  await assert.rejects(asUser(bob, (tx) => tx.query("insert into public.interview_messages(user_id, session_id, role, content, sequence) values ($1, $2, 'user', 'Bad', 1)", [bob, session])), /foreign key/);
});

test("resources are authenticated-read-only and tasks reject invented IDs", async () => {
  await asUser(alice, async (tx) => {
    const resources = (await tx.query("select * from public.resources")).rows;
    assert.equal(resources.length, 13);
    assert.deepEqual([...new Set(resources.map((resource) => resource.field))].sort(), ["data", "ml_ai", "security", "swe", "undecided", "web3"]);
  });
  await assert.rejects(asUser(alice, (tx) => tx.exec("update public.resources set title = 'Invented'")), /permission denied/);
  await assert.rejects(asUser(alice, (tx) => tx.exec("delete from public.resources")), /permission denied/);
  await assert.rejects(asUser(alice, (tx) => tx.exec("update public.roadmap_tasks set resource_id = '99999999-0000-4000-8000-000000000001'")), /foreign key/);
});

test("anonymous clients cannot access any application table or private functions", async () => {
  for (const table of ["profiles", "resources", "grad_applications", ...owned]) {
    await assert.rejects(asUser(null, (tx) => tx.query(`select * from public.${table}`), "anon"), /permission denied/);
  }
  await assert.rejects(asUser(alice, (tx) => tx.exec("select private.handle_new_user()")), /permission denied/);
});

test("completion timestamps follow the completed flag", async () => {
  await asUser(alice, async (tx) => {
    const { rows } = await tx.query("update public.roadmap_tasks set completed = true returning completed_at");
    assert.ok(rows[0].completed_at);
    const undone = await tx.query("update public.roadmap_tasks set completed = false returning completed_at");
    assert.equal(undone.rows[0].completed_at, null);
  });
});

test("invalid problem URLs and duplicate active roadmaps are rejected", async () => {
  await assert.rejects(asUser(alice, (tx) => tx.exec("update public.leetcode_logs set url = 'https://leetcode.com.evil.test/problems/two-sum/'")), /check constraint/);
  await assert.rejects(asUser(alice, (tx) => tx.query("insert into public.roadmaps(user_id, field, plan) values ($1, 'swe', '{}')", [alice])), /unique constraint/);
});

test("owner deletion cascades to roadmap tasks and interview messages", async () => {
  await asUser(alice, async (tx) => {
    assert.equal((await tx.query("delete from public.roadmaps returning id")).rows.length, 1);
    assert.equal((await tx.query("select * from public.roadmap_tasks")).rows.length, 0);
    assert.equal((await tx.query("delete from public.interview_sessions returning id")).rows.length, 1);
    assert.equal((await tx.query("select * from public.interview_messages")).rows.length, 0);
  });
});

test("daily quota accepts exactly 30 attempts per user and cannot be reset by clients", async () => {
  for (let i = 0; i < 32; i++) {
    const { rows } = await asUser(alice, (tx) => tx.query("select public.reserve_ai_request() as allowed"));
    assert.equal(rows[0].allowed, i < 30);
  }
  assert.equal((await asUser(bob, (tx) => tx.query("select public.reserve_ai_request() as allowed"))).rows[0].allowed, true);
  await assert.rejects(asUser(alice, (tx) => tx.exec("delete from private.ai_daily_usage")), /permission denied/);
  await assert.rejects(asUser(alice, (tx) => tx.exec("update private.ai_daily_usage set requests = 1")), /permission denied/);
  await assert.rejects(asUser(null, (tx) => tx.exec("select public.reserve_ai_request()"), "anon"), /permission denied/);
  await db.query("update private.ai_daily_usage set usage_date = usage_date - 1 where user_id = $1", [alice]);
  assert.equal((await asUser(alice, (tx) => tx.query("select public.reserve_ai_request() as allowed"))).rows[0].allowed, true);
});

const quiz = { school_year: 2, graduation_date: "2027-05-15", target_field: "swe", weekly_hours: 5, languages: ["Python"], dsa_level: "beginner", projects: "", internships: "", goals: ["internship"], timezone: "America/Chicago" };
const task = { title: "Learn arrays", description: "Practice", kind: "leetcode", resource_id: "00000000-0000-4000-8000-000000000001", semester: 1, month: 12, week: 1, due_date: "2026-12-07", sort_order: 0, estimated_minutes: 60 };

test("failed task insertion rolls back profile, roadmap, and earlier tasks", async () => {
  await assert.rejects(asUser(bob, (tx) => tx.query("select public.save_initial_roadmap($1, $2, $3)", [quiz, { title: "My plan" }, [task, { ...task, resource_id: "00000000-0000-4000-8000-999999999999" }]])), /foreign key/);
  await asUser(bob, async (tx) => {
    assert.equal((await tx.query("select * from public.roadmaps")).rows.length, 0);
    assert.equal((await tx.query("select * from public.roadmap_tasks")).rows.length, 0);
    assert.equal((await tx.query("select onboarding_completed from public.profiles")).rows[0].onboarding_completed, false);
  });
});

test("roadmap save is atomic, owner-bound, and idempotent", async () => {
  const save = () => asUser(bob, (tx) => tx.query("select public.save_initial_roadmap($1, $2, $3) as id", [quiz, { title: "My plan" }, [task]]));
  const first = await save(); const second = await save();
  assert.equal(first.rows[0].id, second.rows[0].id);
  await asUser(bob, async (tx) => {
    assert.equal((await tx.query("select * from public.roadmaps")).rows.length, 1);
    const tasks = (await tx.query("select * from public.roadmap_tasks")).rows;
    assert.equal(tasks.length, 1); assert.equal(tasks[0].user_id, bob);
    assert.equal((await tx.query("select onboarding_completed from public.profiles")).rows[0].onboarding_completed, true);
  });
  await asUser(alice, async (tx) => assert.equal((await tx.query("select * from public.roadmaps")).rows.length, 0));
});

test("completion RPC enforces ownership, preserves repeated timestamps, and increments revision only on changes", async () => {
  const { rows: tasks } = await asUser(bob, (tx) => tx.query("select * from public.roadmap_tasks"));
  const id = tasks[0].id;
  await assert.rejects(asUser(alice, (tx) => tx.query("select * from public.set_task_completion($1, true, false)", [id])), /Task not found/);
  await assert.rejects(asUser(null, (tx) => tx.query("select * from public.set_task_completion($1, true, false)", [id]), "anon"), /permission denied/);
  const initial = (await asUser(bob, (tx) => tx.query("select revision from public.roadmaps"))).rows[0].revision;
  const done = await asUser(bob, (tx) => tx.query("select * from public.set_task_completion($1, true, false)", [id]));
  const repeated = await asUser(bob, (tx) => tx.query("select * from public.set_task_completion($1, true, false)", [id]));
  assert.equal(done.rows[0].completed, true);
  assert.deepEqual(repeated.rows[0].completed_at, done.rows[0].completed_at);
  const revision = (await asUser(bob, (tx) => tx.query("select revision from public.roadmaps"))).rows[0].revision;
  assert.equal(Number(revision), Number(initial) + 1);
  const undone = await asUser(bob, (tx) => tx.query("select * from public.set_task_completion($1, false, true)", [id]));
  assert.equal(undone.rows[0].completed, false); assert.equal(undone.rows[0].completed_at, null);
});

test("adjustments reject stale revisions and roll back archive on invalid task insertion", async () => {
  const current = (await asUser(bob, (tx) => tx.query("select * from public.roadmaps where status = 'active'"))).rows[0];
  const replace = (revision, items) => asUser(bob, (tx) => tx.query("select public.replace_roadmap($1, $2, $3, $4, $5)", [current.id, revision, quiz, { title: "Adjusted plan" }, items]));
  await assert.rejects(replace(Number(current.revision) - 1, [task]), /Progress changed/);
  await assert.rejects(replace(current.revision, [{ ...task, resource_id: "00000000-0000-4000-8000-999999999999" }]), /foreign key/);
  const preserved = (await asUser(bob, (tx) => tx.query("select * from public.roadmaps"))).rows;
  assert.equal(preserved.length, 1); assert.equal(preserved[0].status, "active"); assert.equal(preserved[0].id, current.id);
  await assert.rejects(asUser(alice, (tx) => tx.query("select public.replace_roadmap($1, $2, $3, $4, $5)", [current.id, current.revision, quiz, { title: "Bad" }, [task]])), /Progress changed/);
});

test("successful adjustment preserves completed history and freezes archived checklists", async () => {
  const taskId = (await asUser(bob, (tx) => tx.query("select id from public.roadmap_tasks"))).rows[0].id;
  await asUser(bob, (tx) => tx.query("select * from public.set_task_completion($1, true, false)", [taskId]));
  const current = (await asUser(bob, (tx) => tx.query("select * from public.roadmaps where status = 'active'"))).rows[0];
  const result = await asUser(bob, (tx) => tx.query("select public.replace_roadmap($1, $2, $3, $4, $5) as id", [current.id, current.revision, { ...quiz, weekly_hours: 3 }, { title: "Adjusted plan" }, [task]]));
  assert.notEqual(result.rows[0].id, current.id);
  await asUser(bob, async (tx) => {
    const plans = (await tx.query("select * from public.roadmaps order by version")).rows;
    assert.equal(plans.length, 2); assert.equal(plans[0].status, "archived"); assert.equal(plans[1].status, "active"); assert.equal(plans[1].version, 2);
    assert.equal((await tx.query("select completed from public.roadmap_tasks where id = $1", [taskId])).rows[0].completed, true);
    assert.equal((await tx.query("select weekly_hours from public.profiles")).rows[0].weekly_hours, 3);
  });
  await assert.rejects(asUser(bob, (tx) => tx.query("select * from public.set_task_completion($1, false, true)", [taskId])), /archived/);
  await assert.rejects(asUser(bob, (tx) => tx.query("select public.replace_roadmap($1, $2, $3, $4, $5)", [current.id, current.revision, quiz, { title: "Duplicate" }, [task]])), /Progress changed/);
});

const interview = "80000000-0000-4000-8000-000000000001";
const firstRequest = "80000000-0000-4000-8000-000000000002";
const secondRequest = "80000000-0000-4000-8000-000000000003";
const firstLease = "80000000-0000-4000-8000-000000000004";
const secondLease = "80000000-0000-4000-8000-000000000005";
const thirdLease = "80000000-0000-4000-8000-000000000006";
const interviewHash = "a".repeat(64);
const claimInterview = (user, request, sequence, lease, hash = interviewHash) => asUser(user, (tx) => tx.query("select public.claim_interview_turn($1,$2,$3,$4,$5) as claimed", [interview, request, hash, sequence, lease]));
const commitInterview = (request, sequence, lease, answer, reply, report = null) => asUser(bob, (tx) => tx.query("select public.commit_interview_turn($1,$2,$3,$4,$5,$6,$7,$8)", [interview, request, interviewHash, sequence, answer, reply, report, lease]));

test("interview leases enforce ownership, serialize generation, and replay committed requests", async () => {
  await asUser(bob, (tx) => tx.query("insert into public.interview_sessions(id,user_id,kind) values($1,$2,'behavioral')", [interview, bob]));
  await assert.rejects(claimInterview(alice, firstRequest, 0, firstLease), /Session not found/);
  await assert.rejects(asUser(null, (tx) => tx.query("select public.claim_interview_turn($1,$2,$3,0,$4)", [interview, firstRequest, interviewHash, firstLease]), "anon"), /permission denied/);
  assert.equal((await claimInterview(bob, firstRequest, 0, firstLease)).rows[0].claimed, true);
  await assert.rejects(claimInterview(bob, secondRequest, 0, secondLease), /busy/);
  await commitInterview(firstRequest, 0, firstLease, null, "Tell me about a time you worked through a disagreement?");
  assert.equal((await claimInterview(bob, firstRequest, 0, secondLease)).rows[0].claimed, false);
  await assert.rejects(claimInterview(bob, firstRequest, 0, secondLease, "b".repeat(64)), /Request changed/);
  await assert.rejects(claimInterview(bob, secondRequest, 0, secondLease), /Conversation changed/);
  assert.equal((await asUser(bob, (tx) => tx.query("select * from public.interview_messages where session_id=$1", [interview]))).rows.length, 1);
});

test("expired interview workers cannot commit or clear a replacement lease, and invalid output rolls back its answer", async () => {
  await claimInterview(bob, secondRequest, 1, secondLease);
  await asUser(bob, (tx) => tx.query("update public.interview_sessions set pending_until=now()-interval '1 second' where id=$1", [interview]));
  await claimInterview(bob, secondRequest, 1, thirdLease);
  await assert.rejects(commitInterview(secondRequest, 1, secondLease, "I talked with the team.", "What was the outcome?"), /expired/);
  await asUser(bob, (tx) => tx.query("select public.release_interview_turn($1,$2)", [interview, secondLease]));
  await assert.rejects(commitInterview(secondRequest, 1, thirdLease, "I talked with the team.", ""), /Invalid question/);
  assert.equal((await asUser(bob, (tx) => tx.query("select * from public.interview_messages where session_id=$1", [interview]))).rows.length, 1);
  await commitInterview(secondRequest, 1, thirdLease, "I talked with the team.", "What was the outcome?");
  const messages = (await asUser(bob, (tx) => tx.query("select role,sequence from public.interview_messages where session_id=$1 order by sequence", [interview]))).rows;
  assert.deepEqual(messages, [{ role: "assistant", sequence: 0 }, { role: "user", sequence: 1 }, { role: "assistant", sequence: 2 }]);
});

test("feedback and final answer save atomically, compute the score, require STAR, and close the session", async () => {
  const request = "80000000-0000-4000-8000-000000000007";
  const rubric = { score: 4, feedback: "Clear account of your contribution." };
  const report = { summary: "Good start", scores: { substance: rubric, structure: rubric, communication: rubric }, strengths: ["Clear ownership"], improvements: ["Explain the result"], next_steps: ["Practice another example"], star: null };
  await claimInterview(bob, request, 3, firstLease);
  await assert.rejects(commitInterview(request, 3, firstLease, "We shipped two days earlier.", null, report), /STAR/);
  assert.equal((await asUser(bob, (tx) => tx.query("select * from public.interview_messages where session_id=$1", [interview]))).rows.length, 3);
  report.star = { situation: rubric, task: rubric, action: rubric, result: rubric };
  await commitInterview(request, 3, firstLease, "We shipped two days earlier.", null, report);
  const saved = (await asUser(bob, (tx) => tx.query("select status,score,feedback,completed_at,pending_request_id from public.interview_sessions where id=$1", [interview]))).rows[0];
  assert.equal(saved.status, "completed"); assert.equal(saved.score, 80); assert.ok(saved.completed_at); assert.equal(saved.pending_request_id, null); assert.deepEqual(saved.feedback, report);
  assert.equal((await claimInterview(bob, request, 3, secondLease)).rows[0].claimed, false);
  await assert.rejects(claimInterview(bob, firstRequest, 4, thirdLease), /completed/);
});

