import { z } from "zod";
import { uuidSchema } from "./common";

export const mediaIdParams = z.object({ id: uuidSchema });
export const entryMediaParams = z.object({ entryId: uuidSchema });

const mediaFormSchema = z.object({
  alt: z.string().trim().min(1).max(240).regex(/^[^\r\n]+$/, "Use one line for alt text."),
  caption: z.string().trim().max(320).regex(/^[^\r\n]*$/, "Use one line for the caption."),
  imageSource: uuidSchema.nullable(),
  scene: z.string().nullable(),
});

export function parseMediaFields(form: FormData) {
  return mediaFormSchema.safeParse({
    alt: form.get("alt"),
    caption: form.get("caption") ?? "",
    imageSource: form.get("imageSource"),
    scene: form.get("scene"),
  });
}

const elementSchema = z.object({
  id: z.string(),
  type: z.string(),
  isDeleted: z.boolean().optional(),
  text: z.string().optional(),
  containerId: z.string().nullable().optional(),
  startBinding: z.object({ elementId: z.string() }).nullable().optional(),
  endBinding: z.object({ elementId: z.string() }).nullable().optional(),
});
export const sceneSchema = z.object({
  type: z.literal("excalidraw"),
  elements: z.array(elementSchema).min(1).max(1500),
});

