import { ArrowUpRight } from "lucide-react";
import { salaryBenchmarks, type ExplorationResponse } from "@/lib/exploration";

const dollars = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
export function ExplorationAnswerView({ response, field, market, busy, onFollowUp }: { response: ExplorationResponse; field: string; market: "us" | "other"; busy: boolean; onFollowUp: (question: string) => void }) {
  const { answer, resources } = response;
  const lookup = new Map(resources.map((resource) => [resource.id, resource]));
  return <div className="mt-5 space-y-6">
    <p className="whitespace-pre-wrap leading-relaxed text-zinc-200">{answer.summary}</p>
    <div className="grid gap-5 sm:grid-cols-2">{answer.sections.map((section, index) => <section key={index}><h3 className="font-semibold text-zinc-100">{section.heading}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-400">{section.body}</p></section>)}</div>
    <section className="rounded-xl border border-lime-300/15 bg-lime-300/5 p-5"><h3 className="font-semibold text-lime-300">Try this next</h3><ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-zinc-300">{answer.next_steps.map((step, index) => <li key={index}>{step}</li>)}</ol></section>
    {answer.salary && <section aria-label="Salary context" className="rounded-xl border border-white/10 p-5"><h3 className="font-semibold">Salary context</h3><p className="mt-3 text-sm leading-relaxed text-zinc-400">{answer.salary.context}</p>
      {market === "us" && answer.salary.resource_ids.length > 0 && <>
        <p className="notice mt-4">U.S. national annual wages · USD · May 2025 · All experience levels. These are not city-specific, entry-level, or internship offers, and do not represent total compensation.</p>
        {field === "web3" && <p className="mt-3 text-xs text-zinc-400">The software developer occupation is a broad reference, not a Web3-specific salary estimate.</p>}
        {field === "ml_ai" && <p className="mt-3 text-xs text-zinc-400">These related occupations are broad references, not a dedicated ML engineer salary series.</p>}
        <div className="mt-4 grid gap-3">{answer.salary.resource_ids.map((id) => {
          const benchmark = salaryBenchmarks.find((item) => item.resource_id === id);
          const source = lookup.get(id);
          if (!benchmark || !source) return null;
          return <div key={id} className="rounded-xl bg-white/5 p-4"><h4 className="text-sm font-semibold">{benchmark.occupation}</h4><p className="mt-3 text-lg font-semibold text-lime-300">{dollars(benchmark.lower)}–{dollars(benchmark.upper)}</p><p className="mt-1 text-xs text-zinc-400">10th–90th percentile wage span · Median {dollars(benchmark.median)}</p><a className="mt-3 inline-flex min-h-10 items-center gap-2 text-xs text-zinc-300 underline underline-offset-4 hover:text-white" href={source.url} target="_blank" rel="noopener noreferrer">{source.title}<ArrowUpRight className="size-3" aria-hidden="true" /><span className="sr-only"> (new tab)</span></a></div>;
        })}</div>
        <p className="mt-3 text-xs leading-relaxed text-zinc-500">The lower and upper figures mark the reported bottom and top tenth thresholds, not minimum and maximum pay. Source snapshot checked December 8, 2026. Open the source to check for later revisions.</p>
      </>}
      {market === "other" && <p className="notice mt-4">Verified local wage figures are not available in this catalog. Compare current local job postings for the same role, level, and location before estimating pay.</p>}
    </section>}
    {answer.resource_ids.length > 0 && <section><h3 className="font-semibold">Resources to explore</h3><ul className="mt-3 grid gap-3 sm:grid-cols-2">{answer.resource_ids.map((id) => {
      const resource = lookup.get(id);
      return resource ? <li key={id}><a href={resource.url} target="_blank" rel="noopener noreferrer" className="flex h-full items-start justify-between gap-3 rounded-xl border border-white/10 p-4 hover:border-lime-300/30"><span><span className="block text-sm font-medium text-lime-300">{resource.title}</span><span className="mt-2 block text-xs capitalize text-zinc-500">{resource.type} · {resource.difficulty} · {resource.cost}</span></span><ArrowUpRight className="size-4 shrink-0 text-zinc-500" aria-hidden="true" /><span className="sr-only">Opens in a new tab</span></a></li> : null;
    })}</ul></section>}
    <div><h3 className="text-sm font-medium text-zinc-400">Keep exploring</h3><div className="mt-3 flex flex-wrap gap-2">{answer.follow_ups.map((question, index) => <button key={index} disabled={busy} className="rounded-xl border border-white/10 px-4 py-3 text-left text-sm text-zinc-300 hover:border-lime-300/30" onClick={() => onFollowUp(question)}>{question}</button>)}</div></div>
  </div>;
}
