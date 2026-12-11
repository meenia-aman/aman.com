"use client";

import dynamic from "next/dynamic";
import { useImperativeHandle, useState, type Ref } from "react";
import { useCanvasEditor } from "@/hooks/use-canvas-editor";
import { loadDrawingCanvas } from "../drawing-canvas-loader";
import { SaveIndicator } from "./save-indicator";
import { CanvasSkeleton } from "./skeleton";

const DrawingCanvas = dynamic(() => loadDrawingCanvas(), {
  ssr: false, loading: () => <CanvasSkeleton />,
});

export type CanvasEditorHandle = {
  /** Saves pending changes. Resolves false if they could not be saved. */
  flush: () => Promise<boolean>;
  /** Drops unsaved changes so the canvas can close without saving. */
  discard: () => void;
};

type Props = { itemId: string; hasContent: boolean; hasPreview?: boolean; preview?: boolean; ref?: Ref<CanvasEditorHandle> };

/** A canvas editor. If the canvas fails to load, Retry mounts a fresh editor and loads it again. */
export function CanvasEditor(props: Props) {
  const [attempt, setAttempt] = useState(0);
  return <LoadedCanvasEditor key={attempt} {...props} onReload={() => setAttempt((value) => value + 1)} />;
}

function LoadedCanvasEditor({ itemId, hasContent, hasPreview, preview = false, ref, onReload }: Props & { onReload: () => void }) {
  const { canvas, loadScene, hasScene, onChange, saveNow, status, message, isSaved, discard } = useCanvasEditor(itemId, hasContent, hasPreview, { paused: preview });
  useImperativeHandle(ref, () => ({
    flush: async () => {
      await saveNow();
      return isSaved();
    },
    discard,
  }), [saveNow, isSaved, discard]);

  return (
    <section className="workspace-canvas" aria-label="Canvas" data-view={preview ? "preview" : "edit"}>
      <SaveIndicator status={status} message={message} readOnly={preview} onSave={() => void saveNow()}
        onRetryLoad={status === "blocked" ? onReload : undefined}
        onDiscard={status === "error" ? () => {
          if (window.confirm("Discard the changes that couldn't be saved? The canvas goes back to its last saved version.")) {
            discard();
            onReload();
          }
        } : undefined} />
      <DrawingCanvas ref={canvas} loadScene={hasScene ? loadScene : undefined} onChange={onChange} viewMode={preview} />
    </section>
  );
}
