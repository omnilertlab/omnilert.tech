import type { z } from "zod";

/**
 * Parses a JSON text column through its Zod contract (DB-3).
 * Corrupted or non-conforming payloads fall back to the supplied default so a
 * bad row can never crash a page render.
 */
export function parseJsonColumn<S extends z.ZodTypeAny>(schema: S, raw: string | null | undefined, fallback: z.infer<S>): z.infer<S> {
  if (typeof raw !== "string" || raw.length === 0) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = schema.safeParse(parsed);
    return result.success ? (result.data as z.infer<S>) : fallback;
  } catch {
    return fallback;
  }
}

export function toDate(value: number | Date | null | undefined): Date {
  if (value instanceof Date) return value;
  if (typeof value === "number" && Number.isFinite(value)) return new Date(value);
  return new Date(0);
}
