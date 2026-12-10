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
