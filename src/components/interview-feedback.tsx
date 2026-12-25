import type { InterviewFeedback } from "@/lib/interview";

export function InterviewFeedbackView({ feedback, score }: { feedback: InterviewFeedback; score: number | null }) {
  return <section aria-labelledby="feedback-title" className="mt-8 rounded-2xl border border-lime-300/20 bg-[#141717] p-5 sm:p-7">
    <div className="flex flex-wrap items-start justify-between gap-5"><div><p className="eyebrow">SESSION COMPLETE</p><h2 id="feedback-title" className="mt-3 text-2xl font-semibold">Your next rep starts here.</h2></div><p className="text-4xl font-semibold text-lime-300">{score}<span className="text-base font-normal text-zinc-500"> / 100</span></p></div>
    <p className="mt-5 leading-relaxed text-zinc-300">{feedback.summary}</p>
    <p className="mt-3 text-xs text-zinc-500">AI practice feedback, not a hiring prediction. Overall score is the average of the three rubric scores, scaled to 100.</p>
    <div className="mt-6 grid gap-4 md:grid-cols-3">{Object.entries(feedback.scores).map(([key, value]) => <div key={key} className="rounded-xl border border-white/10 p-4"><h3 className="font-semibold capitalize">{key}<span className="float-right text-lime-300">{value.score}/5</span></h3><p className="mt-3 text-sm leading-relaxed text-zinc-400">{value.feedback}</p></div>)}</div>
    {feedback.star && <div className="mt-7"><h3 className="text-lg font-semibold">Your STAR breakdown</h3><div className="mt-4 grid gap-3 sm:grid-cols-2">{Object.entries(feedback.star).map(([key, value]) => <div key={key} className="rounded-xl bg-white/5 p-4"><p className="font-medium capitalize">{key} <span className="text-sm text-lime-300">· {value.score}/5</span></p><p className="mt-2 text-sm leading-relaxed text-zinc-400">{value.feedback}</p></div>)}</div></div>}
    <div className="mt-7 grid gap-6 md:grid-cols-3">{([['Strengths', feedback.strengths], ['Improve next', feedback.improvements], ['Next steps', feedback.next_steps]] as const).map(([title, items]) => <div key={title}><h3 className="font-semibold">{title}</h3><ul className="mt-3 list-disc space-y-2 pl-4 text-sm leading-relaxed text-zinc-400">{items.map((item, index) => <li key={index}>{item}</li>)}</ul></div>)}</div>
  </section>;
}
