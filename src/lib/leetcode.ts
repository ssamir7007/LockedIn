import { z } from "zod";
import { shiftDate, weekBounds } from "./progress";

export const topics = ["Arrays", "Hash maps", "Two pointers", "Sliding window", "Stacks", "Binary search", "Linked lists", "Trees", "Tries", "Heaps", "Backtracking", "Graphs", "Dynamic programming", "Greedy", "Intervals", "Bit manipulation", "Math & geometry"] as const;
export const difficultyLabels = { easy: "Easy", medium: "Medium", hard: "Hard" };
export const statusLabels = { attempted: "Attempted", solved: "Solved", review: "Needs review" };

export function canonicalProblemUrl(value: string): string | null {
  try {
    // Check the input as well as parsed URL: URL parsing otherwise fixes backslashes silently.
    if (!/^https:\/\//i.test(value) || /[\s\\]/.test(value)) return null;
    const url = new URL(value);
    if (url.protocol !== "https:" || !["leetcode.com", "www.leetcode.com"].includes(url.hostname) || url.username || url.password || url.port) return null;
    const match = /^\/problems\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\/(?:description|solutions|submissions|editorial))?\/?$/.exec(url.pathname);
    return match ? `https://leetcode.com/problems/${match[1]}/` : null;
  } catch { return null; }
}
export function normalizeTopic(value: string) {
  const text = value.trim().replace(/\s+/g, " ").toLowerCase();
  return topics.find((topic) => topic.toLowerCase() === text) ?? text.charAt(0).toUpperCase() + text.slice(1);
}
export const logFields = {
  title: z.string().trim().min(1, "Add a problem title.").max(200),
  url: z.string().trim().max(2048).transform((value, ctx) => {
    const url = canonicalProblemUrl(value);
    if (!url) { ctx.addIssue({ code: "custom", message: "Use an HTTPS LeetCode problem URL, such as https://leetcode.com/problems/two-sum/." }); return z.NEVER; }
    return url;
  }),
  difficulty: z.enum(["easy", "medium", "hard"]),
  topic: z.string().trim().min(1, "Choose or enter a topic.").max(80).transform(normalizeTopic),
  status: z.enum(["attempted", "solved", "review"]),
  practiced_on: z.iso.date("Choose a valid practice date."),
  notes: z.string().trim().max(10000, "Keep notes under 10,000 characters."),
};
export const logInput = z.strictObject(logFields);
export const createLogInput = z.strictObject({ id: z.uuid(), ...logFields });
export const updateLogInput = z.strictObject({ ...logFields, expected_updated_at: z.iso.datetime({ offset: true }) });
export const deleteLogInput = z.strictObject({ expected_updated_at: z.iso.datetime({ offset: true }) });
export type LogInput = z.infer<typeof logInput>;
export type LeetcodeLog = LogInput & { id: string; created_at: string; updated_at: string };
export const logColumns = "id,title,url,difficulty,topic,status,practiced_on,notes,created_at,updated_at";

export function sortLogs(logs: LeetcodeLog[]) {
  return [...logs].sort((a, b) => b.practiced_on.localeCompare(a.practiced_on) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
}

export function leetcodeProgress(logs: LeetcodeLog[], today: string) {
  const eligible = sortLogs(logs.filter((log) => log.practiced_on <= today));
  const latest = new Map<string, LeetcodeLog>();
  for (const log of eligible) {
    const key = canonicalProblemUrl(log.url) ?? log.url;
    if (!latest.has(key)) latest.set(key, log);
  }
  const byTopic = new Map<string, { topic: string; total: number; solved: number; review: number }>();
  for (const log of latest.values()) {
    const name = normalizeTopic(log.topic);
    const topic = byTopic.get(name) ?? { topic: name, total: 0, solved: 0, review: 0 };
    topic.total++; topic.solved += Number(log.status === "solved"); topic.review += Number(log.status === "review");
    byTopic.set(name, topic);
  }
  const topicProgress = [...byTopic.values()].map((topic) => ({ ...topic, percent: Math.round(topic.solved / topic.total * 100) })).sort((a, b) => a.topic.localeCompare(b.topic));
  const weakest = topicProgress.filter((topic) => topic.solved < topic.total).sort((a, b) =>
    a.solved / a.total - b.solved / b.total || (b.total - b.solved) - (a.total - a.solved) || a.topic.localeCompare(b.topic)).slice(0, 3);
  const days = new Set(eligible.filter((log) => log.status === "solved").map((log) => log.practiced_on));
  let cursor = days.has(today) ? today : shiftDate(today, -1);
  let streak = 0;
  while (days.has(cursor)) { streak++; cursor = shiftDate(cursor, -1); }
  const week = weekBounds(today);
  return { unique: latest.size, solved: [...latest.values()].filter((log) => log.status === "solved").length,
    weeklySessions: eligible.filter((log) => log.practiced_on >= week.start && log.practiced_on <= week.end).length,
    streak, solvedToday: days.has(today), topicProgress, weakest };
}
