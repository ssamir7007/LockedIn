export default function LoadingPractice() {
  return <main id="main" className="mx-auto max-w-7xl px-6 py-16" aria-busy="true"><p role="status" className="text-zinc-400">Loading your practice history…</p><div aria-hidden="true" className="mt-8 grid gap-4 sm:grid-cols-3">{[0, 1, 2].map((item) => <div key={item} className="h-40 animate-pulse rounded-2xl border border-white/10 bg-[#141717] motion-reduce:animate-none" />)}</div></main>;
}
