import { z } from "zod";

export const fields = ["swe", "ml_ai", "security", "data", "web3", "undecided"] as const;
export const fieldLabels: Record<(typeof fields)[number], string> = {
  swe: "Software engineering", ml_ai: "ML / AI", security: "Cybersecurity", data: "Data", web3: "Web3", undecided: "Still exploring",
};
export const goalLabels = { internship: "Land an internship", full_time: "Find a full-time role", grad_school: "Prepare for grad school" };
export const quizSchema = z.strictObject({
  school_year: z.number().int().min(1).max(8),
  graduation_date: z.iso.date(),
  target_field: z.enum(fields),
  weekly_hours: z.number().int().min(1).max(80),
  languages: z.array(z.string().trim().min(1).max(40)).max(20),
  dsa_level: z.enum(["beginner", "intermediate", "advanced"]),
  projects: z.string().trim().max(2000),
  internships: z.string().trim().max(2000),
  goals: z.array(z.enum(["internship", "full_time", "grad_school"])).min(1).max(3),
  timezone: z.string().max(80).refine((value) => {
    try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
  }, "Choose a valid timezone."),
});
export type Quiz = z.infer<typeof quizSchema>;
export const messageSchema = z.strictObject({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(1500) });
export type InterestMessage = z.infer<typeof messageSchema>;
export const discoveryRequestSchema = z.strictObject({
  quiz: quizSchema,
  messages: z.array(messageSchema).max(6).refine((messages) => messages.length % 2 === 0 && messages.every((message, i) => message.role === (i % 2 === 0 ? "assistant" : "user")), "The conversation must contain complete question/answer pairs."),
});

// AI prose is rendered as plain text. All navigable URLs come from the catalog.
export const plainText = (max: number) => z.string().trim().min(1).max(max).refine(
  (value) => !/(?:[a-z][a-z\d+.-]*:\/\/|www\.|\[[^\]]*\]\(|\b[\w-]+\.(?:com|org|net|io|edu|dev|ai)\b)/i.test(value),
  "Do not include URLs; use a catalog resource_id.",
);
export const discoverySchema = z.strictObject({
  message: plainText(1200),
  recommendations: z.array(z.strictObject({ field: z.enum(["swe", "ml_ai", "security", "data", "web3"]), reason: plainText(400) })).max(3),
}).superRefine((value, ctx) => {
  if (value.recommendations.length === 1) ctx.addIssue({ code: "custom", message: "Suggest two or three fields, or ask a question with no recommendations." });
  if (new Set(value.recommendations.map((r) => r.field)).size !== value.recommendations.length) ctx.addIssue({ code: "custom", message: "Suggest distinct fields." });
});
export type Discovery = z.infer<typeof discoverySchema>;

export function validateGraduation(quiz: Quiz, today: string) {
  if (quiz.graduation_date < today) throw new Error("Graduation date must be today or later.");
  if (Number(quiz.graduation_date.slice(0, 4)) > Number(today.slice(0, 4)) + 10) throw new Error("Choose a graduation date within the next ten years.");
}

export function dateInTimezone(timezone: string, date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
