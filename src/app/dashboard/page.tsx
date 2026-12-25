import Link from "next/link";
import { redirect } from "next/navigation";
import { Route } from "lucide-react";
import { WorkspaceHeader } from "@/components/workspace-header";
import { DashboardView } from "@/components/dashboard-view";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { dateInTimezone } from "@/lib/onboarding/schema";
import { roadmapSchema, type CatalogResource } from "@/lib/roadmap/schema";
import { loadCompletionHistory } from "@/lib/progress-server";
import { loadApplications } from "@/lib/applications-server";
import type { RoadmapTask } from "@/lib/progress";

export const metadata = { title: "Your dashboard" };
export const dynamic = "force-dynamic";
export default async function Dashboard() {
  if (!getSupabaseConfig()) redirect("/login");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [profileResult, roadmapResult] = await Promise.all([
    supabase.from("profiles").select("full_name,timezone,weekly_hours").eq("id", user.id).single(),
    supabase.from("roadmaps").select("id,plan,revision").eq("user_id", user.id).eq("status", "active").maybeSingle(),
  ]);
  if (profileResult.error || roadmapResult.error) throw new Error("Could not load your workspace.");
  const profile = profileResult.data;
  const record = roadmapResult.data;
  let content;
  if (!record) {
    content = <section className="max-w-2xl rounded-2xl border border-white/10 bg-[#141717] p-7"><span className="inline-flex rounded-xl bg-lime-300/10 p-3 text-lime-300"><Route /></span><h1 className="mt-5 text-3xl font-semibold">A fresh start, built around you.</h1><p className="mt-4 leading-relaxed text-zinc-400">Tell us where you’re starting and where you want to go. We’ll build a roadmap around your goals and schedule.</p><Link href="/onboarding" className="button-primary mt-6">Build my roadmap</Link></section>;
  } else {
    const [applications, taskResult, resourceResult, history] = await Promise.all([
      loadApplications(supabase, user.id),
      supabase.from("roadmap_tasks").select("*").eq("user_id", user.id).eq("roadmap_id", record.id).order("sort_order"),
      supabase.from("resources").select("*"),
      loadCompletionHistory(supabase, user.id, record.id),
    ]);
    if (taskResult.error || resourceResult.error) throw new Error("Could not load your progress.");
    content = <DashboardView key={`${record.id}:${record.revision}`} applications={applications} name={profile.full_name ?? ""} timezone={profile.timezone} today={dateInTimezone(profile.timezone)} weeklyHours={profile.weekly_hours ?? 5} plan={roadmapSchema.parse(record.plan)} initialTasks={taskResult.data as RoadmapTask[]} archivedCompletions={history} resources={resourceResult.data as CatalogResource[]} />;
  }
  return <div className="min-h-screen"><WorkspaceHeader current="dashboard" /><main id="main" className="mx-auto max-w-7xl px-6 py-10">{content}</main></div>;
}
