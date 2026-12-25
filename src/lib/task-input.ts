import { z } from "zod";
export const completionInput = z.strictObject({ completed: z.boolean(), expected_completed: z.boolean() });
export const taskIdInput = z.uuid();
export const adjustmentInput = z.strictObject({ weekly_hours: z.number().int().min(1).max(80), instructions: z.string().trim().max(1000) });
