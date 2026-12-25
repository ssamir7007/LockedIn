"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { interviewKinds, type InterviewKind } from "@/lib/interview";

const descriptions = { dsa: "Practice algorithms, complexity, edge cases, and explaining your code.", system_design: "Work through requirements, architecture, data, and engineering trade-offs.", behavioral: "Tell clear stories about your experience with Situation, Task, Action, and Result." };
export function InterviewLauncher() {
  const router = useRouter();
  const [pending, setPending] = useState<InterviewKind | null>(null);
  const [error, setError] = useState("");
  const request = useRef<{ kind: InterviewKind; id: string } | null>(null);
  const inFlight = useRef(false);
  async function start(kind: InterviewKind) {
    if (inFlight.current) return;
    inFlight.current = true; setPending(kind); setError("");
    if (request.current?.kind !== kind) request.current = { kind, id: crypto.randomUUID() };
    try {
      const response = await fetch("/api/interviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request.current), signal: AbortSignal.timeout(30000) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Couldn’t start a session.");
      router.push(`/interviews/${body.id}`);
    } catch (failure) { setError(failure instanceof Error && failure.name === "Error" ? failure.message : "Couldn’t confirm your session. Retry or check your saved sessions."); }
    finally { inFlight.current = false; setPending(null); }
  }
  return <section aria-label="Start mock interview" className="mt-9">{error && <p className="error mb-5" role="alert">{error}</p>}<div className="grid gap-4 lg:grid-cols-3">{Object.entries(interviewKinds).map(([kind, label]) => <div key={kind} className="flex flex-col rounded-2xl border border-white/10 bg-[#141717] p-6"><h2 className="text-xl font-semibold">{label}</h2><p className="mt-4 flex-1 text-sm leading-relaxed text-zinc-400">{descriptions[kind as InterviewKind]}</p><button className="button-primary mt-6" disabled={!!pending} onClick={() => start(kind as InterviewKind)}>{pending === kind ? "Creating session…" : `Practice ${label}`}</button></div>)}</div><p className="mt-4 text-xs text-zinc-500">Up to five questions · One at a time · Scored feedback · Saved history</p></section>;
}
