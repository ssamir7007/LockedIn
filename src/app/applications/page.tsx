import { redirect } from "next/navigation";
import { WorkspaceHeader } from "@/components/workspace-header";
import { ApplicationTracker } from "@/components/application-tracker";
import { loadApplications } from "@/lib/applications-server";
import { dateInTimezone } from "@/lib/onboarding/schema";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const metadata = { title: "Grad schools" };
export const dynamic = "force-dynamic";

export default async function ApplicationsPage() {
  if (!getSupabaseConfig()) redirect("/login");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [applications, profile, plan] = await Promise.all([
    loadApplications(supabase, user.id),
    supabase.from("profiles").select("timezone,weekly_hours,graduation_date").eq("id", user.id).single(),
    supabase.from("roadmaps").select("created_at").eq("user_id", user.id).eq("status", "active").maybeSingle(),
  ]);
  if (profile.error || plan.error) throw new Error("Could not load the application tracker.");
  return <div className="min-h-screen"><WorkspaceHeader current="applications" />
    <main id="main" className="mx-auto max-w-6xl px-6 pt-10 pb-20">
      <ApplicationTracker initial={applications} today={dateInTimezone(profile.data.timezone)}
        weeklyHours={profile.data.weekly_hours ?? 5} planCreated={plan.data?.created_at}
        graduation={profile.data.graduation_date} />
    </main>
  </div>;
}
