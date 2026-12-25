import { byDeadline, type Application, type School } from "../applications";
import { shiftDate } from "../progress";
import type { RoadmapPlan, Schedule } from "./schema";

type Task = RoadmapPlan["semesters"][number]["months"][number]["weeks"][number]["tasks"][number];
type Reservation = { due: string; task: Task };
export type Reservations = Map<string, Reservation[]>;

// Keep the actual checklist dates under server control. The model plans the
// remaining work around these blocks and never chooses an application cutoff.
export function reserveDeadlines(applications: Application[], today: string, schedule: Schedule) {
  const slots = schedule.flatMap(s => s.months.flatMap(m => m.weeks));
  const end = slots.at(-1)!.due_date;
  const schools: School[] = applications.filter(a => !a.submitted && a.deadline >= today)
    .sort(byDeadline).map(({ school, program, deadline }) => ({ school, program, deadline }));
  const blocks: Reservations = new Map();
  const remaining = slots.map(slot => slot.max_minutes);
  let count = slots.length;
  function reserve(school: School, prep: boolean) {
    const target = shiftDate(school.deadline, prep ? -28 : -2);
    if (target > end || (prep && target < today)) return;
    // Choose the latest week that starts in time, moving earlier if it is full.
    let i = slots.findIndex(s => s.due_date >= target);
    while (i >= 0 && remaining[i] < (prep ? 60 : 15)) i--;
    if (i < 0 || count >= 48) {
      if (prep) return;
      throw new Error("Too many overlapping application deadlines to fit this schedule. Check your dates, mark submitted applications or increase your weekly hours.");
    }
    const slot = slots[i];
    const due = target < today ? today : target < slot.due_date ? target : slot.due_date;
    const minutes = Math.min(prep ? 60 : 45, Math.max(15, remaining[i] - 15));
    const title = (prep ? "Prepare materials for " : "Review and submit to ") + school.school;
    const description = [school.program, "Application deadline " + school.deadline + ".",
      prep ? "Request letters and transcripts, then tailor your statement to the program." :
        "Confirm the portal cutoff and time zone. Check letters and documents, submit and save the receipt."].filter(Boolean).join(" · ");
    const list = blocks.get(slot.due_date) ?? [];
    list.push({ due, task: { title, description, estimated_minutes: minutes, resource_id: null, kind: "resume" } });
    blocks.set(slot.due_date, list);
    remaining[i] -= minutes;
    count++;
  }
  // Protect final reviews before allocating earlier preparation time.
  for (const school of schools) if (school.deadline <= end) reserve(school, false);
  for (const school of schools) reserve(school, true);
  for (const list of blocks.values()) list.sort((a, b) => a.due.localeCompare(b.due));
  const available = schedule.map(s => ({ ...s, months: s.months.map(m => ({ ...m, weeks: m.weeks.map(w => {
    const reserved = blocks.get(w.due_date) ?? [];
    return { ...w, max_minutes: Math.max(15, w.max_minutes - reserved.reduce((sum, b) => sum + b.task.estimated_minutes, 0)),
      ...(reserved.length && { reserved: reserved.map(b => ({ work: b.task.title, due: b.due })) }) };
  }) })) }));
  return { schools, blocks, available };
}
