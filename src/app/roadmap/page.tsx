import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { WorkspaceHeader } from "@/components/workspace-header";
import { RoadmapView } from "@/components/roadmap-view";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { dateInTimezone, fieldLabels } from "@/lib/onboarding/schema";
import { roadmapSchema, type CatalogResource } from "@/lib/roadmap/schema";
import type { RoadmapTask } from "@/lib/progress";

export const metadata = { title: "Your roadmap" };
export const dynamic = "force-dynamic";
export default async function Roadmap({ searchParams }: { searchParams: Promise<{ version?: string }> }) {
  if (!getSupabaseConfig()) redirect("/login");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { version } = await searchParams;
  if (version && !z.uuid().safeParse(version).success) notFound();
  let query = supabase.from("roadmaps").select("id,plan,field,status,version,revision").eq("user_id", user.id);
  query = version ? query.eq("id", version) : query.eq("status", "active");
  const { data: record, error } = await query.maybeSingle();
  if (error) throw new Error("Could not load your roadmap.");
  if (!record) { if (version) notFound(); redirect("/onboarding"); }
  const [taskResult, resourceResult, profileResult, historyResult] = await Promise.all([
    supabase.from("roadmap_tasks").select("*").eq("user_id", user.id).eq("roadmap_id", record.id).order("sort_order"),
    supabase.from("resources").select("*"),
    supabase.from("profiles").select("timezone").eq("id", user.id).single(),
    supabase.from("roadmaps").select("id,version,status").eq("user_id", user.id).order("version", { ascending: false }).limit(20),
  ]);
  if (taskResult.error || resourceResult.error || profileResult.error || historyResult.error) throw new Error("Could not load your roadmap details.");
  const plan = roadmapSchema.parse(record.plan);
  const archived = record.status === "archived";
  return <div className="min-h-screen"><WorkspaceHeader current="roadmap" />
    <main id="main" className="mx-auto max-w-5xl px-6 py-12"><p className="eyebrow">YOUR PATH · {fieldLabels[record.field as keyof typeof fieldLabels]} · VERSION {record.version}</p><h1 className="mt-4 text-4xl font-semibold tracking-tight">{plan.title}</h1><p className="mt-5 max-w-3xl leading-relaxed text-zinc-400">{plan.summary}</p>
      {archived ? <p className="notice mt-5">This is an archived plan. Its completion history is preserved. <Link href="/roadmap" className="underline">View your active plan</Link>.</p> : <p className="mt-4 text-sm text-zinc-500">Check off a task when you finish. Your dashboard updates automatically. You can reopen a task at any time.</p>}
      {historyResult.data.length > 1 && <details className="mt-5 rounded-xl border border-white/10 p-4"><summary className="cursor-pointer text-sm text-zinc-400">Plan history (latest 20)</summary><nav aria-label="Roadmap versions" className="mt-4 flex flex-wrap gap-3">{historyResult.data.map((item) => <Link key={item.id} aria-current={item.id === record.id ? "page" : undefined} href={item.status === "active" ? "/roadmap" : `/roadmap?version=${item.id}`} className={`rounded-lg px-3 py-2 text-sm ${item.id === record.id ? "bg-lime-300/10 text-lime-300" : "bg-white/5 text-zinc-400"}`}>Version {item.version}{item.status === "active" ? " · Active" : ""}</Link>)}</nav></details>}
      <RoadmapView key={`${record.id}:${record.revision}`} plan={plan} initialTasks={taskResult.data as RoadmapTask[]} resources={resourceResult.data as CatalogResource[]} today={dateInTimezone(profileResult.data.timezone)} archived={archived} />
    </main>
  </div>;
}
