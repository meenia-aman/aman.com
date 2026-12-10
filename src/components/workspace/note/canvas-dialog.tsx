"use client";

import dynamic from "next/dynamic";
import { X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { workspaceApi } from "@/lib/workspace-client";
import type { ItemWithUrlsJson } from "@/lib/workspace";
import type { CanvasEditorHandle } from "../canvas-editor";
import { Button } from "../../ui/button";

const CanvasEditor = dynamic(() => import("../canvas-editor").then((module) => module.CanvasEditor), {
  ssr: false, loading: () => <p className="drawing-loading" role="status">Loading Excalidraw…</p>,
});

/** Edits a canvas from inside a note. Saves go to the canvas item, so every note embedding it updates. */
export function CanvasDialog({ itemId, title, onClose }: { itemId: string; title: string; onClose: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [hasContent, setHasContent] = useState<boolean | null>(null);
  const [closing, setClosing] = useState(false);
  const editor = useRef<CanvasEditorHandle>(null);

  async function close() {
    if (closing) return;
    setClosing(true);
    const saved = await editor.current?.flush() ?? true;
    setClosing(false);
    // A failed save keeps the dialog open; the editor shows why.
    if (saved) modal.current?.close();
  }

  useEffect(() => {
    if (!modal.current?.open) modal.current?.showModal();
    workspaceApi<ItemWithUrlsJson>(`/api/admin/workspace/items/${itemId}`)
      .then((item) => setHasContent(Boolean(item.contentUrl)), () => setHasContent(false));
  }, [itemId]);

  return createPortal(
    <dialog ref={modal} className="media-dialog media-dialog-drawing note-canvas-dialog" aria-labelledby={heading} onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        void close();
      }}>
      <header className="media-dialog-header">
        <h2 id={heading}>{title}</h2>
        <Button type="button" variant="ghost" size="icon" aria-label="Save and close canvas" disabled={closing} onClick={() => void close()}><X aria-hidden /></Button>
      </header>
      <div className="media-dialog-form">
        {hasContent === null ? <p className="drawing-loading" role="status">Loading…</p> : <CanvasEditor ref={editor} itemId={itemId} hasContent={hasContent} />}
      </div>
    </dialog>,
    document.body,
  );
}
