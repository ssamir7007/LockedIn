import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { SignOut } from "@/components/sign-out";
import { OnboardingWizard } from "@/components/onboarding-wizard";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import type { Quiz } from "@/lib/onboarding/schema";

export const metadata = { title: "Build your roadmap" };
export const dynamic = "force-dynamic";
export default async function Onboarding() {
  if (!getSupabaseConfig()) redirect("/login");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile, error } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (error) throw new Error("Your profile could not be loaded.");
  if (profile.onboarding_completed) redirect("/roadmap");
  const initial: Quiz = {
    school_year: profile.school_year ?? 1, graduation_date: profile.graduation_date ?? "",
    target_field: profile.target_field ?? "undecided", weekly_hours: profile.weekly_hours ?? 5,
    languages: profile.languages ?? [], dsa_level: profile.dsa_level ?? "beginner", projects: profile.projects ?? "",
    internships: profile.internships ?? "", goals: profile.goals ?? [], timezone: profile.timezone ?? "UTC",
  };
  return <div className="min-h-screen"><header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-7"><Brand /><SignOut /></header><main id="main" className="mx-auto max-w-6xl px-6 py-10"><OnboardingWizard initial={initial} /></main></div>;
}
