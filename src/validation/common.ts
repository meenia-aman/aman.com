import { z } from "zod";
import { safeUrl } from "./url";

export type RequestSchema<T> = Pick<z.ZodType<T>, "safeParse">;

export const link = z.object({
  label: z.string().trim().min(1).max(48),
  url: z.string().trim().max(2048).refine(safeUrl, "Use an HTTP, HTTPS, mailto, or local URL."),
});

export const tags = z.array(z.string().trim().min(1).max(48)).max(24)
  .transform((values) => [...new Map(values.map((value) => [value.toLowerCase(), value])).values()]);

export const slugSchema = z.string().trim().min(1).max(96).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, digits and hyphens.");
export const versionSchema = z.coerce.number().int().positive();

export const uuidSchema = z.uuid();

export function fieldErrors(error: z.ZodError) {
  return z.flattenError(error).fieldErrors;
}
