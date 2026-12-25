"use client";

import { useState, type FormEvent } from "react";
import { difficultyLabels, statusLabels, topics, logInput, type LogInput, type LeetcodeLog } from "@/lib/leetcode";

export function LeetcodeForm({ entry, today, busy, onSave, onCancel }: {
  entry?: LeetcodeLog; today: string; busy: boolean; onSave: (input: LogInput) => Promise<void>; onCancel: () => void;
}) {
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const result = logInput.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!result.success) { setError(result.error.issues[0].message); return; }
    if (result.data.practiced_on > today) { setError("Practice dates cannot be in the future."); return; }
    setError("");
    await onSave(result.data);
  }
  return <section aria-labelledby="log-form-title" className="mt-8 rounded-2xl border border-lime-300/20 bg-[#141717] p-5 sm:p-7">
    <h2 id="log-form-title" className="text-xl font-semibold">{entry ? "Edit practice session" : "Log a practice session"}</h2>
    <p className="mt-2 text-sm text-zinc-400">Revisited a problem? Add a new session to keep your earlier notes.</p>
    <form onSubmit={submit} className="mt-6">
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <div className="grid gap-5 md:grid-cols-2">
          <div><label htmlFor="log-title">Problem title</label><input autoFocus id="log-title" name="title" required maxLength={200} defaultValue={entry?.title ?? ""} placeholder="Two Sum" /></div>
          <div><label htmlFor="log-url">LeetCode problem URL</label><input id="log-url" name="url" type="url" required maxLength={2048} defaultValue={entry?.url ?? ""} placeholder="https://leetcode.com/problems/two-sum/" /></div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div><label htmlFor="log-difficulty">Difficulty</label><select id="log-difficulty" name="difficulty" defaultValue={entry?.difficulty ?? "easy"}>{Object.entries(difficultyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
          <div><label htmlFor="log-topic">Primary topic</label><input id="log-topic" name="topic" list="leetcode-topics" required maxLength={80} defaultValue={entry?.topic ?? ""} placeholder="Choose or type a topic" /><datalist id="leetcode-topics">{topics.map((topic) => <option key={topic} value={topic} />)}</datalist></div>
          <div><label htmlFor="log-status">Status</label><select id="log-status" name="status" defaultValue={entry?.status ?? "attempted"}>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
          <div><label htmlFor="log-date">Practice date</label><input id="log-date" name="practiced_on" type="date" required max={today} defaultValue={entry?.practiced_on ?? today} /></div>
        </div>
        <div><label htmlFor="log-notes">Notes <span className="font-normal text-zinc-500">(optional)</span></label><textarea id="log-notes" name="notes" rows={4} maxLength={10000} defaultValue={entry?.notes ?? ""} placeholder="What clicked? Where did you get stuck? What would you try next time?" /></div>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="flex flex-wrap gap-3"><button type="submit" className="button-primary">{busy ? "Saving…" : entry ? "Save changes" : "Save session"}</button><button type="button" className="button-secondary" onClick={onCancel}>Cancel</button></div>
      </fieldset>
    </form>
  </section>;
}
