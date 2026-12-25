import { redirect } from "next/navigation";
import { WorkspaceHeader } from "@/components/workspace-header";
import { FieldExplorer } from "@/components/field-explorer";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { fields } from "@/lib/onboarding/schema";

export const metadata = { title: "Explore CS careers" };
export const dynamic = "force-dynamic";
export default async function Explore() {
  if (!getSupabaseConfig()) redirect("/login");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data, error } = await supabase.from("profiles").select("target_field").eq("id", user.id).single();
  if (error || !data) throw new Error("Could not load your learning profile.");
  const target = data.target_field as (typeof fields)[number];
  return <div className="min-h-screen"><WorkspaceHeader current="explore" /><main id="main" className="mx-auto max-w-6xl px-6 py-10"><FieldExplorer initialField={fields.includes(target) ? target : "undecided"} /></main></div>;
}
