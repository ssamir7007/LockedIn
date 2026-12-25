import { dateInTimezone } from "./onboarding/schema";
import type { RoadmapPlan } from "./roadmap/schema";

export type RoadmapTask = {
  id: string; roadmap_id: string; title: string; description: string; kind: string;
  resource_id: string | null; semester: number; month: number; week: number;
  due_date: string | null; sort_order: number; estimated_minutes: number;
  completed: boolean; completed_at: string | null;
};
export type Completion = Pick<RoadmapTask, "completed" | "completed_at">;
export function shiftDate(date: string, days: number) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
export function weekBounds(today: string) {
  const day = new Date(`${today}T12:00:00Z`).getUTCDay();
  const start = shiftDate(today, -((day + 6) % 7));
  return { start, end: shiftDate(start, 6) };
}
export function taskStreak(completions: Completion[], today: string, timezone: string) {
  const days = new Set(completions.filter((task) => task.completed && task.completed_at)
    .map((task) => dateInTimezone(timezone, new Date(task.completed_at!))).filter((day) => day <= today));
  let cursor = days.has(today) ? today : shiftDate(today, -1);
  let count = 0;
  while (days.has(cursor)) { count++; cursor = shiftDate(cursor, -1); }
  return { count, completedToday: days.has(today), days };
}
export function dashboardProgress(tasks: RoadmapTask[], completions: Completion[], today: string, timezone: string) {
  const week = weekBounds(today);
  const scheduled = tasks.filter((task) => task.due_date && task.due_date >= week.start && task.due_date <= week.end);
  const weeklyDone = scheduled.filter((task) => task.completed).length;
  const completed = tasks.filter((task) => task.completed).length;
  const ordered = [...tasks].filter((task) => !task.completed).sort((a, b) =>
    (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || a.sort_order - b.sort_order);
  const due = ordered.filter((task) => task.due_date && task.due_date <= today);
  const thisWeek = ordered.filter(task => task.due_date && task.due_date <= week.end);
  return {
    week, scheduled, weeklyDone, completed, total: tasks.length,
    percentage: tasks.length ? Math.round(completed / tasks.length * 100) : 0,
    weeklyPercentage: scheduled.length ? Math.round(weeklyDone / scheduled.length * 100) : 0,
    overdue: due.filter((task) => task.due_date! < today).length,
    todayTasks: (due.length ? due : thisWeek.length ? thisWeek : ordered).slice(0, 3), isAhead: due.length === 0,
    streak: taskStreak(completions, today, timezone),
  };
}
export function upcomingMilestones(plan: RoadmapPlan, tasks: RoadmapTask[], today: string) {
  return plan.semesters.flatMap((semester, si) => semester.months.flatMap((month) => month.weeks.map((week) => {
    const related = tasks.filter((task) => task.semester === si + 1 && task.month === Number(month.month.slice(5)) && task.week === week.week);
    return { key: `${semester.label}-${month.month}-${week.week}`, title: week.milestone,
      due: related.filter(task => !task.completed && task.due_date).map(task => task.due_date!).sort().at(-1) ?? null,
      completed: related.filter((task) => task.completed).length, total: related.length };
  }))).filter((milestone) => milestone.total > milestone.completed && milestone.due && milestone.due >= today)
    .sort((a, b) => a.due!.localeCompare(b.due!)).slice(0, 4);
}
export function formatDay(date: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}
