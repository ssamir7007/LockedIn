"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, SlidersHorizontal } from "lucide-react";

export function AdjustRoadmap({ weeklyHours, disabled = false, onPendingChange }: { weeklyHours: number; disabled?: boolean; onPendingChange?: (pending: boolean) => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [hours, setHours] = useState(weeklyHours);
  const [instructions, setInstructions] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  async function adjust(event: React.FormEvent) {
    event.preventDefault();
    if (inFlight.current || disabled) return;
    inFlight.current = true; setPending(true); onPendingChange?.(true); setError("");
    try {
      const response = await fetch("/api/ai/adjust", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weekly_hours: hours, instructions }), signal: AbortSignal.timeout(120000),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Couldn’t adjust your roadmap.");
      router.push("/roadmap"); router.refresh(); setOpen(false);
    } catch (e) {
      setError(e instanceof Error && e.name === "Error" ? e.message : "Couldn’t confirm the adjustment. Refresh to check whether your new plan was saved before retrying.");
    } finally { inFlight.current = false; setPending(false); onPendingChange?.(false); }
  }
  return <section className="rounded-2xl border border-white/10 bg-[#121515] p-6">
    <div className="flex items-center gap-3"><SlidersHorizontal size={20} className="text-lime-300" /><h2 className="font-semibold">Plans can change.</h2></div>
    <p className="mt-3 text-sm leading-relaxed text-zinc-400">Make room for a busier week or build on what you’ve learned.</p>
    <button className="button-secondary mt-5 w-full" disabled={disabled || pending} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Close adjustment" : "Adjust my roadmap"}</button>
    {open && <form className="mt-6 space-y-4" onSubmit={adjust}>
      <div><label htmlFor="adjust-hours">Hours available per week</label><input id="adjust-hours" type="number" min={1} max={80} required value={hours || ""} disabled={pending} onChange={(e) => setHours(Number(e.target.value))} /></div>
      <div><label htmlFor="adjust-notes">What should change? <span className="text-zinc-500">(optional)</span></label><textarea id="adjust-notes" rows={3} maxLength={1000} value={instructions} disabled={pending} onChange={(e) => setInstructions(e.target.value)} placeholder="More project work, lighter during exams…" /></div>
      <p className="text-xs leading-relaxed text-zinc-400">Creates a new plan using your progress and upcoming grad school deadlines. Your previous plan and completed work stay in history. Uses your daily AI quota.</p>
      <button className="button-primary w-full" disabled={pending || disabled}>{pending && <LoaderCircle size={16} className="animate-spin" />}{pending ? "Reworking your plan…" : "Generate adjusted plan"}</button>
      {pending && <p role="status" className="text-sm text-zinc-400">This can take up to 90 seconds. Keep this page open.</p>}
      {error && <p role="alert" className="error">{error}</p>}
    </form>}
  </section>;
}
