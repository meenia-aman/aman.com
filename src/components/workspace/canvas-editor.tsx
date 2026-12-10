"use client";

import dynamic from "next/dynamic";
import { useImperativeHandle, type Ref } from "react";
import { useCanvasEditor } from "@/hooks/use-canvas-editor";
import { loadDrawingCanvas } from "../drawing-canvas-loader";
import { SaveIndicator } from "./save-indicator";

const DrawingCanvas = dynamic(() => loadDrawingCanvas(), {
  ssr: false, loading: () => <p className="drawing-loading workspace-canvas-loading" role="status">Loading Excalidraw…</p>,
});

export type CanvasEditorHandle = { flush: () => Promise<boolean> };

export function CanvasEditor({ itemId, hasContent, ref }: { itemId: string; hasContent: boolean; ref?: Ref<CanvasEditorHandle> }) {
  const { canvas, loadScene, onChange, saveNow, status, message, isSaved } = useCanvasEditor(itemId, hasContent);
  // Lets a dialog save pending changes before it closes. Resolves false if they could not be saved.
  useImperativeHandle(ref, () => ({
    flush: async () => {
      await saveNow();
      return isSaved();
    },
  }), [saveNow, isSaved]);

  return (
    <section className="workspace-canvas" aria-label="Canvas">
      <SaveIndicator status={status} message={message} onSave={() => void saveNow()} />
      <DrawingCanvas ref={canvas} loadScene={hasContent ? loadScene : undefined} onChange={onChange} />
    </section>
  );
}
