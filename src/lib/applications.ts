import { z } from "zod";
import { plainText } from "./onboarding/schema";

export const applicationInput = z.strictObject({
  school: plainText(90),
  program: z.union([z.literal(""), plainText(90)]),
  deadline: z.iso.date().min(10).refine(value => value >= "1900-01-01", "Enter a valid deadline."),
  submitted: z.boolean(),
});
export const applicationKey = z.strictObject({ id: z.uuid(), updated_at: z.iso.datetime({ offset: true }) });
export const applicationUpdate = applicationInput.extend(applicationKey.shape);
export type Application = z.infer<typeof applicationUpdate>;
export type School = Pick<Application, "school" | "program" | "deadline">;
export const applicationColumns = "id,school,program,deadline,submitted,updated_at";

export function byDeadline(a: School, b: School) {
  return a.deadline.localeCompare(b.deadline) || a.school.localeCompare(b.school);
}

export function deadlineLabel(date: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(date + "T12:00:00Z"));
}

export function countdown(deadline: string, today: string) {
  const days = (Date.parse(deadline) - Date.parse(today)) / 86400000;
  return days < 0 ? "Deadline passed" : days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `${days} days left`;
}
