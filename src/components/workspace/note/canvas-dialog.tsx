"use client";

import dynamic from "next/dynamic";
import { LoaderCircle, RotateCcw, Undo2, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { workspaceApi } from "@/lib/workspace-client";
import type { ItemWithUrlsJson } from "@/lib/workspace";
import type { CanvasEditorHandle } from "../canvas-editor";
import { Button } from "../../ui/button";
import { CanvasSkeleton } from "../skeleton";

const CanvasEditor = dynamic(() => import("../canvas-editor").then((module) => module.CanvasEditor), {
  ssr: false, loading: () => <CanvasSkeleton />,
});

/** Edits a canvas from inside a note. Saves go to the canvas item, so every note embedding it updates. */
export function CanvasDialog({ itemId, title, onClose }: { itemId: string; title: string; onClose: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [stored, setStored] = useState<{ content: boolean; preview: boolean } | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [closing, setClosing] = useState(false);
  // Set when closing couldn't save, so the dialog can offer to discard instead.
  const [saveFailed, setSaveFailed] = useState(false);
  const editor = useRef<CanvasEditorHandle>(null);

  async function close() {
    if (closing) return;
    setClosing(true);
    const saved = await editor.current?.flush() ?? true;
    setClosing(false);
    // A failed save keeps the dialog open with Retry and Discard; the editor shows why it failed.
    if (saved) modal.current?.close();
    else setSaveFailed(true);
  }

  function discardAndClose() {
    editor.current?.discard();
    modal.current?.close();
  }

  useEffect(() => {
    if (!modal.current?.open) modal.current?.showModal();
  }, []);

  useEffect(() => {
    let cancelled = false;
    // A newer load or unmount cancels this request instead of just ignoring its answer.
    const controller = new AbortController();
    // Never open an empty editor when the lookup fails: saving it would replace the stored canvas.
    workspaceApi<ItemWithUrlsJson>(`/api/admin/workspace/items/${itemId}`, "GET", undefined, { signal: controller.signal }).then((item) => {
      if (!cancelled) setStored({ content: Boolean(item.contentUrl), preview: Boolean(item.previewUrl) });
    }, (failure: unknown) => {
      if (!cancelled) setLoadError(failure instanceof Error ? failure.message : "The canvas could not be loaded.");
    });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [itemId, attempt]);

  return createPortal(
    <dialog ref={modal} className="media-dialog media-dialog-drawing note-canvas-dialog" aria-labelledby={heading} onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        void close();
      }}>
      <header className="media-dialog-header">
        <h2 id={heading}>{title}</h2>
        <Button type="button" variant="ghost" size="icon" aria-label={closing ? "Saving canvas" : "Save and close canvas"} disabled={closing} onClick={() => void close()}>
          {closing ? <LoaderCircle className="command-spinner" aria-hidden /> : <X aria-hidden />}
        </Button>
      </header>
      {saveFailed && (
        <div className="canvas-dialog-failed" role="alert">
          <p>The latest changes couldn&apos;t be saved. Retry, or discard them and close. The canvas keeps its last saved version.</p>
          <Button type="button" variant="outline" size="sm" disabled={closing} onClick={() => void close()}><RotateCcw aria-hidden />Retry and close</Button>
          <Button type="button" variant="destructive" size="sm" disabled={closing} onClick={discardAndClose}><Undo2 aria-hidden />Discard changes and close</Button>
        </div>
      )}
      <div className="media-dialog-form">
        {loadError ? (
          <div className="canvas-dialog-failed" role="alert">
            <p>{loadError}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => {
              setLoadError("");
              setAttempt((value) => value + 1);
            }}><RotateCcw aria-hidden />Retry</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => modal.current?.close()}>Close</Button>
          </div>
        ) : stored === null ? <CanvasSkeleton label="Loading canvas…" /> : <CanvasEditor ref={editor} itemId={itemId} hasContent={stored.content} hasPreview={stored.preview} />}
      </div>
    </dialog>,
    document.body,
  );
}
