"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { maxMediaUpload, type ArticleMedia } from "@/lib/article-media";
import type { DrawingHandle } from "./use-drawing-canvas";

async function imageForUpload(file: File) {
  if (file.size > maxMediaUpload) throw new Error("Choose an image under 4 MB.");
  if (file.type !== "image/svg+xml" && !file.name.toLowerCase().endsWith(".svg")) return file;

  // Rendering in image mode keeps SVG markup out of the document. Only the raster result is uploaded.
  const url = URL.createObjectURL(new Blob([file], { type: "image/svg+xml" }));
  try {
    const image = new window.Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const scale = Math.min(2, 2400 / Math.max(image.naturalWidth, image.naturalHeight, 1));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context || !image.naturalWidth || !image.naturalHeight) throw new Error();
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error()), "image/png"));
  } catch {
    throw new Error("This SVG couldn’t be opened as an image. Export it as PNG and try again.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function useArticleMediaDialog({ entryId, drawing, original, onSaved }: {
  entryId: string; drawing: boolean; original?: ArticleMedia;
  onSaved: (asset: ArticleMedia, original?: ArticleMedia) => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const canvas = useRef<DrawingHandle>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const heading = useId();
  const saveInProgress = useRef(false);

  useEffect(() => {
    if (!modal.current?.open) modal.current?.showModal();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (saveInProgress.current) return;
    saveInProgress.current = true;
    setSaving(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      if (drawing) {
        if (!canvas.current) throw new Error("Wait for the drawing tools to load.");
        const { image, scene } = await canvas.current.snapshot();
        if (image.size + new Blob([scene]).size > maxMediaUpload - 4096) throw new Error("Keep the image and drawing under 4 MB combined.");
        data.set("image", image, "diagram.png");
        data.set("scene", scene);
      } else {
        const file = data.get("image");
        if (file instanceof File && file.size) data.set("image", await imageForUpload(file), file.name);
        else if (original) {
          data.delete("image");
          data.set("imageSource", original.id);
        } else throw new Error("Choose an image first.");
      }
      const response = await fetch(`/api/admin/entry-media/${entryId}`, { method: "POST", body: data });
      if (!response.ok) {
        const message = await response.json().catch(() => ({}));
        throw new Error(message.error || "The attachment could not be saved.");
      }
      onSaved(await response.json(), original);
      modal.current?.close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The attachment could not be saved.");
    } finally {
      saveInProgress.current = false;
      setSaving(false);
    }
  }

  return { modal, canvas, heading, error, saving, save };
}
