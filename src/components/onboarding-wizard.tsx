"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ZodError } from "zod";
import { Check, Compass, LoaderCircle, Sparkles } from "lucide-react";
import { fieldLabels, fields, goalLabels, quizSchema, type Discovery, type InterestMessage, type Quiz } from "@/lib/onboarding/schema";

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

export function OnboardingWizard({ initial }: { initial: Quiz }) {
  const router = useRouter();
  const [quiz, setQuiz] = useState(initial);
  const [languages, setLanguages] = useState(initial.languages.join(", "));
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<"quiz" | "discover" | "review">("quiz");
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<InterestMessage[]>([]);
  const [discovery, setDiscovery] = useState<Discovery | null>(null);
  const [answer, setAnswer] = useState("");
  const update = <K extends keyof Quiz>(key: K, value: Quiz[K]) => setQuiz((current) => ({ ...current, [key]: value }));

  function answers() {
    return quizSchema.parse({ ...quiz, languages: [...new Set(languages.split(",").map((v) => v.trim()).filter(Boolean))], timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  }
  async function run(work: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true; setPending(true); setError("");
    try { await work(); }
    catch (e) { setError(e instanceof ZodError ? e.issues[0].message : e instanceof Error && e.name === "Error" ? e.message : "Couldn’t confirm the request. Your answers are still here. Check your dashboard before retrying roadmap generation."); }
    finally { inFlight.current = false; setPending(false); }
  }
  async function discover(history: InterestMessage[], currentQuiz = quiz) {
    const result = await post<Discovery>("/api/ai/discover", { quiz: currentQuiz, messages: history });
    setDiscovery(result);
    setMessages(result.recommendations.length ? history : [...history, { role: "assistant", content: result.message }]);
    setAnswer("");
  }
  function finishQuiz() {
    void run(async () => {
      const current = answers();
      await post("/api/onboarding", current);
      setQuiz(current);
      if (current.target_field === "undecided") {
        setMessages([]); setDiscovery(null); setPhase("discover");
        await discover([], current);
      } else setPhase("review");
    });
  }
  function generate() {
    void run(async () => {
      const current = answers();
      await post("/api/onboarding", current);
      await post<{ id: string }>("/api/ai/roadmap", current);
      router.push("/roadmap"); router.refresh();
    });
  }

  const stepNames = ["Your direction", "Your starting point", "Your goals"];
  return <div className="grid gap-10 lg:grid-cols-[240px_1fr]">
    <aside><p className="eyebrow mb-7">MAKE IT PERSONAL</p><ol className="space-y-5">{stepNames.map((name, i) => <li key={name} className={`flex items-center gap-3 text-sm ${phase !== "quiz" || step >= i ? "text-zinc-100" : "text-zinc-500"}`} aria-current={phase === "quiz" && step === i ? "step" : undefined}><span className={`flex h-8 w-8 items-center justify-center rounded-full border ${phase !== "quiz" || step > i ? "border-lime-300 bg-lime-300 text-zinc-950" : "border-zinc-700"}`}>{phase !== "quiz" || step > i ? <Check size={15} /> : i + 1}</span>{name}</li>)}</ol><div className="mt-10 rounded-xl border border-white/10 p-5 text-sm leading-relaxed text-zinc-400"><Compass className="mb-3 text-lime-300" size={21} />Start with the next six months. We’ll stop at your graduation date if it’s sooner.<p className="mt-3 text-xs text-zinc-500">Your answers are saved when you finish the quiz. Avoid including private contact details.</p></div></aside>
    <section className="min-w-0 rounded-2xl border border-white/10 bg-[#121515] p-6 sm:p-9" aria-busy={pending}>
      {phase === "quiz" && <form onSubmit={(event) => { event.preventDefault(); if (step < 2) { setStep(step + 1); setError(""); } else finishQuiz(); }}>
        <p className="eyebrow">STEP {step + 1} OF 3</p><h1 className="mt-3 text-3xl font-semibold tracking-tight">{stepNames[step]}</h1>
        <p className="mt-3 text-zinc-400">{["A plan should fit your life, not the other way around.", "No perfect résumé needed. Meet yourself where you are.", "Tell us what you’re working toward."][step]}</p>
        <fieldset disabled={pending} className="mt-8 space-y-6">
          {step === 0 && <><div className="grid gap-5 sm:grid-cols-2"><div><label htmlFor="school-year">Year in school</label><select id="school-year" value={quiz.school_year} onChange={(e) => update("school_year", Number(e.target.value))}>{["First year", "Second year", "Third year", "Fourth year", "Fifth year", "Master’s", "Doctoral", "Other / continuing"].map((label, i) => <option value={i + 1} key={label}>{label}</option>)}</select></div><div><label htmlFor="graduation">Expected graduation date</label><input id="graduation" type="date" value={quiz.graduation_date} onChange={(e) => update("graduation_date", e.target.value)} required /></div></div><div><label htmlFor="field">Target field</label><select id="field" value={quiz.target_field} onChange={(e) => update("target_field", e.target.value as Quiz["target_field"])}>{fields.map((field) => <option key={field} value={field}>{fieldLabels[field]}</option>)}</select><p className="mt-2 text-sm text-zinc-500">Still exploring? We’ll ask a couple of questions to help you choose.</p></div><div><label htmlFor="hours">Hours available each week</label><input id="hours" type="number" min={1} max={80} required value={quiz.weekly_hours || ""} onChange={(e) => update("weekly_hours", Number(e.target.value))} /><p className="mt-2 text-sm text-zinc-500">Time for career prep outside your regular coursework.</p></div></>}
          {step === 1 && <><div><label htmlFor="languages">Languages you know</label><input id="languages" value={languages} onChange={(e) => setLanguages(e.target.value)} maxLength={800} placeholder="Python, Java, JavaScript" /><p className="mt-2 text-sm text-zinc-500">Separate with commas. Leave blank if you’re just starting.</p></div><div><label htmlFor="dsa">Data structures & algorithms</label><select id="dsa" value={quiz.dsa_level} onChange={(e) => update("dsa_level", e.target.value as Quiz["dsa_level"])}><option value="beginner">Beginner — building the basics</option><option value="intermediate">Intermediate — solving some problems</option><option value="advanced">Advanced — comfortable with harder problems</option></select></div><div><label htmlFor="projects">Projects so far</label><textarea id="projects" value={quiz.projects} onChange={(e) => update("projects", e.target.value)} maxLength={2000} rows={3} placeholder="Class projects, side projects, or ideas you’ve started…" /></div><div><label htmlFor="internships">Internship or work experience</label><textarea id="internships" value={quiz.internships} onChange={(e) => update("internships", e.target.value)} maxLength={2000} rows={3} placeholder="What you worked on, or leave blank if this is your first step." /></div></>}
          {step === 2 && <><fieldset><legend className="mb-4 text-sm font-medium">What would success look like? Choose at least one.</legend><div className="space-y-3">{Object.entries(goalLabels).map(([key, label]) => <label key={key} className={`flex cursor-pointer items-center gap-4 rounded-xl border p-5 ${quiz.goals.includes(key as Quiz["goals"][number]) ? "border-lime-300/40 bg-lime-300/5" : "border-white/10"}`}><input className="h-4 w-4 accent-lime-300" type="checkbox" checked={quiz.goals.includes(key as Quiz["goals"][number])} onChange={(e) => update("goals", e.target.checked ? [...quiz.goals, key as Quiz["goals"][number]] : quiz.goals.filter((goal) => goal !== key))} />{label}</label>)}</div></fieldset><div className="notice">Your quiz answers are sent to Groq to personalize your plan. AI suggestions are a starting point you should review. Learning resources are limited to our curated catalog.</div></>}
        </fieldset>
        <div className="mt-8 flex justify-between gap-3"><button className="button-secondary" type="button" onClick={() => setStep(Math.max(0, step - 1))} disabled={pending || step === 0}>Back</button><button className="button-primary" disabled={pending || (step === 2 && !quiz.goals.length)}>{pending ? "Saving…" : step === 2 ? quiz.target_field === "undecided" ? "Find my direction" : "Review my answers" : "Continue"}</button></div>
      </form>}

      {phase === "discover" && <div><p className="eyebrow">FIND YOUR DIRECTION</p><h1 className="mt-3 text-3xl font-semibold">A little curiosity goes a long way.</h1><p className="mt-3 text-zinc-400">Two short answers, then a few paths to consider. You make the choice.</p><div className="mt-7 space-y-4" aria-live="polite">{messages.map((message, i) => <div key={i} className={`rounded-xl p-4 ${message.role === "assistant" ? "border border-white/10 bg-white/[.02]" : "ml-6 bg-lime-300/10"}`}><p className="mb-2 text-xs font-semibold text-zinc-500">{message.role === "assistant" ? "LOCKEDIN" : "YOU"}</p><p className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p></div>)}</div>
        {!!discovery?.recommendations.length && <div className="mt-6"><p className="mb-5 leading-relaxed text-zinc-300">{discovery.message}</p><div className="space-y-3">{discovery.recommendations.map((choice) => <button key={choice.field} className="w-full rounded-xl border border-lime-300/25 bg-lime-300/5 p-5 text-left hover:bg-lime-300/10" disabled={pending} onClick={() => { update("target_field", choice.field); setPhase("review"); setError(""); }}><span className="font-semibold text-lime-200">{fieldLabels[choice.field]}</span><span className="mt-2 block text-sm leading-relaxed text-zinc-400">{choice.reason}</span><span className="mt-3 block text-sm font-semibold">Choose this field</span></button>)}</div></div>}
        {!discovery?.recommendations.length && messages.length > 0 && <form className="mt-5" onSubmit={(event) => { event.preventDefault(); void run(() => discover([...messages, { role: "user", content: answer.trim() }])); }}><label htmlFor="interest-answer">Your answer</label><textarea id="interest-answer" value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={1500} rows={3} required disabled={pending} /><button className="button-primary mt-3" disabled={pending || !answer.trim()}>Send answer</button></form>}
        {!messages.length && !pending && <button className="button-primary mt-6" onClick={() => void run(() => discover([]))}>Start the conversation</button>}
        <details className="mt-7 border-t border-white/10 pt-5"><summary className="cursor-pointer text-sm text-zinc-400">Already have a direction? Choose it yourself.</summary><label className="mt-4" htmlFor="manual-field">Target field</label><select id="manual-field" disabled={pending} value="" onChange={(e) => { update("target_field", e.target.value as Quiz["target_field"]); setPhase("review"); setError(""); }}><option value="" disabled>Choose a field</option>{fields.filter((f) => f !== "undecided").map((field) => <option key={field} value={field}>{fieldLabels[field]}</option>)}</select></details>
      </div>}

      {phase === "review" && <div><span className="inline-flex rounded-xl bg-lime-300/10 p-3 text-lime-300"><Sparkles /></span><h1 className="mt-5 text-3xl font-semibold">Let’s turn this into a plan.</h1><p className="mt-3 leading-relaxed text-zinc-400">A semester-by-semester roadmap for the next six months, with monthly goals and weekly tasks that fit your schedule.</p><dl className="mt-7 grid gap-5 rounded-xl border border-white/10 p-5 sm:grid-cols-2">{[["Direction", fieldLabels[quiz.target_field]], ["Weekly time", `${quiz.weekly_hours} hours`], ["Graduation", quiz.graduation_date], ["Goals", quiz.goals.map((goal) => goalLabels[goal]).join(", ")], ["DSA level", quiz.dsa_level], ["Languages", quiz.languages.join(", ") || "Just starting"]].map(([label, value]) => <div key={label}><dt className="text-xs text-zinc-500">{label}</dt><dd className="mt-1 text-sm">{value}</dd></div>)}</dl><p className="mt-5 text-sm leading-relaxed text-zinc-500">We’ll check the structure, workload, and resource IDs before saving. Generation can take up to 90 seconds. Each AI attempt, including a validation retry, counts toward your 30 daily requests.</p><div className="mt-7 flex flex-wrap gap-3"><button className="button-primary" onClick={generate} disabled={pending}>{pending ? "Building your roadmap…" : "Generate my roadmap"}</button><button className="button-secondary" disabled={pending} onClick={() => { setPhase("quiz"); setStep(0); setError(""); }}>Edit answers</button></div></div>}
      {pending && <p className="mt-6 flex items-center gap-3 text-sm text-lime-200" role="status"><LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" />{phase === "review" ? "Building and validating your plan. Keep this page open." : "Working on your next step…"}</p>}
      {error && <p className="error mt-6" role="alert">{error}</p>}
    </section>
  </div>;
}
