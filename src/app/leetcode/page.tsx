import { redirect } from "next/navigation";
import { WorkspaceHeader } from "@/components/workspace-header";
import { LeetcodeTracker } from "@/components/leetcode-tracker";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { dateInTimezone } from "@/lib/onboarding/schema";
import { loadLeetcodeLogs } from "@/lib/leetcode-server";

export const metadata = { title: "LeetCode tracker" };
export const dynamic = "force-dynamic";
export default async function Leetcode() {
  if (!getSupabaseConfig()) redirect("/login");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [logs, profile] = await Promise.all([
    loadLeetcodeLogs(supabase, user.id),
    supabase.from("profiles").select("timezone").eq("id", user.id).single(),
  ]);
  if (profile.error || !profile.data) throw new Error("Could not load your practice history.");
  const today = dateInTimezone(profile.data.timezone);
  return <div className="min-h-screen"><WorkspaceHeader current="leetcode" /><main id="main" className="mx-auto max-w-7xl px-6 py-10"><LeetcodeTracker key={user.id} initialLogs={logs} today={today} /></main></div>;
}
