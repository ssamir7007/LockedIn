"use client";

import { CalendarDays } from "lucide-react";
import { TaskChecklist, SaveStatus, useTaskProgress } from "./task-checklist";
import type { CatalogResource, RoadmapPlan } from "@/lib/roadmap/schema";
import type { RoadmapTask } from "@/lib/progress";

export function RoadmapView({ plan, initialTasks, resources, today, archived }: {
  plan: RoadmapPlan; initialTasks: RoadmapTask[]; resources: CatalogResource[]; today: string; archived: boolean;
}) {
  const progress = useTaskProgress(initialTasks);
  return <><SaveStatus error={progress.error} status={progress.status} /><div className="mt-10 space-y-10">{plan.semesters.map((semester, si) => <section key={semester.label}>
    <h2 className="mb-5 flex items-center gap-3 text-2xl font-semibold"><CalendarDays size={22} className="text-lime-300" />{semester.label}</h2>
    <div className="space-y-4">{semester.months.map((month, mi) => {
      const monthTasks = progress.tasks.filter((task) => task.semester === si + 1 && task.month === Number(month.month.slice(5)));
      return <details key={month.month} open={mi === 0} className="rounded-2xl border border-white/10 bg-[#121515]">
        <summary className="cursor-pointer p-6"><span className="ml-2 font-semibold">{new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month.month}-01T12:00:00Z`))}</span><span className="ml-3 text-sm text-lime-200">{monthTasks.filter((task) => task.completed).length}/{monthTasks.length} done</span><span className="mt-3 block text-sm leading-relaxed text-zinc-400">{month.goal}</span></summary>
        <div className="space-y-6 border-t border-white/10 p-5 sm:p-6">{month.weeks.map((week) => <section key={week.week}><h3 className="mb-3 text-sm font-semibold text-lime-200">Week {week.week} · {week.milestone}</h3><TaskChecklist tasks={monthTasks.filter((task) => task.week === week.week)} resources={resources} today={today} onToggle={archived ? undefined : progress.toggle} savingId={progress.savingId} disabled={progress.busy} /></section>)}</div>
      </details>;
    })}</div>
  </section>)}</div></>;
}
