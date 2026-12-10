import { z } from "zod";

export const searchQuerySchema = z.string().nullable().transform((query) =>
  query?.trim().slice(0, 100).toLowerCase() ?? "",
);
