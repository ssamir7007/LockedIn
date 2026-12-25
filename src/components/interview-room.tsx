"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { interviewKinds, interviewSnapshotSchema, type InterviewSnapshot, type InterviewTurn } from "@/lib/interview";
import { readInterviewResponse } from "@/lib/interview-stream";
import { InterviewFeedbackView } from "./interview-feedback";

export function InterviewRoom({ initial }: { initial: InterviewSnapshot }) {
  const [snapshot, setSnapshot] = useState(initial);
  const [answer, setAnswer] = useState("");
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [action, setAction] = useState<InterviewTurn["action"]>("question");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const aborter = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const attempt = useRef<{ key: string; id: string } | null>(null);
  const answerRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => { aborter.current?.abort(); }, []);
  const { session, messages } = snapshot;
  const questions = messages.filter((message) => message.role === "assistant").length;
  const completed = session.status === "completed";
  const canFinish = messages.some((message) => message.role === "user") || !!answer.trim();

  async function run(nextAction: InterviewTurn["action"]) {
    if (inFlight.current) return;
    if (nextAction === "question" && messages.length && !answer.trim()) { setError("Write an answer first."); return; }
    if (nextAction === "feedback" && !canFinish) { setError("Answer at least one question before requesting feedback."); return; }
    const payload = { action: nextAction, answer: answer.trim(), expected_sequence: messages.length };
    const key = JSON.stringify(payload);
    if (attempt.current?.key !== key) attempt.current = { key, id: crypto.randomUUID() };
    inFlight.current = true; setBusy(true); setAction(nextAction); setError(""); setNotice(""); setPreview("");
    aborter.current = new AbortController();
    try {
      const response = await fetch(`/api/interviews/${session.id}/turn`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, request_id: attempt.current!.id }), signal: AbortSignal.any([aborter.current.signal, AbortSignal.timeout(115000)]) });
      const saved = await readInterviewResponse(response, (text) => setPreview((current) => current + text));
      setSnapshot(saved); setAnswer(""); setPreview(""); attempt.current = null;
      setNotice(saved.session.status === "completed" ? "Feedback saved. Your session is ready to review." : "Turn saved. Your next question is ready.");
    } catch (failure) {
      setPreview("");
      setError(failure instanceof Error && !["TypeError", "SyntaxError", "AbortError", "TimeoutError", "ZodError"].includes(failure.name) ? failure.message : "The response was interrupted. Your draft is still here. Reload the saved session to check whether the turn finished before retrying.");
    } finally { inFlight.current = false; setBusy(false); aborter.current = null; }
  }
  async function reload() {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setReloading(true); setError("");
    try {
      const response = await fetch(`/api/interviews/${session.id}`, { cache: "no-store", signal: AbortSignal.timeout(30000) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Couldn’t reload this session.");
      const saved = interviewSnapshotSchema.parse(body.snapshot);
      if (saved.messages.length !== messages.length || saved.session.status === "completed") { setAnswer(""); attempt.current = null; }
      setSnapshot(saved); setNotice("Loaded the saved conversation.");
    } catch { setError("Couldn’t reload the saved interview. Check your connection and sign-in, then try again."); }
    finally { inFlight.current = false; setBusy(false); setReloading(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void run(questions >= 5 ? "feedback" : "question"); }

  return <>
    <Link href="/interviews" className="text-sm text-zinc-400 hover:text-white">← All practice sessions</Link>
    <div className="mt-7 flex flex-wrap items-start justify-between gap-5"><div><p className="eyebrow">{interviewKinds[session.kind].toUpperCase()} · MOCK INTERVIEW</p><h1 className="mt-4 text-3xl font-semibold sm:text-4xl">{completed ? "A little better than last time." : "Think out loud. Take your time."}</h1><p className="mt-4 text-sm text-zinc-400">{completed ? "Your transcript and feedback are saved below." : "Up to five questions. Explain your reasoning; finish early whenever you’re ready for feedback."}</p></div><span className="rounded-full border border-white/10 px-4 py-2 text-sm text-zinc-400">{completed ? "Completed" : `Question ${questions || 1} of 5`}</span></div>
    {session.kind === "behavioral" && !completed && <aside className="notice mt-6"><p className="font-semibold">Build your answer with STAR</p><p className="mt-2">Situation: set the scene. Task: explain your responsibility. Action: describe what you personally did. Result: share the outcome and what you learned.</p></aside>}
    {error && <div role="alert" className="error mt-6"><p>{error}</p><button className="button-secondary mt-3" disabled={busy} onClick={reload}>Reload saved session</button></div>}
    <p role="status" className={notice ? "notice mt-5" : "sr-only"}>{notice}</p>
    <section aria-label="Interview transcript" className="mt-8 space-y-4">
      {messages.length === 0 && !busy && <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center"><h2 className="text-xl font-semibold">Ready for your first question?</h2><p className="mt-3 text-sm text-zinc-400">Your interviewer will ask one question at a time and adapt to your answers.</p><button className="button-primary mt-6" onClick={() => run("question")}>Start interview</button></div>}
      {messages.map((message) => <article key={message.id} className={`rounded-2xl border p-5 sm:p-6 ${message.role === "assistant" ? "border-white/10 bg-[#141717]" : "border-lime-300/15 bg-lime-300/5 sm:ml-10"}`}><h2 className={`text-xs font-semibold uppercase tracking-widest ${message.role === "assistant" ? "text-zinc-500" : "text-lime-300"}`}>{message.role === "assistant" ? "Interviewer" : "Your answer"}</h2><p className="mt-3 whitespace-pre-wrap break-words leading-relaxed text-zinc-200">{message.content}</p></article>)}
      {busy && <article aria-label="Response in progress" className="rounded-2xl border border-lime-300/20 bg-[#141717] p-6"><p role="status" className="text-sm text-lime-300">{reloading ? "Loading the saved conversation…" : action === "feedback" ? "Reviewing your answers and preparing feedback…" : "Interviewer is responding…"}</p>{preview && <p className="mt-4 whitespace-pre-wrap break-words leading-relaxed text-zinc-200">{preview}</p>}<p className="mt-4 text-xs text-zinc-500">This turn is not saved until the response finishes.</p>{!reloading && <button className="button-secondary mt-4" onClick={() => aborter.current?.abort()}>Stop response</button>}</article>}
    </section>
    {!completed && messages.length > 0 && <form onSubmit={submit} className="mt-7 rounded-2xl border border-white/10 bg-[#141717] p-5 sm:p-6"><label htmlFor="interview-answer">Your answer</label><textarea ref={answerRef} id="interview-answer" rows={7} maxLength={5000} disabled={busy} value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder={session.kind === "behavioral" ? "Situation… Task… Action… Result…" : "Walk through your approach, trade-offs, and examples. You can include code as plain text."} /><div className="mt-2 flex flex-wrap justify-between gap-3 text-xs text-zinc-500"><span>Drafts stay here until you leave or reload the page.</span><span>{answer.length}/5,000</span></div><div className="mt-5 flex flex-wrap gap-3"><button className="button-primary" disabled={busy || !answer.trim()} type="submit">{questions >= 5 ? "Finish & get feedback" : "Send answer"}</button>{questions < 5 && <button type="button" className="button-secondary" disabled={busy || !canFinish} onClick={() => run("feedback")}>Finish early & get feedback</button>}</div><p className="mt-3 text-xs text-zinc-500">Finishing includes your current draft, if any. Each AI request counts toward the shared 30-per-day limit.</p></form>}
    {completed && session.feedback && <InterviewFeedbackView feedback={session.feedback} score={session.score} />}
    <p className="mt-8 text-xs leading-relaxed text-zinc-500">Mock practice only. Code is reviewed as text and is never executed. AI feedback can be mistaken; compare it with your own reasoning. Responses use the configured free-tier provider.</p>
  </>;
}


