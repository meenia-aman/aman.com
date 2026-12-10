"use client";

import { exportToBlob, hashElementsVersion, serializeAsJSON } from "@excalidraw/excalidraw";
import type { BinaryFileData, BinaryFiles } from "@excalidraw/excalidraw/types";
import { useCallback, useEffect, useRef, useState } from "react";
import { useWorkspace } from "@/hooks/use-workspace";
import { assetRule, uploadPurposes, type ItemWithUrlsJson } from "@/lib/workspace";
import { formatBytes, sha256Hex, uploadAsset, uploadObject, workspaceApi, WorkspaceApiError } from "@/lib/workspace-client";
import type { DrawingHandle } from "./use-drawing-canvas";

const autosaveDelayMs = 3000;
const sceneType = "application/vnd.excalidraw+json";

export type SaveStatus = "loading" | "saved" | "unsaved" | "saving" | "error" | "conflict";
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

export function useCanvasEditor(itemId: string, hasContent: boolean) {
  const { saveItem, refresh } = useWorkspace();
  const canvas = useRef<DrawingHandle>(null);
  const [status, setStatusState] = useState<SaveStatus>(hasContent ? "loading" : "saved");
  const statusRef = useRef(status);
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

  const loadScene = useCallback(async () => {
    if (!hasContent) return null;
    const { contentUrl } = await workspaceApi<ItemWithUrlsJson>(`/api/admin/workspace/items/${itemId}`);
    if (!contentUrl) return null;
    const response = await fetch(contentUrl);
    if (!response.ok) throw new Error("The canvas could not be loaded.");
    const scene = await response.json() as { files?: Record<string, StoredFile> };
    const stored = Object.values(scene.files ?? {}).filter((file) => file.r2Sha256);
    if (stored.length) {
      const urls = await workspaceApi<Record<string, string>>("/api/admin/workspace/assets", "POST", {
        hashes: [...new Set(stored.map((file) => file.r2Sha256!))],
      });
      await Promise.all(stored.map(async (file) => {
        const hash = file.r2Sha256!;
        const image = await fetch(urls[hash]);
        if (!image.ok) return;
        (file as unknown as BinaryFileData).dataURL = await blobToDataUrl(await image.blob()) as BinaryFileData["dataURL"];
        delete file.r2Sha256;
        storedHashes.current.add(hash);
        fileHashes.current.set(file.id, hash);
      }));
    }
    return new Blob([JSON.stringify(scene)], { type: sceneType });
  }, [itemId, hasContent]);

  const signature = useCallback(() => {
    const editor = canvas.current?.editor();
    if (!editor) return null;
    return `${hashElementsVersion(editor.getSceneElementsIncludingDeleted())}:${editor.getAppState().viewBackgroundColor}:${Object.keys(editor.getFiles()).length}`;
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
    const editor = canvas.current?.editor();
    if (!editor || statusRef.current === "conflict" || statusRef.current === "loading") return;
    const startSignature = signature();
    if (startSignature === savedSignature.current) return;

    window.clearTimeout(timer.current);
    setStatus("saving");
    setMessage("");
    try {
      const elements = editor.getSceneElements();
      const appState = editor.getAppState();
      const files = editor.getFiles();
      const used = new Set(elements.flatMap((element) => element.type === "image" && element.fileId ? [element.fileId] : []));
      const storedFiles = await storeFiles(files, used);
      const scene = JSON.parse(serializeAsJSON(elements, appState, {}, "local"));
      scene.files = storedFiles;
      const sceneBlob = new Blob([JSON.stringify(scene)], { type: sceneType });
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
      savedSignature.current = startSignature;
      setStatus(signature() === startSignature ? "saved" : "unsaved");
      void refresh();
    } catch (failure) {
      const conflict = failure instanceof WorkspaceApiError && failure.status === 409 && /another tab/.test(failure.message);
      setStatus(conflict ? "conflict" : "error");
      setMessage(failure instanceof Error ? failure.message : "The canvas could not be saved.");
    }
  }, [itemId, saveItem, refresh, signature, storeFiles, setStatus]);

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

  const onChange = useCallback(() => {
    const current = signature();
    if (current === null || statusRef.current === "conflict") return;
    // The first change after loading is the loaded scene itself.
    if (savedSignature.current === null) {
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
        void saveNow();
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
      window.clearTimeout(timer.current);
    };
  }, [saveNow]);

  const isSaved = useCallback(() => statusRef.current === "saved" || statusRef.current === "loading", []);
  return { canvas, loadScene, onChange, saveNow, status, message, isSaved };
}
