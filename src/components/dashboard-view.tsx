"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays, CheckCircle2, Flame, Target } from "lucide-react";
import { dashboardProgress, formatDay, shiftDate, upcomingMilestones, type Completion, type RoadmapTask } from "@/lib/progress";
import type { CatalogResource, RoadmapPlan } from "@/lib/roadmap/schema";
import { SaveStatus, TaskChecklist, useTaskProgress } from "./task-checklist";
import { AdjustRoadmap } from "./adjust-roadmap";
import { countdown, deadlineLabel, type Application } from "@/lib/applications";

export function DashboardView({ name, timezone, today, weeklyHours, plan, initialTasks, archivedCompletions, resources, applications = [] }: {
  applications?: Application[];
  name: string; timezone: string; today: string; weeklyHours: number; plan: RoadmapPlan;
  initialTasks: RoadmapTask[]; archivedCompletions: Completion[]; resources: CatalogResource[];
}) {
  const progress = useTaskProgress(initialTasks);
  const [adjusting, setAdjusting] = useState(false);
  const stats = dashboardProgress(progress.tasks, [...archivedCompletions, ...progress.tasks], today, timezone);
  const milestones = upcomingMilestones(plan, progress.tasks, today);
  const upcoming = applications.filter(a => !a.submitted && a.deadline >= today).slice(0, 3);
  const checklist = { resources, today, onToggle: progress.toggle, savingId: progress.savingId, disabled: progress.busy || adjusting };
  return <>
    <div className="flex flex-wrap items-end justify-between gap-5"><div><p className="eyebrow">YOUR DAILY FOCUS · {formatDay(today)}</p><h1 className="mt-3 text-4xl font-semibold tracking-tight">Let’s make it count{name ? `, ${name}` : ""}.</h1><p className="mt-3 text-zinc-400">Small steps. Real progress. Your next move is right here.</p></div><Link href="/roadmap" className="button-secondary">View full roadmap</Link></div>
    <SaveStatus error={progress.error} status={progress.status} />
    <div className="my-8 grid gap-4 sm:grid-cols-3">
      <section className="rounded-2xl border border-white/10 bg-[#121515] p-6">
        <div className="flex items-center gap-2 text-sm text-zinc-400"><Target size={17} />This week’s plan</div>
        {stats.scheduled.length ? <>
          <p className="mt-4 text-3xl font-semibold">{stats.weeklyDone}<span className="text-lg text-zinc-500"> / {stats.scheduled.length} {stats.scheduled.length === 1 ? "task" : "tasks"}</span></p>
          <progress className="progress-bar mt-4" max={100} value={stats.weeklyPercentage} aria-label="This week's scheduled tasks completed" />
          <p className="mt-3 text-xs text-zinc-500">Due {formatDay(stats.week.start)}–{formatDay(stats.week.end)} · {stats.weeklyPercentage}% complete</p>
        </> : <>
          <p className="mt-4 text-2xl font-semibold">No tasks due</p>
          <p className="mt-3 text-sm text-zinc-400">{formatDay(stats.week.start)}–{formatDay(stats.week.end)}{milestones[0]?.due && ` · Next milestone ${formatDay(milestones[0].due)}`}</p>
        </>}
      </section>
      <section className="rounded-2xl border border-white/10 bg-[#121515] p-6"><div className="flex items-center gap-2 text-sm text-zinc-400"><Flame size={17} className="text-amber-300" />Task streak</div><p className="mt-4 text-3xl font-semibold">{stats.streak.count}<span className="text-lg text-zinc-500"> {stats.streak.count === 1 ? "day" : "days"}</span></p><div className="mt-4 flex gap-2" aria-label="Completion activity over the last seven days">{Array.from({ length: 7 }, (_, i) => shiftDate(today, i - 6)).map((date) => <span key={date} title={`${formatDay(date)}: ${stats.streak.days.has(date) ? "completed a task" : "no completions"}`} className={`h-3 flex-1 rounded ${stats.streak.days.has(date) ? "bg-lime-300" : "bg-white/10"}`} />)}</div><p className="mt-3 text-xs text-zinc-500">{stats.streak.completedToday ? "You showed up today." : "Complete a task to keep moving."} · {timezone}</p></section>
      <section className="rounded-2xl border border-white/10 bg-[#121515] p-6"><div className="flex items-center gap-2 text-sm text-zinc-400"><CheckCircle2 size={17} />Roadmap progress</div><p className="mt-4 text-3xl font-semibold">{stats.percentage}<span className="text-lg text-zinc-500">%</span></p><progress className="progress-bar mt-4" max={100} value={stats.percentage} aria-label="Active roadmap completion" /><p className="mt-3 text-xs text-zinc-500">{stats.completed} of {stats.total} tasks in your active plan</p></section>
    </div>
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-6">
        <section className="rounded-2xl border border-lime-300/20 bg-[#141a13] p-5 sm:p-7"><p className="eyebrow">ONE FOCUSED STEP</p><h2 className="mt-3 text-2xl font-semibold">What to do today</h2><p className="mt-3 mb-6 text-sm leading-relaxed text-zinc-400">{stats.overdue ? `${stats.overdue} overdue ${stats.overdue === 1 ? "task" : "tasks"}. Start with the earliest, or adjust your plan if your schedule changed.` : stats.isAhead && stats.todayTasks.length ? "You’re clear on deadlines. Here’s what you can start next." : "Focus on the tasks below, one at a time."}</p>
          {stats.todayTasks.length ? <TaskChecklist {...checklist} tasks={stats.todayTasks} /> : <div className="rounded-xl bg-lime-300/5 p-6"><CheckCircle2 className="mb-3 text-lime-300" /><p className="font-medium">{stats.total ? "You’ve completed your roadmap." : "No tasks in this plan yet."}</p><p className="mt-2 text-sm text-zinc-400">{stats.total ? "Take a moment to appreciate the work. Adjust your plan when you’re ready for what’s next." : "Try adjusting your roadmap to create your next steps."}</p></div>}
        </section>
        <section className="rounded-2xl border border-white/10 bg-[#121515] p-5 sm:p-7"><h2 className="text-xl font-semibold">This week’s checklist</h2><p className="mt-2 mb-5 text-sm text-zinc-500">Monday–Sunday, based on task due dates. Completed tasks stay here so you can undo a check.</p>{stats.scheduled.length ? <TaskChecklist {...checklist} tasks={stats.scheduled} /> : <p className="rounded-xl border border-dashed border-white/10 p-6 text-sm text-zinc-400">No tasks are due this week. Your next scheduled tasks appear above.</p>}</section>
      </div>
      <aside className="space-y-6">
        <section className="rounded-2xl border border-white/10 bg-[#121515] p-6">
          <h2 className="font-semibold">Grad school deadlines</h2>
          {upcoming.length ? <ul className="divide-y divide-white/10">{upcoming.map(a =>
            <li className="py-3" key={a.id}>
              <p className="text-sm font-medium">{a.school}</p>
              {a.program && <p className="mt-1 text-xs text-zinc-400">{a.program}</p>}
              <p className="mt-1 text-xs text-lime-200">{deadlineLabel(a.deadline)} · {countdown(a.deadline, today)}</p>
            </li>)}</ul> : <p className="mt-3 text-sm text-zinc-400">Add your programs to plan around application dates.</p>}
          <Link href="/applications" className="mt-3 inline-block text-sm font-medium text-lime-300 hover:underline">{applications.length ? "Manage applications" : "Add a grad school"} →</Link>
        </section>
        <section className="rounded-2xl border border-white/10 bg-[#121515] p-6"><h2 className="flex items-center gap-2 font-semibold"><CalendarDays size={19} className="text-lime-300" />Upcoming milestones</h2><ul className="mt-5 space-y-5">{milestones.map((milestone) => <li key={milestone.key} className="border-l-2 border-lime-300/30 pl-4"><p className="text-xs text-lime-200">{formatDay(milestone.due!)}</p><p className="mt-2 text-sm leading-relaxed">{milestone.title}</p><p className="mt-2 text-xs text-zinc-500">{milestone.completed}/{milestone.total} tasks completed</p></li>)}</ul>{!milestones.length && <p className="mt-4 text-sm text-zinc-400">No upcoming milestones. Review your roadmap for completed or overdue work.</p>}</section><AdjustRoadmap weeklyHours={weeklyHours} disabled={progress.busy} onPendingChange={setAdjusting} /></aside>
    </div>
  </>;
}
