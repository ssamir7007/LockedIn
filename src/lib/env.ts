import "server-only";
import { z } from "zod";

export function getAppUrl() {
  const raw = process.env.APP_URL ?? (process.env.NODE_ENV === "production" ? undefined : "http://localhost:3000");
  return z.url().parse(raw).replace(/\/$/, "");
}

// This module cannot be imported by Client Components.
export function getAiApiKey() {
  return z.string().min(1, "Set AI_API_KEY in .env.local before using AI features.").parse(process.env.AI_API_KEY);
}
