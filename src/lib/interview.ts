import { z } from "zod";
import { plainText } from "./onboarding/schema";

export const interviewKinds = { dsa: "DSA", system_design: "System design", behavioral: "Behavioral · STAR" };
export const kindSchema = z.enum(["dsa", "system_design", "behavioral"]);
export type InterviewKind = z.infer<typeof kindSchema>;
export const createInterviewInput = z.strictObject({ id: z.uuid(), kind: kindSchema });
export const interviewTurnInput = z.strictObject({ request_id: z.uuid(), expected_sequence: z.number().int().min(0).max(9), action: z.enum(["question", "feedback"]), answer: z.string().trim().max(5000).default("") });
export type InterviewTurn = z.infer<typeof interviewTurnInput>;
const rubric = z.strictObject({ score: z.number().int().min(0).max(5), feedback: plainText(500) });
export const feedbackSchema = z.strictObject({
  summary: plainText(800),
  scores: z.strictObject({ substance: rubric, structure: rubric, communication: rubric }),
  strengths: z.array(plainText(300)).min(1).max(3), improvements: z.array(plainText(300)).min(1).max(3), next_steps: z.array(plainText(300)).min(1).max(3),
  star: z.strictObject({ situation: rubric, task: rubric, action: rubric, result: rubric }).nullable(),
});
export type InterviewFeedback = z.infer<typeof feedbackSchema>;
export const interviewMessageSchema = z.object({ id: z.uuid(), role: z.enum(["user", "assistant"]), content: z.string().min(1).max(30000), sequence: z.number().int().min(0), created_at: z.string() });
export const interviewSessionSchema = z.object({ id: z.uuid(), kind: kindSchema, status: z.enum(["in_progress", "completed"]), score: z.number().nullable(), feedback: feedbackSchema.nullable(), started_at: z.string(), completed_at: z.string().nullable() });
export const interviewSnapshotSchema = z.object({ session: interviewSessionSchema, messages: z.array(interviewMessageSchema).max(10) });
export type InterviewMessage = z.infer<typeof interviewMessageSchema>;
export type InterviewSession = z.infer<typeof interviewSessionSchema>;
export type InterviewSnapshot = z.infer<typeof interviewSnapshotSchema>;
export const interviewSessionColumns = "id,kind,status,score,feedback,started_at,completed_at";
export const interviewMessageColumns = "id,role,content,sequence,created_at";
export const streamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("delta"), text: z.string().max(6000) }),
  z.object({ type: z.literal("done"), snapshot: interviewSnapshotSchema }),
  z.object({ type: z.literal("error"), error: z.string().max(1000) }),
]);
export type InterviewStreamEvent = z.infer<typeof streamEventSchema>;

export function validateInterviewTurn(snapshot: InterviewSnapshot, input: InterviewTurn) {
  const { session, messages } = snapshot;
  if (session.status !== "in_progress" || input.expected_sequence !== messages.length) throw new Error("This conversation changed. Reload the saved session before continuing.");
  if (messages.some((message, index) => message.sequence !== index || message.role !== (index % 2 === 0 ? "assistant" : "user"))) throw new Error("This conversation is inconsistent. Start a new session.");
  if (messages.length === 0 && (input.answer || input.action !== "question")) throw new Error("Start the interview before answering.");
  if (messages.length > 0 && !input.answer && input.action === "question") throw new Error("Write an answer first.");
  const answers = messages.filter((message) => message.role === "user").length + Number(Boolean(input.answer));
  if (input.action === "feedback" && answers === 0) throw new Error("Answer at least one question before requesting feedback.");
  if (input.action === "question" && answers >= 5) throw new Error("You’ve reached five answers. Finish the session to get feedback.");
}
export function validateFeedback(raw: unknown, kind: InterviewKind) {
  const report = feedbackSchema.parse(raw);
  if ((kind === "behavioral") !== (report.star !== null)) throw new Error("STAR breakdown is required only for behavioral interviews.");
  return report;
}
export function validateQuestion(raw: string) {
  const text = plainText(6000).parse(raw.trim());
  if ((text.match(/\?/g) ?? []).length !== 1 || !text.endsWith("?")) throw new Error("The interviewer must ask exactly one question ending with a question mark.");
  return text;
}
