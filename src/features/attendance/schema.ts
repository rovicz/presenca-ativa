import { z } from "zod";

const slot = z.object({
  id: z.string(),
  day: z.number().int().min(0).max(6),
  start: z.string(),
  end: z.string(),
  hours: z.number().int().positive(),
  room: z.string(),
});
const status = z.enum(["PRESENT", "ABSENT", "CERTIFICATE"]);
export const workspaceSchema = z.object({
  semester: z.object({ name: z.string(), start: z.string(), end: z.string() }),
  subjects: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      total: z.number().int().positive(),
      limit: z.number().int().nonnegative(),
      certificateCounts: z.boolean(),
      color: z.string(),
      slots: z.array(slot),
    }),
  ),
  sessions: z.array(
    z.object({
      id: z.string(),
      subjectId: z.string(),
      date: z.string(),
      start: z.string(),
      end: z.string(),
      hours: z.number().int().positive(),
      room: z.string(),
      cancelled: z.boolean().optional(),
      status: status.optional(),
      history: z.array(status).optional(),
    }),
  ),
  threshold: z.number().min(0).max(100),
  reminders: z.boolean(),
});
