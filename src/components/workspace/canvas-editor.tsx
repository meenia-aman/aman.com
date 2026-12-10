"use client";

import { Check, CloudOff, LoaderCircle, Save } from "lucide-react";
import { useCanvasEditor, type SaveStatus } from "@/hooks/use-canvas-editor";
import { Button } from "../ui/button";
import { loadDrawingCanvas } from "../drawing-canvas-loader";
import dynamic from "next/dynamic";

const DrawingCanvas = dynamic(() => loadDrawingCanvas(), {
  ssr: false, loading: () => <p className="drawing-loading workspace-canvas-loading" role="status">Loading Excalidraw…</p>,
});

const labels: Record<SaveStatus, string> = {
  loading: "Loading…", saved: "Saved to R2", unsaved: "Unsaved changes", saving: "Saving…",
  error: "Not saved", conflict: "Changed in another tab",
};

export function CanvasEditor({ itemId, hasContent }: { itemId: string; hasContent: boolean }) {
  const { canvas, loadScene, onChange, saveNow, status, message } = useCanvasEditor(itemId, hasContent);
  const Icon = status === "saving" || status === "loading" ? LoaderCircle : status === "saved" ? Check : CloudOff;

  return (
    <section className="workspace-canvas" aria-label="Canvas">
      <div className="workspace-canvas-status">
        <p role="status" data-status={status}>
          <Icon size={14} aria-hidden className={status === "saving" || status === "loading" ? "command-spinner" : undefined} />
          {labels[status]}
        </p>
        {message && <p className="field-error" role="alert">{message}{status === "conflict" && " Reload the page to get the latest version."}</p>}
        <Button type="button" variant="outline" size="sm" disabled={status === "saving" || status === "conflict" || status === "loading"}
          aria-keyshortcuts="Meta+S Control+S" onClick={() => void saveNow()}>
          <Save aria-hidden />Save
        </Button>
      </div>
      <DrawingCanvas ref={canvas} loadScene={hasContent ? loadScene : undefined} onChange={onChange} />
    </section>
  );
}
