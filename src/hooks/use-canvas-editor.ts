"use client";

import { exportToBlob, hashElementsVersion, serializeAsJSON } from "@excalidraw/excalidraw";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { AppState, BinaryFileData, BinaryFiles } from "@excalidraw/excalidraw/types";
import { useCallback, useEffect, useRef, useState } from "react";
import { canvasImports } from "@/components/workspace/canvas-imports";
import { useWorkspace } from "@/hooks/use-workspace";
import { assetRule, uploadPurposes, type ItemWithUrlsJson } from "@/lib/workspace";
import { fetchSigned, formatBytes, itemObjectPath, sha256Hex, uploadAsset, uploadObject, workspaceApi, WorkspaceApiError } from "@/lib/workspace-client";
import type { DrawingHandle } from "./use-drawing-canvas";

const autosaveDelayMs = 3000;
const sceneType = "application/vnd.excalidraw+json";

export type SaveStatus = "loading" | "saved" | "unsaved" | "saving" | "error" | "conflict" | "blocked";
/** The scene as Excalidraw last reported it, so saves work after the editor unmounts. */
type Scene = { elements: readonly OrderedExcalidrawElement[]; appState: AppState; files: BinaryFiles };
// The assets endpoint signs up to 200 hashes per request.
const assetBatchSize = 200;
/** A scene file entry as stored in R2: the image bytes live at workspace/assets/<r2Sha256>. */
type StoredFile = Omit<BinaryFileData, "dataURL"> & { dataURL: ""; r2Sha256?: string };

// Decoded by hand: the admin CSP blocks fetch() on data: URLs.
function dataUrlToBlob(dataURL: string) {
  const match = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(dataURL);
  if (!match) throw new Error("A canvas image could not be read.");
  const [, type, base64, data] = match;
  const bytes = base64 ? Uint8Array.from(atob(data), (char) => char.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(data));
  return new Blob([bytes], { type });
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Text from labels and arrows' bound text, so canvases show up in workspace search. */
function sceneText(elements: readonly { type: string; text?: string; isDeleted?: boolean }[]) {
  return [...new Set(elements.flatMap((element) => element.type === "text" && !element.isDeleted && element.text
    ? [element.text.replace(/\s+/g, " ").trim()] : []))].join("\n").slice(0, 50_000);
}

export function useCanvasEditor(itemId: string, hasContent: boolean, hasPreview = true, { paused = false }: { paused?: boolean } = {}) {
  const { saveItem, setVersion } = useWorkspace();
  const canvas = useRef<DrawingHandle>(null);
  // An imported drawing, or a saved scene without a preview (such as one an agent created), saves once it loads.
  const [imported] = useState(() => canvasImports.has(itemId));
  const saveOnLoad = useRef(imported || (hasContent && !hasPreview));
  const [status, setStatusState] = useState<SaveStatus>(hasContent || imported ? "loading" : "saved");
  const statusRef = useRef(status);
  const pausedRef = useRef(paused);
  const setStatus = useCallback((next: SaveStatus) => {
    statusRef.current = next;
    setStatusState(next);
  }, []);
  const [message, setMessage] = useState("");
  const savedSignature = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const saving = useRef<Promise<void> | null>(null);
  const resaveAfter = useRef(false);
  // Images R2 already has, and images presigned since the last successful save (the server claims those).
  const storedHashes = useRef(new Set<string>());
  const newHashes = useRef(new Set<string>());
  const fileHashes = useRef(new Map<string, string>());
  const latest = useRef<Scene | null>(null);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) window.clearTimeout(timer.current);
  }, [paused]);

  const loadScene = useCallback(async () => {
    const pending = canvasImports.get(itemId);
    if (pending) return pending;
    if (!hasContent) return null;
    try {
      const item = await workspaceApi<ItemWithUrlsJson>(`/api/admin/workspace/items/${itemId}`);
      if (!item.contentUrl) return null;
      const response = await fetchSigned(item.contentUrl, itemObjectPath(itemId, "content"));
      if (!response.ok) throw new Error("scene unavailable");
      const scene = await response.json() as { files?: Record<string, StoredFile> };
      const stored = Object.values(scene.files ?? {}).filter((file) => file.r2Sha256);
      const hashes = [...new Set(stored.map((file) => file.r2Sha256!))];
      const urls: Record<string, string> = {};
      for (let start = 0; start < hashes.length; start += assetBatchSize) {
        Object.assign(urls, await workspaceApi<Record<string, string>>("/api/admin/workspace/assets", "POST", { hashes: hashes.slice(start, start + assetBatchSize) }));
      }
      await Promise.all(stored.map(async (file) => {
        const hash = file.r2Sha256!;
        const image = await fetchSigned(urls[hash], `/api/admin/workspace/assets/${hash}`);
        // A missing image would be saved as missing, so the whole load fails instead.
        if (!image.ok) throw new Error("image unavailable");
        (file as unknown as BinaryFileData).dataURL = await blobToDataUrl(await image.blob()) as BinaryFileData["dataURL"];
        delete file.r2Sha256;
        storedHashes.current.add(hash);
        fileHashes.current.set(file.id, hash);
      }));
      setVersion(itemId, item.version);
      return new Blob([JSON.stringify(scene)], { type: sceneType });
    } catch (failure) {
      // Never let a blank canvas replace the saved one.
      setStatus("blocked");
      setMessage(failure instanceof WorkspaceApiError && failure.status === 0
        ? `${failure.message} Changes won't be saved until the canvas loads.`
        : "The canvas could not be loaded, so changes won't be saved until it does.");
      throw failure;
    }
  }, [itemId, hasContent, setStatus, setVersion]);

  const signature = useCallback(() => {
    const scene = latest.current;
    if (!scene) return null;
    return `${hashElementsVersion(scene.elements)}:${scene.appState.viewBackgroundColor}:${Object.keys(scene.files).length}`;
  }, []);

  /** Uploads images not yet in R2 and returns scene files that reference them by hash. */
  const storeFiles = useCallback(async (files: BinaryFiles, used: Set<string>) => {
    const stored: Record<string, StoredFile> = {};
    for (const file of Object.values(files)) {
      if (!used.has(file.id)) continue;
      let hash = fileHashes.current.get(file.id);
      const blob = dataUrlToBlob(file.dataURL);
      if (!hash) {
        hash = await sha256Hex(blob);
        fileHashes.current.set(file.id, hash);
      }
      if (!storedHashes.current.has(hash)) {
        const types: readonly string[] = assetRule.types;
        if (!types.includes(blob.type) || blob.size > assetRule.maxBytes) {
          throw new Error(`Canvas images must be PNG, JPEG, WebP, GIF, or SVG under ${formatBytes(assetRule.maxBytes)}.`);
        }
        await uploadAsset(itemId, hash, blob);
        storedHashes.current.add(hash);
        newHashes.current.add(hash);
      }
      stored[file.id] = { id: file.id, mimeType: file.mimeType, created: file.created, dataURL: "", r2Sha256: hash };
    }
    return stored;
  }, [itemId]);

  /** One save of the current scene: images, scene, preview, then the commit. */
  const saveOnce = useCallback(async () => {
    const scene = latest.current;
    if (!scene || ["conflict", "loading", "blocked"].includes(statusRef.current)) return;
    const startSignature = signature();
    if (startSignature === savedSignature.current) return;

    window.clearTimeout(timer.current);
    setStatus("saving");
    setMessage("");
    try {
      const elements = scene.elements.filter((element) => !element.isDeleted);
      const { appState, files } = scene;
      const used = new Set(elements.flatMap((element) => element.type === "image" && element.fileId ? [element.fileId] : []));
      const storedFiles = await storeFiles(files, used);
      const stored = JSON.parse(serializeAsJSON(elements, appState, {}, "local"));
      stored.files = storedFiles;
      const sceneBlob = new Blob([JSON.stringify(stored)], { type: sceneType });
      if (sceneBlob.size > uploadPurposes["canvas-scene"].maxBytes) throw new Error("This canvas is too large to save. Remove some elements.");

      const preview = elements.length ? await exportToBlob({
        elements, files, mimeType: "image/webp", quality: 0.85, maxWidthOrHeight: 1200, exportPadding: 24,
        appState: { ...appState, exportBackground: true, exportWithDarkMode: false },
      }) : null;
      const [contentKey, previewKey] = await Promise.all([
        uploadObject(itemId, "canvas-scene", sceneBlob, sceneType),
        preview ? uploadObject(itemId, "canvas-preview", preview, preview.type === "image/webp" ? "image/webp" : "image/png") : null,
      ]);
      await saveItem(itemId, {
        content: { key: contentKey, searchText: sceneText(elements), assets: [...newHashes.current] },
        previewKey,
      });
      newHashes.current.clear();
      canvasImports.delete(itemId);
      savedSignature.current = startSignature;
      setStatus(signature() === startSignature ? "saved" : "unsaved");
    } catch (failure) {
      const conflict = failure instanceof WorkspaceApiError && failure.status === 409 && /another tab/.test(failure.message);
      setStatus(conflict ? "conflict" : "error");
      setMessage(failure instanceof Error ? failure.message : "The canvas could not be saved.");
    }
  }, [itemId, saveItem, signature, storeFiles, setStatus]);

  /** Saves now. A request during a save runs once more afterwards, so the latest changes are kept. */
  const saveNow = useCallback((): Promise<void> => {
    if (saving.current) {
      resaveAfter.current = true;
      return saving.current;
    }
    saving.current = (async () => {
      do {
        resaveAfter.current = false;
        await saveOnce();
      } while (resaveAfter.current);
    })().finally(() => {
      saving.current = null;
    });
    return saving.current;
  }, [saveOnce]);

  const onChange = useCallback((elements: readonly OrderedExcalidrawElement[], appState: AppState, files: BinaryFiles) => {
    // Ignore changes until the editor has loaded, and after a failed load.
    if (!canvas.current?.editor() || statusRef.current === "blocked") return;
    if (pausedRef.current) {
      // Opening directly in preview still marks the loaded scene as baseline without scheduling a save.
      if (savedSignature.current === null) {
        latest.current = { elements, appState, files };
        const current = signature();
        if (current !== null) {
          savedSignature.current = current;
          if (statusRef.current === "loading") setStatus("saved");
        }
      }
      return;
    }
    latest.current = { elements, appState, files };
    const current = signature();
    if (current === null || statusRef.current === "conflict") return;
    // The first change after loading is the loaded scene itself.
    if (savedSignature.current === null) {
      const saveNowOnLoad = saveOnLoad.current && elements.some((element) => !element.isDeleted);
      saveOnLoad.current = false;
      if (saveNowOnLoad) {
        savedSignature.current = "";
        setStatus("unsaved");
        timer.current = window.setTimeout(() => void saveNow(), 0);
        return;
      }
      savedSignature.current = current;
      if (statusRef.current === "loading") setStatus("saved");
      return;
    }
    if (current === savedSignature.current) return;
    if (statusRef.current === "saved") setStatus("unsaved");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void saveNow(), autosaveDelayMs);
  }, [signature, saveNow, setStatus]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!pausedRef.current) void saveNow();
      }
    }
    function onLeave(event: BeforeUnloadEvent) {
      if (["unsaved", "saving", "error"].includes(statusRef.current)) event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [saveNow]);

  // Leaving the canvas inside the workspace doesn't fire beforeunload, so pending edits save on unmount.
  const saveNowRef = useRef(saveNow);
  useEffect(() => {
    saveNowRef.current = saveNow;
  }, [saveNow]);
  useEffect(() => () => {
    window.clearTimeout(timer.current);
    if (!pausedRef.current && signature() !== savedSignature.current) void saveNowRef.current();
  }, [signature]);

  const isSaved = useCallback(() => ["saved", "loading", "blocked"].includes(statusRef.current), []);

  /**
   * Drops unsaved changes: the stored canvas stays as it was, and nothing saves on unmount or
   * leaving the page. Used when saving keeps failing and the admin chooses to leave anyway.
   */
  const discard = useCallback(() => {
    window.clearTimeout(timer.current);
    resaveAfter.current = false;
    canvasImports.delete(itemId);
    newHashes.current.clear();
    savedSignature.current = signature();
    setMessage("");
    if (statusRef.current !== "blocked") setStatus("saved");
  }, [itemId, signature, setStatus]);

  return { canvas, loadScene, hasScene: hasContent || imported, onChange, saveNow, status, message, isSaved, discard };
}
