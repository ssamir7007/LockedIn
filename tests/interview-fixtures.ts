import type { InterviewFeedback, InterviewSnapshot } from "../src/lib/interview";
export const interviewId = "60000000-0000-4000-8000-000000000001";
export const questionId = "60000000-0000-4000-8000-000000000002";
export const requestId = "60000000-0000-4000-8000-000000000003";
export const time = "2026-12-08T12:00:00Z";
export const feedback: InterviewFeedback = {
  summary: "You explained your role clearly and can add more detail about the outcome.",
  scores: { substance: { score: 3, feedback: "Give a concrete example." }, structure: { score: 4, feedback: "Your reasoning follows a clear sequence." }, communication: { score: 5, feedback: "You explained your choices clearly." } },
  strengths: ["Clear explanation"], improvements: ["Quantify the result"], next_steps: ["Practice describing one measurable outcome"], star: null,
};
export const initialInterview: InterviewSnapshot = { session: { id: interviewId, kind: "dsa", status: "in_progress", score: null, feedback: null, started_at: time, completed_at: null }, messages: [] };
export const startedInterview: InterviewSnapshot = { ...initialInterview, messages: [{ id: questionId, role: "assistant", content: "How would you find two values that sum to a target?", sequence: 0, created_at: time }] };
export const finishedInterview: InterviewSnapshot = { session: { ...initialInterview.session, status: "completed", score: 80, feedback, completed_at: time }, messages: [...startedInterview.messages, { id: requestId, role: "user", content: "I would use a hash map.", sequence: 1, created_at: time }] };
