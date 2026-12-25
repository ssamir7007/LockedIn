import { z } from "zod";
import { fields, plainText } from "./onboarding/schema";

// Checked against BLS OOH on 2026-12-08. Update this snapshot and its sources together.
// All experience levels, national annual wages in USD, May 2025; not offer estimates.
export const salaryBenchmarks = [
  { resource_id: "00000000-0000-4000-8000-000000000010", occupation: "Software developers", lower: 82460, median: 135980, upper: 214670 },
  { resource_id: "00000000-0000-4000-8000-000000000011", occupation: "Data scientists", lower: 67240, median: 120230, upper: 199130 },
  { resource_id: "00000000-0000-4000-8000-000000000012", occupation: "Information security analysts", lower: 75090, median: 129180, upper: 199850 },
  { resource_id: "00000000-0000-4000-8000-000000000013", occupation: "Computer and information research scientists", lower: 82200, median: 140300, upper: 230630 },
] as const;
const benchmarkFields: Record<(typeof fields)[number], readonly number[]> = { swe: [0], ml_ai: [1, 3], security: [2], data: [1], web3: [0], undecided: [0, 1, 2, 3] };
export function availableBenchmarks(field: (typeof fields)[number], market: "us" | "other", catalogIds: Set<string>) {
  return market === "us" ? benchmarkFields[field].map((index) => salaryBenchmarks[index]).filter((item) => catalogIds.has(item.resource_id)) : [];
}
const careerText = (max: number) => plainText(max).refine(
  (value) => !/\p{Sc}|\b\d[\d,.]*\s*(?:k|thousand|million)\b|\b\d{1,3}(?:,\d{3})+\b|\b\d{5,}\b/iu.test(value),
  "Do not put pay amounts in prose; reference the supplied salary benchmark IDs instead.",
);
export const explorationAnswerSchema = z.strictObject({
  summary: careerText(900),
  sections: z.array(z.strictObject({ heading: careerText(80), body: careerText(700) })).min(1).max(4),
  next_steps: z.array(careerText(250)).min(1).max(3),
  resource_ids: z.array(z.uuid()).max(3),
  salary: z.strictObject({ context: careerText(500), resource_ids: z.array(z.uuid()).max(3) }).nullable(),
  follow_ups: z.array(careerText(180)).min(1).max(2),
});
export const explorationInputSchema = z.strictObject({
  field: z.enum(fields), market: z.enum(["us", "other"]), location: z.string().trim().max(100),
  question: z.string().trim().min(5, "Ask a question with at least five characters.").max(1200),
  history: z.array(z.strictObject({ question: z.string().max(500), answer: z.string().max(1800) })).max(2),
}).refine((value) => value.market !== "other" || value.location.length >= 2, { path: ["location"], message: "Enter the country or region you want to explore." });
export type ExplorationInput = z.infer<typeof explorationInputSchema>;
export type ExplorationAnswer = z.infer<typeof explorationAnswerSchema>;
export const explorationResourceSchema = z.object({ id: z.uuid(), title: z.string(), url: z.url().startsWith("https://"), type: z.string(), field: z.string(), difficulty: z.string(), cost: z.string() });
export const explorationResponseSchema = z.object({ answer: explorationAnswerSchema, resources: z.array(explorationResourceSchema).max(6) });
export type ExplorationResponse = z.infer<typeof explorationResponseSchema>;

export function validateExploration(raw: unknown, input: ExplorationInput, catalogIds: Set<string>) {
  const answer = explorationAnswerSchema.parse(raw);
  if (new Set(answer.resource_ids).size !== answer.resource_ids.length || answer.resource_ids.some((id) => !catalogIds.has(id))) throw new Error("Recommend only distinct IDs from the supplied catalog.");
  const salaryIds = answer.salary?.resource_ids ?? [];
  const allowed = new Set<string>(availableBenchmarks(input.field, input.market, catalogIds).map((item) => item.resource_id));
  if (new Set(salaryIds).size !== salaryIds.length || salaryIds.some((id) => !allowed.has(id))) throw new Error("Salary references must be distinct IDs from the supplied market and field benchmarks.");
  return answer;
}

export function compactExplorationHistory(items: { question: string; response: ExplorationResponse }[]) {
  return items.slice(-2).map(({ question, response }) => ({ question: question.slice(0, 500), answer: [response.answer.summary, ...response.answer.sections.map((section) => `${section.heading}: ${section.body}`), ...response.answer.next_steps].join("\n").slice(0, 1800) }));
}
