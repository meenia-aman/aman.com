import "server-only";
import sharp from "sharp";
import type { MediaImage } from "@/repositories/media";
import { HttpError } from "./http/route";

export async function processMediaImage(file: File, drawing: boolean): Promise<MediaImage> {
  try {
    const input = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 16_000_000 });
    const { format, pages } = await input.metadata();
    if (!format || !["jpeg", "png", "webp"].includes(format) || (pages ?? 1) > 1) throw new Error("unsupported format");

    const { data, info } = await input.rotate()
      .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
      .webp(drawing ? { lossless: true } : { quality: 90 }).toBuffer({ resolveWithObject: true });
    return { image: data, width: info.width, height: info.height };
  } catch {
    throw new HttpError("Use a valid still image up to 16 megapixels.", 400);
  }
}

/**
 * Converts a workspace image (PNG, JPEG, WebP, GIF, or SVG) into an entry figure. GIFs keep their
 * first frame and SVGs are rendered to a static image, as with SVGs uploaded in the dashboard.
 */
export async function processWorkspaceImage(bytes: Uint8Array, mimeType: string, drawing: boolean): Promise<MediaImage> {
  try {
    const input = sharp(Buffer.from(bytes), { limitInputPixels: 16_000_000, pages: 1, density: mimeType === "image/svg+xml" ? 144 : undefined });
    const { format } = await input.metadata();
    if (!format || !["jpeg", "png", "webp", "gif", "svg"].includes(format)) throw new Error("unsupported format");
    const { data, info } = await input.rotate()
      .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
      .webp(drawing ? { lossless: true } : { quality: 90 }).toBuffer({ resolveWithObject: true });
    return { image: data, width: info.width, height: info.height };
  } catch {
    throw new HttpError("A note image could not be converted. Replace it with a PNG, JPEG, or WebP image.", 400);
  }
}
