"use client";

import type { Editor, JSONContent } from "@tiptap/core";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { useCallback, useEffect, useRef, useState } from "react";
import { useWorkspace } from "@/hooks/use-workspace";
import { emptyNote, noteSchemaVersion, type NoteNode } from "@/lib/blocks/document";
import { assetRule, uploadPurposes, type ItemWithUrlsJson } from "@/lib/workspace";
import { fetchSigned, formatBytes, itemObjectPath, sha256Hex, uploadAsset, uploadObject, workspaceApi, WorkspaceApiError } from "@/lib/workspace-client";
import { workspaceRequestMessage } from "@/lib/workspace-request-error";
import type { SaveStatus } from "./use-canvas-editor";

const autosaveDelayMs = 2500;

/** Loads a note's stored document. An item without content starts as an empty note. */
export function useNoteDocument(itemId: string, hasContent: boolean) {
  const { setVersion } = useWorkspace();
  const [doc, setDoc] = useState<JSONContent | null>(hasContent ? null : emptyNote().doc as JSONContent);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  function retry() {
    setError("");
    setAttempt((current) => current + 1);
  }

  /** Loads the stored note again, replacing what is shown. Used after discarding unsaved edits. */
  function reload() {
    setDoc(hasContent ? null : emptyNote().doc as JSONContent);
    retry();
  }

  useEffect(() => {
    if (!hasContent) return;
    let cancelled = false;
    // A newer load or unmount cancels this request instead of just ignoring its answer.
    const controller = new AbortController();
    (async () => {
      try {
        const item = await workspaceApi<ItemWithUrlsJson>(`/api/admin/workspace/items/${itemId}`, "GET", undefined, { signal: controller.signal });
        if (!item.contentUrl) throw new Error("This note has no saved content.");
        const response = await fetchSigned(item.contentUrl, itemObjectPath(itemId, "content"), controller.signal);
        if (!response.ok) throw new Error("This note could not be read.");
        const stored = await response.json() as { schemaVersion?: number; doc?: NoteNode };
        if (stored.schemaVersion !== noteSchemaVersion || stored.doc?.type !== "doc") throw new Error("This note could not be read.");
        if (cancelled) return;
        // Saves build on the version this content was read at, which may be newer than the sidebar's.
        setVersion(itemId, item.version);
        setDoc(stored.doc as JSONContent);
      } catch (failure) {
        if (!cancelled) setError(workspaceRequestMessage(failure, "This note could not be loaded."));
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [itemId, hasContent, attempt, setVersion]);
  return { doc, error, retry, reload };
}

/** Uploads a pasted or dropped image once by SHA-256 and returns the attributes for an image block. */
export async function uploadNoteImage(itemId: string, file: File) {
  const types: readonly string[] = assetRule.types;
  if (!types.includes(file.type) || file.size > assetRule.maxBytes) {
    throw new Error(`Images must be PNG, JPEG, WebP, GIF, or SVG under ${formatBytes(assetRule.maxBytes)}.`);
  }
  const sha256 = await sha256Hex(file);
  await uploadAsset(itemId, sha256, file);
  const size = await new Promise<{ width: number | null; height: number | null }>((resolve) => {
    const image = new window.Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: null, height: null });
    };
    image.src = url;
  });
  return { sha256, alt: file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").slice(0, 240), ...size };
}

/** Autosaves the editor's document to R2 a few seconds after the last change, and on ⌘S. */
export function useNoteSaver(itemId: string, { paused = false }: { paused?: boolean } = {}) {
  const { saveItem } = useWorkspace();
  const [status, setStatusState] = useState<SaveStatus>("saved");
  const [message, setMessage] = useState("");
  const statusRef = useRef<SaveStatus>("saved");
  const pausedRef = useRef(paused);
  // The latest editor state, kept so the last save still works after the editor is destroyed.
  const latest = useRef<EditorState | null>(null);
  const revision = useRef(0);
  const savedRevision = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const saving = useRef<Promise<void> | null>(null);
  const resaveAfter = useRef(false);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) window.clearTimeout(timer.current);
  }, [paused]);

  const setStatus = useCallback((next: SaveStatus) => {
    statusRef.current = next;
    setStatusState(next);
  }, []);

  const saveOnce = useCallback(async () => {
    const state = latest.current;
    if (!state || statusRef.current === "conflict" || statusRef.current === "blocked") return;
    const start = revision.current;
    if (start === savedRevision.current) return;
    window.clearTimeout(timer.current);
    setStatus("saving");
    setMessage("");
    try {
      const body = new Blob([JSON.stringify({ schemaVersion: noteSchemaVersion, doc: state.doc.toJSON() })], { type: "application/json" });
      if (body.size > uploadPurposes["note-content"].maxBytes) throw new Error(`Notes must stay under ${formatBytes(uploadPurposes["note-content"].maxBytes)}. Split this note.`);
      const key = await uploadObject(itemId, "note-content", body, "application/json");
      await saveItem(itemId, { content: { key } });
      savedRevision.current = start;
      setStatus(revision.current === start ? "saved" : "unsaved");
    } catch (failure) {
      const conflict = failure instanceof WorkspaceApiError && failure.status === 409 && /another tab/.test(failure.message);
      setStatus(conflict ? "conflict" : "error");
      setMessage(failure instanceof Error ? failure.message : "The note could not be saved.");
    }
  }, [itemId, saveItem, setStatus]);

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

  const onUpdate = useCallback(({ editor, transaction }: { editor: Editor; transaction: Transaction }) => {
    latest.current = editor.state;
    // Block ids assigned when a note opens are dispatched outside history and aren't edits.
    if (pausedRef.current || !editor.isEditable || ["conflict", "blocked"].includes(statusRef.current) || transaction.getMeta("addToHistory") === false) return;
    revision.current += 1;
    if (statusRef.current === "saved") setStatus("unsaved");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void saveNow(), autosaveDelayMs);
  }, [saveNow, setStatus]);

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

  // Leaving the note inside the workspace still saves the last edits, queued behind any save in flight.
  const saveNowRef = useRef(saveNow);
  useEffect(() => {
    saveNowRef.current = saveNow;
  }, [saveNow]);
  useEffect(() => () => {
    window.clearTimeout(timer.current);
    if (!pausedRef.current && revision.current !== savedRevision.current) void saveNowRef.current();
  }, []);

  /** Stops all saves, for content the editor could not open. */
  const block = useCallback((reason: string) => {
    setStatus("blocked");
    setMessage(reason);
  }, [setStatus]);

  /** Whether everything typed so far is stored in R2. */
  const isSaved = useCallback(() => statusRef.current === "saved" && revision.current === savedRevision.current, []);

  /** Drops unsaved edits: nothing saves on unmount or leaving the page. The caller reloads the stored note. */
  const discard = useCallback(() => {
    window.clearTimeout(timer.current);
    savedRevision.current = revision.current;
    setMessage("");
    if (statusRef.current !== "blocked") setStatus("saved");
  }, [setStatus]);

  return { status, message, onUpdate, saveNow, setMessage, block, isSaved, discard };
}
