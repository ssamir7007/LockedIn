"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CalendarDays, GraduationCap, Plus, Trash2 } from "lucide-react";
import { applicationInput, byDeadline, countdown, deadlineLabel, type Application } from "@/lib/applications";
import { buildSchedule } from "@/lib/roadmap/schema";
import { shiftDate } from "@/lib/progress";
import { AdjustRoadmap } from "./adjust-roadmap";

const empty = { school: "", program: "", deadline: "" };
const panel = "rounded-2xl border border-white/10 bg-[#121515] p-5 sm:p-6";

export function ApplicationTracker({ initial, today, weeklyHours, planCreated, graduation }: {
  initial: Application[]; today: string; weeklyHours: number; planCreated?: string; graduation: string | null;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [draft, setDraft] = useState(empty);
  const [editing, setEditing] = useState<Application | null>(null);
  const [removing, setRemoving] = useState("");
  const [saving, setSaving] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [changed, setChanged] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const schoolInput = useRef<HTMLInputElement>(null);
  const sending = useRef(false);
  const busy = saving || adjusting;
  const upcoming = rows.filter(a => !a.submitted && a.deadline >= today);
  const submitted = rows.filter(a => a.submitted);
  const past = rows.filter(a => !a.submitted && a.deadline < today);
  const horizon = graduation && buildSchedule(today, graduation, weeklyHours).at(-1)?.months.at(-1)?.weeks.at(-1)?.due_date;
  const dirty = !!(editing || draft.school || draft.program || draft.deadline);
  const needsUpdate = planCreated && (changed || rows.some(row => Date.parse(row.updated_at) > Date.parse(planCreated)));

  function reset() {
    setDraft(empty); setEditing(null); setRemoving(""); setError(""); setNotice("");
  }
  async function save(method: "POST" | "PATCH" | "DELETE", body: unknown) {
    if (busy || sending.current) return;
    sending.current = true;
    setSaving(true); setNotice(""); setError("");
    try {
      const response = await fetch("/api/applications", { method, headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Couldn’t update this application.");
      const saved: Application = result.application;
      setRows(old => {
        const others = old.filter(a => a.id !== saved.id);
        return method === "DELETE" ? others : [...others, saved].sort(byDeadline);
      });
      reset(); setChanged(true);
      setNotice(method === "DELETE" ? "Application removed." : "Application saved.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error && e.name === "Error" ? e.message : "Couldn’t confirm this change. Refresh to check your applications.");
    } finally {
      sending.current = false; setSaving(false);
    }
  }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = applicationInput.safeParse({ ...draft, program: draft.program.trim(), submitted: editing?.submitted ?? false });
    if (!parsed.success) { setError("Check your school name and date. Leave out web links."); return; }
    if (editing) void save("PATCH", { ...parsed.data, id: editing.id, updated_at: editing.updated_at });
    else void save("POST", parsed.data);
  }

  function list(label: string, items: Application[]) {
    if (!items.length) return null;
    return <section className={panel}>
      <h2 className="flex items-center gap-3 text-lg font-semibold">{label}<span className="rounded-full bg-white/5 px-2.5 py-1 text-xs text-zinc-300">{items.length}</span></h2>
      <ul className="mt-2 divide-y divide-white/10">{items.map(a => {
        const urgent = !a.submitted && a.deadline >= today && a.deadline <= shiftDate(today, 7);
        return <li className="py-5 last:pb-0" key={a.id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-semibold">{a.school}</h3>
              {a.program && <p className="mt-1 text-sm text-zinc-300">{a.program}</p>}
              <time className="mt-1 block text-sm text-zinc-400" dateTime={a.deadline}>{deadlineLabel(a.deadline)}</time>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-medium ${urgent ? "bg-amber-300/10 text-amber-200" : "bg-white/5 text-zinc-300"}`}>{a.submitted ? "Submitted" : countdown(a.deadline, today)}</span>
          </div>
          {!a.submitted && horizon && a.deadline > horizon && <p className="mt-2 text-xs text-zinc-400">Deadline beyond the current planning window</p>}
          {removing === a.id ? <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl bg-rose-300/5 p-4 text-sm">
            <span>Remove this application?</span>
            <button className="text-rose-300" disabled={busy} onClick={() => save("DELETE", { id: a.id, updated_at: a.updated_at })}>Confirm removal</button>
            <button disabled={busy} onClick={() => setRemoving("")}>Cancel</button>
          </div> : <fieldset disabled={busy || dirty || !!removing} className="mt-3 flex flex-wrap items-center gap-x-5 text-sm text-zinc-300">
            <button className="min-h-10 text-lime-300" onClick={() => save("PATCH", { ...a, submitted: !a.submitted })}>{a.submitted ? "Reopen" : "Mark submitted"}</button>
            <button aria-label={`Edit ${a.school}`} className="min-h-10" onClick={() => {
              reset(); setEditing(a); setDraft({ school: a.school, program: a.program, deadline: a.deadline }); schoolInput.current?.focus();
            }}>Edit</button>
            <button aria-label={`Remove ${a.school}`} className="ml-auto min-h-10 px-2 hover:text-rose-300" onClick={() => setRemoving(a.id)}><Trash2 size={16} /></button>
          </fieldset>}
        </li>;
      })}</ul>
    </section>;
  }
  return <>
    <p className="eyebrow">GRADUATE APPLICATIONS</p>
    <h1 className="mt-3 text-4xl font-semibold tracking-tight">Grad schools</h1>
    <p className="mt-3 max-w-2xl leading-relaxed text-zinc-400">Track program deadlines and build your roadmap around them. Save your schools, then choose <strong className="font-medium text-zinc-200">Adjust my roadmap</strong> to generate a new plan.</p>
    <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-5">
        <form className={panel} onSubmit={submit}>
          <h2 className="mb-5 flex items-center gap-3 text-lg font-semibold"><GraduationCap size={22} className="text-lime-300" />{editing ? "Edit application" : "Add a school"}</h2>
          <fieldset disabled={busy || !!removing} className="grid min-w-0 gap-5 sm:grid-cols-2">
            <div><label htmlFor="school">School</label><input ref={schoolInput} required id="school" placeholder="University name" maxLength={90} value={draft.school} onChange={e => setDraft({ ...draft, school: e.target.value })} /></div>
            <div><label htmlFor="program">Program <span className="text-zinc-400">(optional)</span></label><input id="program" placeholder="MS in Computer Science" maxLength={90} value={draft.program} onChange={e => setDraft({ ...draft, program: e.target.value })} /></div>
            <div><label htmlFor="deadline">Application deadline</label><input id="deadline" type="date" min="1900-01-01" max="9999-12-31" required value={draft.deadline} onChange={e => setDraft({ ...draft, deadline: e.target.value })} /></div>
            <div className="flex flex-wrap items-end gap-3">
              <button className="button-primary" type="submit">{!editing && <Plus size={17} />}{saving ? "Saving…" : editing ? "Save changes" : "Add school"}</button>
              {dirty && <button type="button" className="min-h-12 text-sm text-zinc-300" onClick={reset}>Cancel</button>}
            </div>
          </fieldset>
          <p className="mt-4 text-xs leading-relaxed text-zinc-400">Use the school’s official deadline. Check the portal for the exact cutoff time and time zone.</p>
          {draft.deadline && draft.deadline < today && <p className="mt-2 text-sm text-amber-200">This deadline has passed. It will be saved for reference only.</p>}
          {error && <p className="error mt-4" role="alert">{error}</p>}
          {notice && <p className="mt-4 text-sm text-lime-300" role="status">{notice}</p>}
        </form>
        {list("Upcoming deadlines", upcoming)}
        {list("Submitted", submitted)}
        {list("Past deadlines", past)}
      </div>
      <aside className="space-y-5">
        <section className="rounded-2xl border border-lime-300/20 bg-[#141a13] p-6">
          <h2 className="flex items-center gap-2 font-semibold"><CalendarDays size={18} className="text-lime-300" />Next deadline</h2>
          {upcoming.length ? <><p className="mt-5 text-2xl font-semibold text-lime-200">{countdown(upcoming[0].deadline, today)}</p>
            <p className="mt-2 text-sm">{upcoming[0].school} · {deadlineLabel(upcoming[0].deadline)}</p></> :
            <p className="mt-4 text-sm leading-relaxed text-zinc-300">No upcoming deadlines. Add each program separately, even when two share a school.</p>}
          <p className="mt-5 border-t border-white/10 pt-4 text-sm leading-relaxed text-zinc-400">The planner aims for prep four weeks ahead and a final review two days early. Only upcoming, unsubmitted programs are sent to the AI when you generate a plan.</p>
          {needsUpdate && <p className="mt-3 text-sm text-lime-200">Applications changed. Adjust your roadmap to use the latest dates.</p>}
        </section>
        {planCreated ? <AdjustRoadmap weeklyHours={weeklyHours} disabled={saving || dirty || !!removing} onPendingChange={setAdjusting} /> :
          <Link className="button-primary w-full" href="/onboarding">Build my first roadmap</Link>}
      </aside>
    </div>
  </>;
}
