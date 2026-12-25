import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { WorkspaceHeader } from "@/components/workspace-header";
import { InterviewRoom } from "@/components/interview-room";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { loadInterview } from "@/lib/interview-server";
import { ApiError } from "@/lib/api";

export const metadata = { title: "Mock interview" };
export const dynamic = "force-dynamic";
export default async function Interview({ params }: { params: Promise<{ id: string }> }) {
  if (!getSupabaseConfig()) redirect("/login");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  let snapshot;
  try { snapshot = await loadInterview(supabase, user.id, id); } catch (error) { if (error instanceof ApiError && error.status === 404) notFound(); throw error; }
  return <div className="min-h-screen"><WorkspaceHeader current="interviews" /><main id="main" className="mx-auto max-w-4xl px-6 py-10"><InterviewRoom key={id} initial={snapshot} /></main></div>;
}
