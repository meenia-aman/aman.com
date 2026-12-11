import "server-only";
import { parseMediaFields, sceneSchema } from "@/validation/media";
import { maxMediaUpload, maxSceneBytes } from "./article-media";
import { HttpError } from "./http/route";

async function mediaForm(request: Request) {
  const type = request.headers.get("content-type");
  if (!type?.startsWith("multipart/form-data;") || !request.body) {
    throw new HttpError("Choose a media file to upload.", 400);
  }
  if (Number(request.headers.get("content-length")) > maxMediaUpload) {
    throw new HttpError("Keep the image and drawing under 4 MB combined.", 413);
  }
  let size = 0;
  const bounded = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, stream) {
      size += chunk.byteLength;
      if (size > maxMediaUpload) throw new HttpError("Keep the image and drawing under 4 MB combined.", 413);
      stream.enqueue(chunk);
    },
  }));
  try {
    return await new Response(bounded, { headers: { "content-type": type } }).formData();
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError("The upload could not be read.", 400);
  }
}

/** Text labels and arrow connections from an Excalidraw scene, for AI briefs and alt text. */
export function drawingContext(source: string | null) {
  if (!source) return [];
  if (Buffer.byteLength(source) > maxSceneBytes) throw new HttpError("Keep the editable drawing under 2 MB.", 413);
  try {
    const { elements } = sceneSchema.parse(JSON.parse(source));
    const live = elements.filter((element) => !element.isDeleted);
    if (!live.length) throw new Error("empty drawing");
    const labels = new Set<string>();
    const bindings = new Map<string, string>();
    for (const element of live) {
      const text = element.type === "text" && element.text?.replace(/\s+/g, " ").trim().slice(0, 160);
      if (!text) continue;
      labels.add(text);
      bindings.set(element.containerId ?? element.id, text);
    }
    const connections = live.flatMap((element) => {
      if (element.type !== "arrow") return [];
      const start = bindings.get(element.startBinding?.elementId ?? "");
      const end = bindings.get(element.endBinding?.elementId ?? "");
      return start && end ? [`${start} → ${end}`] : [];
    });
    return [...new Set([...connections, ...labels])].slice(0, 40);
  } catch {
    throw new HttpError("Use an Excalidraw drawing with between 1 and 1,500 elements.", 400);
  }
}

export async function readMediaUpload(request: Request) {
  const form = await mediaForm(request);
  const parsed = parseMediaFields(form);
  if (!parsed.success) {
    if (parsed.error.issues.some(({ path }) => path[0] === "alt" || path[0] === "caption")) {
      throw new HttpError("Add alt text (up to 240 characters) and keep captions under 320 characters.", 400);
    }
    throw new HttpError("Choose a valid image or drawing.", 400);
  }

  const { alt, caption, imageSource, scene: rawScene } = parsed.data;
  const scene = rawScene || null;
  const sceneContext = drawingContext(scene);
  const file = form.get("image");
  const imageFile = file instanceof File && file.size ? file : undefined;
  if (!imageFile && (!imageSource || scene)) {
    throw new HttpError("Choose an image or draw a diagram first.", 400);
  }
  return { imageFile, attachment: { alt, caption, imageSource, scene, sceneContext } };
}
