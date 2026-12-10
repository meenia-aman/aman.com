import "server-only";
import { mediaRepository } from "@/repositories/media";

export function mediaSizes(entryId: string, references: string[]) {
  if (!references.length || !process.env.DATABASE_URL) return;
  return mediaRepository.sizes(entryId, references);
}

export function getCover(entryId: string, coverId: string | null) {
  if (!coverId || !process.env.DATABASE_URL) return;
  return mediaRepository.findCover(entryId, coverId);
}
