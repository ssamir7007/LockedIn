"use client";

import { useRef, useState } from "react";
import { ArrowUpRight, Flame, Plus, Target } from "lucide-react";
import { LeetcodeForm } from "./leetcode-form";
import { leetcodeProgress, normalizeTopic, sortLogs, difficultyLabels, statusLabels, type LeetcodeLog, type LogInput } from "@/lib/leetcode";

export function LeetcodeTracker({ initialLogs, today }: { initialLogs: LeetcodeLog[]; today: string }) {
  const [logs, setLogs] = useState(initialLogs);
  const [draft, setDraft] = useState<{ id: string; entry?: LeetcodeLog } | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [topic, setTopic] = useState("");
  const [status, setStatus] = useState("");
  const [limit, setLimit] = useState(20);
  const progress = leetcodeProgress(logs, today);
  const filtered = sortLogs(logs).filter((log) => log.title.toLowerCase().includes(search.trim().toLowerCase()) && (!topic || normalizeTopic(log.topic) === topic) && (!status || log.status === status));
  const availableTopics = [...new Set(logs.map((log) => normalizeTopic(log.topic)))].sort();
  function clearFilters() { setSearch(""); setTopic(""); setStatus(""); setLimit(20); }
  function closeForm() { setDraft(null); addButton.current?.focus(); }

  async function save(input: LogInput) {
    if (!draft || inFlight.current) return;
    inFlight.current = true; setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(draft.entry ? `/api/leetcode/${draft.id}` : "/api/leetcode", {
        method: draft.entry ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(30000),
        body: JSON.stringify(draft.entry ? { ...input, expected_updated_at: draft.entry.updated_at } : { ...input, id: draft.id }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Couldn’t save this session.");
      if (!body.log || body.log.id !== draft.id) throw new Error("Couldn’t confirm the save. Refresh your history before retrying.");
      setLogs((previous) => [...previous.filter((log) => log.id !== body.log.id), body.log]);
      setNotice(draft.entry ? "Session updated." : "Practice session saved.");
      clearFilters(); closeForm();
    } catch (failure) {
      setError(failure instanceof Error && failure.name !== "TypeError" && failure.name !== "TimeoutError" ? failure.message : "Connection interrupted. Your session may have saved. Retry this same form or refresh to check your history.");
    } finally { inFlight.current = false; setBusy(false); }
  }

  async function remove(log: LeetcodeLog) {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/leetcode/${log.id}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(30000), body: JSON.stringify({ expected_updated_at: log.updated_at }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Couldn’t delete this session.");
      setLogs((previous) => previous.filter((entry) => entry.id !== log.id));
      setDeleting(null); setNotice("Session deleted. Your progress has been recalculated.");
      addButton.current?.focus();
    } catch (failure) {
      setError(failure instanceof Error && failure.name !== "TypeError" && failure.name !== "TimeoutError" ? failure.message : "Connection interrupted. Refresh to check whether the session was deleted before retrying.");
    } finally { inFlight.current = false; setBusy(false); }
  }

  return <>
    <div className="flex flex-wrap items-end justify-between gap-6"><div><p className="eyebrow">ONE PROBLEM AT A TIME</p><h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">Build your problem-solving muscle.</h1><p className="mt-5 max-w-2xl leading-relaxed text-zinc-400">Log your practice, spot the patterns, and give your next session a purpose.</p></div><button ref={addButton} className="button-primary" disabled={busy || !!draft} onClick={() => { setDraft({ id: crypto.randomUUID() }); setDeleting(null); setError(""); setNotice(""); }}><Plus aria-hidden="true" className="size-4" />Log a problem</button></div>
    <p className="mt-4 text-xs text-zinc-500">Manually logged by you. Practice dates use your profile timezone; nothing is imported from LeetCode.</p>
    <div className="mt-8 grid gap-4 sm:grid-cols-3">
      <section className="rounded-2xl border border-white/10 bg-[#141717] p-6"><p className="text-sm text-zinc-400">Problems solved</p><p className="mt-3 text-3xl font-semibold" data-testid="solved-count">{progress.solved}<span className="text-base font-normal text-zinc-500"> / {progress.unique}</span></p><p className="mt-2 text-xs text-zinc-500">Unique problems · latest status</p></section>
      <section className="rounded-2xl border border-white/10 bg-[#141717] p-6"><p className="flex items-center gap-2 text-sm text-zinc-400"><Flame aria-hidden="true" className="size-4 text-orange-300" />Solving streak</p><p className="mt-3 text-3xl font-semibold" data-testid="streak-count">{progress.streak} <span className="text-base font-normal text-zinc-500">{progress.streak === 1 ? "day" : "days"}</span></p><p className="mt-2 text-xs text-zinc-500">{progress.solvedToday ? "You solved something today." : "Solve one today to keep moving."}</p></section>
      <section className="rounded-2xl border border-white/10 bg-[#141717] p-6"><p className="text-sm text-zinc-400">Practice this week</p><p className="mt-3 text-3xl font-semibold" data-testid="weekly-count">{progress.weeklySessions} <span className="text-base font-normal text-zinc-500">sessions</span></p><p className="mt-2 text-xs text-zinc-500">Monday–Sunday · all statuses</p></section>
    </div>
    {error && <p role="alert" className="error mt-6">{error}</p>}
    <p role="status" className={notice ? "notice mt-6" : "sr-only"}>{notice}</p>
    {draft && <LeetcodeForm key={draft.id} entry={draft.entry} today={today} busy={busy} onSave={save} onCancel={closeForm} />}

    <div className="mt-8 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <section aria-labelledby="topic-progress" className="rounded-2xl border border-white/10 bg-[#141717] p-6"><h2 id="topic-progress" className="text-xl font-semibold">Progress by topic</h2><p className="mt-2 text-sm text-zinc-400">Solved out of unique problems logged in each topic.</p>
        {progress.topicProgress.length ? <ul className="mt-6 space-y-5">{progress.topicProgress.map((item) => <li key={item.topic}><div className="mb-2 flex justify-between gap-4 text-sm"><span>{item.topic}</span><span className="text-zinc-400">{item.solved}/{item.total} · {item.percent}%</span></div><progress aria-label={`${item.topic} solved`} className="progress-bar" value={item.percent} max={100} /></li>)}</ul> : <p className="mt-6 text-sm text-zinc-500">Log your first problem to start seeing patterns.</p>}
      </section>
      <section aria-labelledby="weakest-topics" className="rounded-2xl border border-lime-300/15 bg-lime-300/5 p-6"><Target aria-hidden="true" className="size-5 text-lime-300" /><h2 id="weakest-topics" className="mt-4 text-xl font-semibold">Where to focus next</h2>
        <p className="mt-3 text-sm leading-relaxed text-zinc-400">Your weakest logged topics, ranked by lowest solved percentage, then most unfinished problems. This is a practice signal, not a skill assessment.</p>
        {progress.weakest.length ? <ul className="mt-5 space-y-3">{progress.weakest.map((item) => <li key={item.topic}><button className="w-full rounded-xl border border-white/10 bg-[#141717] p-4 text-left hover:border-lime-300/30" onClick={() => { setTopic(item.topic); setStatus(""); setSearch(""); setLimit(20); document.getElementById("practice-history")?.scrollIntoView({ block: "start" }); }}><span className="text-sm font-medium text-lime-300">{item.topic}</span><span className="mt-1 block text-xs text-zinc-400">{item.total - item.solved} unfinished of {item.total} · View sessions</span></button></li>)}</ul> : <p className="notice mt-5">{logs.length ? "Every logged problem is currently solved. Revisit one after a break or try a new topic." : "Add a few sessions first. Suggestions will come from your own practice history."}</p>}
      </section>
    </div>

    <section aria-labelledby="practice-history" className="mt-10"><div className="flex flex-wrap items-center justify-between gap-4"><h2 id="practice-history" className="text-2xl font-semibold">Practice history</h2><p className="text-sm text-zinc-500">{logs.length} sessions · newest practice date first</p></div>
      {logs.length > 0 && <div className="mt-5 grid gap-4 sm:grid-cols-3"><div><label htmlFor="history-search">Search titles</label><input id="history-search" type="search" value={search} onChange={(event) => { setSearch(event.target.value); setLimit(20); }} placeholder="Find a problem" /></div><div><label htmlFor="history-topic">Topic</label><select id="history-topic" value={topic} onChange={(event) => { setTopic(event.target.value); setLimit(20); }}><option value="">All topics</option>{availableTopics.map((name) => <option key={name}>{name}</option>)}</select></div><div><label htmlFor="history-status">Status</label><select id="history-status" value={status} onChange={(event) => { setStatus(event.target.value); setLimit(20); }}><option value="">All statuses</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div></div>}
      {(search || topic || status) && <button className="mt-3 min-h-12 text-sm text-zinc-400 underline underline-offset-4" onClick={clearFilters}>Clear history filters</button>}
      <p role="status" className="mt-4 text-sm text-zinc-500">Showing {Math.min(limit, filtered.length)} of {filtered.length} matching sessions</p>
      {filtered.length === 0 ? <div className="mt-4 rounded-2xl border border-dashed border-white/15 px-6 py-12 text-center"><h3 className="text-lg font-semibold">{logs.length ? "No sessions match these filters." : "Your first session starts here."}</h3><p className="mt-3 text-sm text-zinc-400">{logs.length ? "Clear a filter to see more of your practice." : "Solve or attempt a problem on LeetCode, then log what you learned."}</p></div> : <ul className="mt-4 space-y-3">{filtered.slice(0, limit).map((log) => <li key={log.id} className="rounded-2xl border border-white/10 bg-[#141717] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2 text-xs"><span className={`rounded-full px-2.5 py-1 ${log.status === "solved" ? "bg-lime-300/10 text-lime-300" : "bg-white/5 text-zinc-300"}`}>{statusLabels[log.status]}</span><span className="text-zinc-500">{difficultyLabels[log.difficulty]} · {normalizeTopic(log.topic)}</span></div><h3 className="mt-3 break-words text-lg font-semibold"><a className="inline-flex items-center gap-2 hover:text-lime-300" href={log.url} target="_blank" rel="noopener noreferrer">{log.title}<ArrowUpRight aria-hidden="true" className="size-4 shrink-0" /><span className="sr-only"> (opens in a new tab)</span></a></h3><p className="mt-2 text-xs text-zinc-500"><time dateTime={log.practiced_on}>{log.practiced_on}</time></p></div>
          <div className="flex gap-2"><button className="button-secondary" disabled={busy || !!draft} aria-label={`Edit ${log.title} session on ${log.practiced_on}`} onClick={() => { setDraft({ id: log.id, entry: log }); setDeleting(null); setError(""); setNotice(""); }}>Edit</button><button className="min-h-12 px-3 text-sm text-zinc-400 hover:text-rose-300" disabled={busy || !!draft} aria-label={`Delete ${log.title} session on ${log.practiced_on}`} onClick={() => { setDeleting(log.id); setError(""); }}>Delete</button></div>
        </div>
        {log.notes && <details className="mt-4 border-t border-white/10 pt-4"><summary className="cursor-pointer text-sm text-zinc-400">Session notes</summary><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-300">{log.notes}</p></details>}
        {deleting === log.id && <div role="group" aria-label="Confirm session deletion" className="error mt-4"><p>Delete this session and its notes? This cannot be undone. Your progress and streak may change.</p><div className="mt-3 flex flex-wrap gap-3"><button disabled={busy} className="button-secondary" onClick={() => remove(log)}>{busy ? "Deleting…" : "Delete session"}</button><button disabled={busy} className="button-secondary" onClick={() => setDeleting(null)}>Keep session</button></div></div>}
      </li>)}</ul>}
      {filtered.length > limit && <button className="button-secondary mt-5" onClick={() => setLimit((current) => current + 20)}>Show more sessions</button>}
    </section>
    <p className="mt-8 max-w-3xl text-xs leading-relaxed text-zinc-500">Progress uses the most recent practice date for each problem; ties use the most recently created session. A later “Needs review” entry moves that problem out of the solved count. Streaks count days with a solved entry, including earlier sessions. Yesterday’s streak stays active until today ends. Editing or deleting entries recalculates these totals.</p>
  </>;
}
