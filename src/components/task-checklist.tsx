"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Check, Clock3, LoaderCircle } from "lucide-react";
import { formatDay, type RoadmapTask } from "@/lib/progress";
import type { CatalogResource } from "@/lib/roadmap/schema";

export function useTaskProgress(initialTasks: RoadmapTask[]) {
  const router = useRouter();
  const [tasks, setTasks] = useState(initialTasks);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [refreshing, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const inFlight = useRef(false);
  async function toggle(task: RoadmapTask) {
    if (inFlight.current || refreshing) return;
    inFlight.current = true; setSavingId(task.id); setError(""); setStatus("");
    try {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: !task.completed, expected_completed: task.completed }),
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Couldn’t save this task. Please try again.");
      setTasks((current) => current.map((item) => item.id === task.id ? result.task : item));
      setStatus(result.task.completed ? "Task completed. Progress saved." : "Task reopened. Progress saved.");
      startTransition(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error && e.name === "Error" ? e.message : "Couldn’t confirm the save. Refresh the page to check, then try again.");
    } finally { inFlight.current = false; setSavingId(null); }
  }
  return { tasks, toggle, savingId, busy: savingId !== null || refreshing, error, status };
}

export function TaskChecklist({ tasks, resources, today, onToggle, savingId, disabled = false }: {
  tasks: RoadmapTask[]; resources: CatalogResource[]; today: string;
  onToggle?: (task: RoadmapTask) => void; savingId?: string | null; disabled?: boolean;
}) {
  const catalog = new Map(resources.map((resource) => [resource.id, resource]));
  return <ul className="space-y-3">{tasks.map((task) => {
    const resource = task.resource_id ? catalog.get(task.resource_id) : undefined;
    const overdue = !task.completed && task.due_date && task.due_date < today;
    return <li key={task.id} className={`rounded-xl border p-4 sm:p-5 ${task.completed ? "border-lime-300/10 bg-lime-300/[.025]" : "border-white/10 bg-white/[.02]"}`}>
      <div className="flex items-start gap-3">
        {onToggle ? <button type="button" role="checkbox" aria-checked={task.completed} aria-label={`${task.completed ? "Reopen" : "Complete"}: ${task.title}`} disabled={disabled} onClick={() => onToggle(task)} className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${task.completed ? "border-lime-300 bg-lime-300 text-zinc-950" : "border-zinc-600 hover:border-lime-300"}`}>
          {savingId === task.id ? <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" /> : task.completed ? <Check size={17} /> : null}
        </button> : <span className="mt-1 text-lime-300" aria-label={task.completed ? "Completed" : "Incomplete"}>{task.completed ? <Check size={19} /> : <span className="block h-5 w-5 rounded border border-zinc-600" />}</span>}
        <div className="min-w-0 flex-1"><h3 className={`font-medium ${task.completed ? "text-zinc-400 line-through" : "text-zinc-100"}`}>{task.title}</h3><p className="mt-2 text-sm leading-relaxed text-zinc-400">{task.description}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-500"><span className="rounded bg-white/5 px-2 py-1">{task.kind}</span><span className="inline-flex items-center gap-1"><Clock3 size={13} />{task.estimated_minutes} min</span>{task.due_date && <span className={overdue ? "text-amber-300" : ""}>{overdue ? "Overdue · " : "Due "}{formatDay(task.due_date)}</span>}</div>
          {resource && <a href={resource.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 text-sm text-lime-300 hover:underline"><BookOpen size={14} />{resource.title}<span className="text-xs text-zinc-500">· {resource.cost}</span></a>}
        </div>
      </div>
    </li>;
  })}</ul>;
}

export function SaveStatus({ error, status }: { error: string; status: string }) {
  return <>{error && <p className="error my-4" role="alert">{error}</p>}<p className="sr-only" role="status">{status}</p></>;
}
