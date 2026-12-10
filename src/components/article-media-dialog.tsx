"use client";

import dynamic from "next/dynamic";
import { FileImage, X } from "lucide-react";
import { createPortal } from "react-dom";
import type { ArticleMedia } from "@/lib/article-media";
import { useArticleMediaDialog } from "@/hooks/use-article-media-dialog";
import { Button } from "./ui/button";

const DrawingCanvas = dynamic(() => import("./drawing-canvas-loader").then((module) => module.loadDrawingCanvas()), {
  ssr: false, loading: () => <p className="drawing-loading" role="status">Loading Excalidraw…</p>,
});

async function loadMediaScene(id: string) {
  const response = await fetch(`/api/admin/media/${id}`);
  if (!response.ok) throw new Error("source unavailable");
  return response.blob();
}

export function ArticleMediaDialog({ entryId, drawing, original, pastedDrawing, onSaved, onClose }: {
  entryId: string; drawing: boolean; original?: ArticleMedia; pastedDrawing?: string;
  onSaved: (asset: ArticleMedia, original?: ArticleMedia) => void; onClose: () => void;
}) {
  const { modal, canvas, heading, error, saving, save } = useArticleMediaDialog({ entryId, drawing, original, onSaved });

  return createPortal(
    <dialog ref={modal} className={drawing ? "media-dialog media-dialog-drawing" : "media-dialog"}
      aria-labelledby={heading} onClose={onClose} onCancel={(event) => { if (saving) event.preventDefault(); }}>
      <header className="media-dialog-header">
        <h2 id={heading}>{drawing ? original ? "Edit drawing" : "Draw with Excalidraw" : original ? "Edit image" : "Add an image"}</h2>
        <Button type="button" variant="ghost" size="icon" disabled={saving} aria-label="Close media editor" onClick={() => modal.current?.close()}><X aria-hidden /></Button>
      </header>
      <form onSubmit={save} className="media-dialog-form">
        {drawing ? <DrawingCanvas ref={canvas} loadScene={original ? () => loadMediaScene(original.id) : undefined} pastedDrawing={pastedDrawing} /> : (
          <label className="media-file">
            <FileImage size={20} aria-hidden />
            <span>{original ? "Replace image (optional)" : "Choose an image"} <small>PNG, JPEG, WebP, or SVG · Up to 4 MB</small></span>
            <input type="file" name="image" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" required={!original} />
          </label>
        )}
        <div className="media-fields">
          <label className="field"><span>Alt text</span><input name="alt" defaultValue={original?.alt} placeholder="What does the image show?" maxLength={240} required /></label>
          <label className="field"><span>Caption <small>(optional)</small></span><input name="caption" defaultValue={original?.caption} placeholder="What should the reader notice?" maxLength={320} /></label>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="media-dialog-actions">
          <Button type="button" variant="outline" disabled={saving} onClick={() => modal.current?.close()}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Saving…" : original ? "Save updated figure" : "Save and insert figure"}</Button>
        </div>
      </form>
    </dialog>,
    document.body,
  );
}
