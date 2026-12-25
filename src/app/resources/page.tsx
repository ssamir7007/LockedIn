import { redirect } from "next/navigation";
import { WorkspaceHeader } from "@/components/workspace-header";
import { ResourceLibrary } from "@/components/resource-library";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import type { CatalogResource } from "@/lib/roadmap/schema";

export const metadata = { title: "Resource library" };
export const dynamic = "force-dynamic";

export default async function Resources() {
  if (!getSupabaseConfig()) redirect("/login");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [catalog, profile] = await Promise.all([
    supabase.from("resources").select("id,title,url,type,field,difficulty,cost").order("title"),
    supabase.from("profiles").select("target_field").eq("id", user.id).single(),
  ]);
  if (catalog.error || profile.error) throw new Error("Could not load the resource library.");
  return <div className="min-h-screen"><WorkspaceHeader current="resources" /><main id="main" className="mx-auto max-w-7xl px-6 py-10"><ResourceLibrary resources={catalog.data as CatalogResource[]} targetField={profile.data.target_field} /></main></div>;
}
