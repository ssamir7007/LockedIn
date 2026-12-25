import Link from "next/link";
import { redirect } from "next/navigation";
import { WorkspaceHeader } from "@/components/workspace-header";
import { InterviewLauncher } from "@/components/interview-launcher";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { interviewKinds, type InterviewKind } from "@/lib/interview";

export const metadata = { title: "Interview practice" };
export const dynamic = "force-dynamic";
export default async function Interviews({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  if (!getSupabaseConfig()) redirect("/login");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { page: rawPage } = await searchParams;
  const page = /^\d{1,5}$/.test(rawPage ?? "") ? Math.max(1, Number(rawPage)) : 1;
  const { data, count, error } = await supabase.from("interview_sessions").select("id,kind,status,score,started_at", { count: "exact" }).eq("user_id", user.id).order("started_at", { ascending: false }).order("id").range((page - 1) * 20, page * 20 - 1);
  if (error) throw new Error("Could not load interview history.");
  return <div className="min-h-screen"><WorkspaceHeader current="interviews" /><main id="main" className="mx-auto max-w-7xl px-6 py-10"><p className="eyebrow">PREPARATION BUILDS CONFIDENCE</p><h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">Make the next interview feel familiar.</h1><p className="mt-5 max-w-2xl leading-relaxed text-zinc-400">A space to think out loud, work through follow-ups, and learn from specific feedback.</p><InterviewLauncher />
    <section className="mt-12" aria-labelledby="session-history"><h2 id="session-history" className="text-2xl font-semibold">Your practice sessions</h2><p className="mt-2 text-sm text-zinc-500">Resume an interview or review its transcript and feedback.</p>{data.length ? <ul className="mt-6 space-y-3">{data.map((session) => <li key={session.id}><Link className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#141717] p-5 hover:border-lime-300/30" href={`/interviews/${session.id}`}><div><h3 className="font-semibold">{interviewKinds[session.kind as InterviewKind]}</h3><time dateTime={session.started_at} className="mt-2 block text-xs text-zinc-500">{session.started_at.slice(0, 10)} · {session.started_at.slice(11, 16)} UTC</time></div><span className="text-sm text-lime-300">{session.status === "completed" ? `Review · ${session.score}/100` : "Resume →"}</span></Link></li>)}</ul> : <p className="mt-6 rounded-2xl border border-dashed border-white/15 p-8 text-zinc-400">{page === 1 ? "Your first practice session is one click away." : "No sessions on this page."}</p>}<nav aria-label="Session history pages" className="mt-5 flex items-center gap-4">{page > 1 && <Link className="button-secondary" href={`/interviews?page=${page - 1}`}>Previous</Link>}{page * 20 < (count ?? 0) && <Link className="button-secondary" href={`/interviews?page=${page + 1}`}>Next</Link>}</nav></section>
    </main></div>;
}
