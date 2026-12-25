"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Compass, Send } from "lucide-react";
import { fields, fieldLabels } from "@/lib/onboarding/schema";
import { compactExplorationHistory, explorationInputSchema, explorationResponseSchema, type ExplorationResponse } from "@/lib/exploration";
import { ExplorationAnswerView } from "./exploration-answer";

type Field = (typeof fields)[number];
type Exchange = { id: string; question: string; response: ExplorationResponse };
const prompts = [
  ["Day in the life", "What does a typical workday look like, and what parts might a student find surprising?"],
  ["Skills to build", "Which skills should I build first, and how can I demonstrate them in a project?"],
  ["How to break in", "How can I work toward my first internship or junior role from where I am now?"],
  ["Salary context", "What salary ranges are available for this path, and what should I know before interpreting them?"],
] as const;

export function FieldExplorer({ initialField }: { initialField: Field }) {
  const [field, setField] = useState<Field>(initialField);
  const [market, setMarket] = useState<"us" | "other">("us");
  const [location, setLocation] = useState("");
  const [question, setQuestion] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const inFlight = useRef(false);
  const aborter = useRef<AbortController | null>(null);
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const answerRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => aborter.current?.abort(), []);
  useEffect(() => { if (exchanges.length) answerRef.current?.focus(); }, [exchanges.length]);
  const full = exchanges.length >= 6;
  function resetConversation() { setExchanges([]); setError(""); setNotice(""); }
  function chooseQuestion(text: string) { setQuestion(text); questionRef.current?.focus(); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || full) return;
    const parsed = explorationInputSchema.safeParse({ field, market, location, question, history: compactExplorationHistory(exchanges) });
    if (!parsed.success) { setError(parsed.error.issues[0].message); return; }
    inFlight.current = true; setBusy(true); setError(""); setNotice("");
    aborter.current = new AbortController();
    try {
      const response = await fetch("/api/ai/explore", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed.data), signal: AbortSignal.any([aborter.current.signal, AbortSignal.timeout(110000)]) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Couldn’t answer that question.");
      const result = explorationResponseSchema.parse(body);
      const resourceIds = new Set(result.resources.map((resource) => resource.id));
      if ([...result.answer.resource_ids, ...(result.answer.salary?.resource_ids ?? [])].some((id) => !resourceIds.has(id))) throw new Error("The answer’s references could not be loaded. Please retry.");
      setExchanges((current) => [...current, { id: crypto.randomUUID(), question: parsed.data.question, response: result }]);
      setQuestion(""); setNotice("Your career answer is ready.");
    } catch (failure) {
      setError(failure instanceof Error && failure.name === "Error" ? failure.message : "The request was interrupted. Your question and earlier answers are still here. Try again when ready.");
    } finally { inFlight.current = false; setBusy(false); aborter.current = null; }
  }

  return <>
    <div className="flex items-start gap-4"><span className="hidden rounded-2xl border border-lime-300/15 bg-lime-300/5 p-4 text-lime-300 sm:block"><Compass aria-hidden="true" /></span><div><p className="eyebrow">CURIOSITY IS A GOOD START</p><h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">Find the work that fits you.</h1><p className="mt-5 max-w-2xl leading-relaxed text-zinc-400">Explore what people actually do, which skills matter, and how to take your first step. You don’t have to have it all figured out.</p></div></div>
    <form onSubmit={submit} className="mt-9 rounded-2xl border border-white/10 bg-[#141717] p-5 sm:p-7">
      <fieldset disabled={busy} className="min-w-0">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div><label htmlFor="explore-field">Field to explore</label><select id="explore-field" value={field} onChange={(event) => { setField(event.target.value as Field); resetConversation(); }}>{fields.map((value) => <option key={value} value={value}>{value === "undecided" ? "Compare paths / still exploring" : fieldLabels[value]}</option>)}</select></div>
          <div><label htmlFor="explore-market">Job market</label><select id="explore-market" value={market} onChange={(event) => { setMarket(event.target.value as "us" | "other"); setLocation(""); resetConversation(); }}><option value="us">United States</option><option value="other">Another country / region</option></select></div>
          <div><label htmlFor="explore-location">{market === "us" ? "City or state (optional)" : "Country or region"}</label><input id="explore-location" maxLength={100} required={market === "other"} value={location} onChange={(event) => { setLocation(event.target.value); if (exchanges.length) resetConversation(); }} placeholder={market === "us" ? "e.g. Chicago" : "e.g. Canada, Toronto"} /></div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-zinc-500">Changing the field or market context starts a fresh conversation. Select “Compare paths” for questions across fields. Your saved roadmap stays unchanged.</p>
        <div className="mt-6 flex flex-wrap gap-2">{prompts.map(([label, prompt]) => <button key={label} type="button" className="rounded-full border border-white/15 px-4 py-2.5 text-sm text-zinc-300 hover:border-lime-300/40" onClick={() => chooseQuestion(prompt)}>{label}</button>)}</div>
        <div className="mt-6"><label htmlFor="explore-question">What would you like to know?</label><textarea ref={questionRef} id="explore-question" rows={4} minLength={5} maxLength={1200} required value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="I like building things and solving puzzles. How would software engineering compare with security?" /></div>
        <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-zinc-500"><span>Tailored to the learning profile you’ve shared.</span><span>{question.length}/1,200</span></div>
        <div className="mt-5 flex flex-wrap gap-3"><button className="button-primary" disabled={busy || full || question.trim().length < 5} type="submit"><Send className="size-4" aria-hidden="true" />{busy ? "Thinking through your question…" : "Ask career guide"}</button>{exchanges.length > 0 && <button type="button" className="button-secondary" onClick={resetConversation}>New conversation</button>}</div>
      </fieldset>
      {busy && <div className="mt-4"><p role="status" className="text-sm text-zinc-400">Preparing a focused answer and checking its resource references…</p><button type="button" onClick={() => aborter.current?.abort()} className="mt-3 min-h-10 text-sm text-zinc-400 underline underline-offset-4">Cancel request</button></div>}
      {full && <p className="notice mt-4">You’ve explored six questions. Start a new conversation to keep going.</p>}
      {error && <p role="alert" className="error mt-4">{error}</p>}
      <p className="mt-4 text-xs leading-relaxed text-zinc-500">Conversations stay in this page only and disappear when you leave or reload. The latest two exchanges inform follow-ups. AI requests share your daily limit of thirty; validation repairs count too.</p>
    </form>
    <p role="status" className={notice ? "notice mt-6" : "sr-only"}>{notice}</p>
    {exchanges.length === 0 && !busy && <div className="mt-8 grid gap-5 sm:grid-cols-2"><section className="rounded-2xl border border-white/10 p-6"><h2 className="font-semibold">Try a path before choosing it.</h2><p className="mt-3 text-sm leading-relaxed text-zinc-400">Ask for a small project, an example workday, or a comparison of two roles. Use what you learn to decide what to try next.</p></section><section className="rounded-2xl border border-white/10 p-6"><h2 className="font-semibold">Keep the context in view.</h2><p className="mt-3 text-sm leading-relaxed text-zinc-400">Salary references are dated U.S. national wage data, not live offers. Other markets receive qualitative guidance when verified local figures aren’t available.</p></section></div>}
    <section aria-label="Career conversation" className="mt-8 space-y-6">{exchanges.map((exchange, index) => <article key={exchange.id} className="rounded-2xl border border-white/10 bg-[#141717] p-5 sm:p-7"><p className="eyebrow">{fieldLabels[field]} · {market === "us" ? "UNITED STATES" : location}</p><h2 ref={index === exchanges.length - 1 ? answerRef : undefined} tabIndex={-1} className="mt-4 break-words text-xl font-semibold leading-snug">{exchange.question}</h2><ExplorationAnswerView response={exchange.response} field={field} market={market} busy={busy || full} onFollowUp={chooseQuestion} /></article>)}</section>
    <p className="mt-8 text-xs leading-relaxed text-zinc-500">AI guidance can be mistaken and does not use live job listings. Check requirements against roles you’re considering. Browse the <Link href="/resources" className="underline underline-offset-4 hover:text-zinc-300">curated library</Link> or return to your <Link href="/dashboard" className="underline underline-offset-4 hover:text-zinc-300">roadmap dashboard</Link> when you’re ready to act.</p>
  </>;
}
