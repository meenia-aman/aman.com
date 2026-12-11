"use client";

import { CaptureUpdateAction, exportToBlob, loadFromBlob, serializeAsJSON } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI, ExcalidrawInitialDataState } from "@excalidraw/excalidraw/types";
import { useTheme } from "next-themes";
import { useCallback, useImperativeHandle, useRef, useState, type Ref } from "react";
import { drawingJson } from "@/lib/obsidian";
import { maxSceneBytes } from "@/lib/article-media";

export type DrawingHandle = {
  snapshot: () => Promise<{ image: Blob; scene: string }>;
  /** The live editor once the scene has loaded, for callers that save scenes their own way. */
  editor: () => ExcalidrawImperativeAPI | null;
};
/** Loads the scene to edit. Resolve `null` to start empty. */
export type SceneLoader = () => Promise<Blob | null>;

export function useDrawingCanvas({ loadScene, pastedDrawing, ref }: { loadScene?: SceneLoader; pastedDrawing?: string; ref?: Ref<DrawingHandle> }) {
  const { resolvedTheme } = useTheme();
  const api = useRef<ExcalidrawImperativeAPI>(null);
  const input = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(Boolean(loadScene || pastedDrawing));
  const [importing, setImporting] = useState(false);
  const importInProgress = useRef(false);
  const [paste, setPaste] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [error, setError] = useState("");

  const connectEditor = useCallback((editor: ExcalidrawImperativeAPI) => {
    api.current = editor;
  }, []);

  async function readSource(): Promise<ExcalidrawInitialDataState | null> {
    if (!loadScene && !pastedDrawing) return null;
    try {
      if (pastedDrawing) {
        const blob = new Blob([drawingJson(pastedDrawing)], { type: "application/vnd.excalidraw+json" });
        return { ...await loadFromBlob(blob, null, null), scrollToContent: true };
      }
      const blob = await loadScene!();
      return blob ? { ...await loadFromBlob(blob, null, null), scrollToContent: true } : null;
    } catch {
      setError("The editable drawing could not be loaded.");
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function importSource(file: File | string) {
    if (!api.current || importInProgress.current) return;
    setError("");
    if ((typeof file === "string" ? new Blob([file]).size : file.size) > maxSceneBytes) {
      setError("Use a drawing file under 2 MB.");
      return;
    }
    importInProgress.current = true;
    setImporting(true);
    try {
      const source = typeof file === "string" || /\.(?:md|json|excalidraw)$/i.test(file.name)
        ? new Blob([drawingJson(typeof file === "string" ? file : await file.text())], { type: "application/vnd.excalidraw+json" })
        : file;
      const { elements, appState, files } = await loadFromBlob(source, null, null);
      const editor = api.current;
      if (!editor) return;
      editor.addFiles(Object.values(files));
      editor.updateScene({ elements, appState, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
      editor.scrollToContent(elements, { fitToContent: true });
      setShowPaste(false);
      setPaste("");
    } catch {
      setError("Use an Excalidraw drawing, an Obsidian drawing note, or a PNG or SVG with scene data.");
    } finally {
      importInProgress.current = false;
      setImporting(false);
    }
  }

  useImperativeHandle(ref, () => ({
    editor: () => (loading || importInProgress.current ? null : api.current),
    async snapshot() {
      const editor = api.current;
      const elements = editor?.getSceneElements();
      if (!editor || !elements?.length || loading || importInProgress.current) throw new Error("Draw or import a diagram first.");
      const appState = editor.getAppState();
      const files = editor.getFiles();
      const scene = serializeAsJSON(elements, appState, files, "local");
      if (new Blob([scene]).size > maxSceneBytes) throw new Error("Keep the editable drawing under 2 MB.");
      const image = await exportToBlob({
        elements, files, appState: { ...appState, exportWithDarkMode: false, exportBackground: true },
        mimeType: "image/png", exportPadding: 28,
        getDimensions(width: number, height: number) {
          const scale = Math.min(2, 2400 / Math.max(width, height, 1));
          return { width: Math.ceil(width * scale), height: Math.ceil(height * scale), scale };
        },
      });
      return { image, scene };
    },
  }), [loading]);

  return { resolvedTheme, connectEditor, input, loading, importing, paste, setPaste, showPaste, setShowPaste, error, readSource, importSource };
}
