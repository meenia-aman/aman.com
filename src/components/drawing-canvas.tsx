"use client";

import "@excalidraw/excalidraw/index.css";
import { Excalidraw } from "@excalidraw/excalidraw";
import { FolderOpen } from "lucide-react";
import type { ExcalidrawProps } from "@excalidraw/excalidraw/types";
import type { Ref } from "react";
import { maxSceneBytes } from "@/lib/article-media";
import { useDrawingCanvas, type DrawingHandle, type SceneLoader } from "@/hooks/use-drawing-canvas";
import { Button } from "./ui/button";

export function DrawingCanvas({ loadScene, pastedDrawing, onChange, viewMode = false, ref }: {
  loadScene?: SceneLoader; pastedDrawing?: string; onChange?: ExcalidrawProps["onChange"]; viewMode?: boolean; ref?: Ref<DrawingHandle>;
}) {
  const { resolvedTheme, connectEditor, input, loading, importing, paste, setPaste, showPaste, setShowPaste, error, readSource, importSource } = useDrawingCanvas({ loadScene, pastedDrawing, ref });
  const busy = loading || importing;

  return (
    <>
      {!viewMode ? (
        <>
          <div className="drawing-toolbar">
            <Button variant="outline" size="sm" type="button" disabled={busy} onClick={() => input.current?.click()}><FolderOpen aria-hidden />Import drawing</Button>
            <input ref={input} aria-label="Import Excalidraw drawing" className="sr-only" tabIndex={-1} type="file" accept=".excalidraw,.md,.json,.png,.svg"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importSource(file);
                event.target.value = "";
              }} />
            <Button variant="outline" size="sm" type="button" disabled={busy} aria-expanded={showPaste} onClick={() => setShowPaste(!showPaste)}>Paste drawing</Button>
            {busy && <p role="status">{importing ? "Importing drawing…" : "Loading drawing…"}</p>}
            {error && <p role="alert" className="field-error">{error}</p>}
          </div>
          {showPaste && <div className="field drawing-paste">
            <label htmlFor="drawing-source">Obsidian or Excalidraw source</label>
            <textarea id="drawing-source" rows={4} maxLength={maxSceneBytes} value={paste} onChange={(event) => setPaste(event.target.value)}
              placeholder="Paste the drawing note or Excalidraw scene JSON." />
            <Button type="button" variant="outline" size="sm" disabled={busy || !paste.trim()} onClick={() => void importSource(paste)}>Load drawing</Button>
          </div>}
        </>
      ) : (busy || error) && (
        <div className="drawing-toolbar">
          {busy && <p role="status">{importing ? "Importing drawing…" : "Loading drawing…"}</p>}
          {error && <p role="alert" className="field-error">{error}</p>}
        </div>
      )}
      <div className="drawing-canvas" role="region" aria-label="Drawing canvas">
        <Excalidraw
          theme={resolvedTheme === "dark" ? "dark" : "light"}
          excalidrawAPI={connectEditor}
          initialData={loadScene || pastedDrawing ? readSource : undefined}
          onChange={onChange}
          viewModeEnabled={viewMode}
          validateEmbeddable={() => false}
          UIOptions={{ canvasActions: { toggleTheme: false, saveToActiveFile: false } }}
        />
      </div>
    </>
  );
}
