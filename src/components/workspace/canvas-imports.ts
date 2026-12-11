"use client";

import { drawingJson } from "@/lib/obsidian";
import { assetRule } from "@/lib/workspace";

/**
 * Drawings imported into new canvases, waiting for the canvas editor to open them. The editor
 * loads the scene from here instead of R2 and saves it right away; the entry is removed once it's saved.
 */
export const canvasImports = new Map<string, Blob>();

export const excalidrawFileTypes = ".excalidraw,.excalidraw.md,.md,.json,.png,.svg,application/json,image/png,image/svg+xml";

/** A scene Excalidraw can load from an `.excalidraw` file, an Obsidian drawing note, or a PNG or SVG with embedded scene data. */
export async function readDrawingFile(file: File): Promise<Blob> {
  if (/\.(?:png|svg)$/i.test(file.name) || /^image\/(?:png|svg\+xml)$/.test(file.type)) {
    if (file.size > assetRule.maxBytes) throw new Error("Choose a PNG or SVG under 10 MB.");
    return file;
  }
  return new Blob([drawingJson(await file.text())], { type: "application/vnd.excalidraw+json" });
}

/** A canvas title from a file name such as `Delivery flow.excalidraw.md`. */
export function drawingTitle(file: File) {
  return file.name.replace(/(?:\.excalidraw)?(?:\.(?:md|json|png|svg|excalidraw))?$/i, "").replace(/[-_]+/g, " ").trim().slice(0, 160) || "Imported drawing";
}
