"use client";

import type { Editor, JSONContent } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { useCallback, useEffect, useRef, useState } from "react";
import { useWorkspace } from "@/hooks/use-workspace";
import { emptyNote, noteSchemaVersion, type NoteNode } from "@/lib/blocks/document";
import { assetRule, uploadPurposes, type ItemWithUrlsJson } from "@/lib/workspace";
import { formatBytes, sha256Hex, uploadAsset, uploadObject, workspaceApi, WorkspaceApiError } from "@/lib/workspace-client";
import type { SaveStatus } from "./use-canvas-editor";

const autosaveDelayMs = 2500;

/** Loads a note's stored document. An item without content starts as an empty note. */
export function useNoteDocument(itemId: string, hasContent: boolean) {
  const [doc, setDoc] = useState<JSONContent | null>(hasContent ? null : emptyNote().doc as JSONContent);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!hasContent) return;
    let cancelled = false;
    (async () => {
      try {
        const { contentUrl } = await workspaceApi<ItemWithUrlsJson>(`/api/admin/workspace/items/${itemId}`);
        if (!contentUrl) throw new Error("This note has no saved content.");
        const response = await fetch(contentUrl);
        const stored = await response.json() as { schemaVersion?: number; doc?: NoteNode };
        if (!response.ok || stored.schemaVersion !== noteSchemaVersion || stored.doc?.type !== "doc") throw new Error("This note could not be read.");
        if (!cancelled) setDoc(stored.doc as JSONContent);
      } catch (failure) {
        if (!cancelled) setError(failure instanceof Error ? failure.message : "This note could not be loaded.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [itemId, hasContent]);
  return { doc, error };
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
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve({ width: null, height: null });
    image.src = url;
  });
  return { sha256, alt: file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").slice(0, 240), ...size };
}

/** Autosaves the editor's document to R2 a few seconds after the last change, and on ⌘S. */
export function useNoteSaver(itemId: string) {
  const { saveItem, refresh } = useWorkspace();
  const [status, setStatusState] = useState<SaveStatus>("saved");
  const [message, setMessage] = useState("");
  const statusRef = useRef<SaveStatus>("saved");
  const editorRef = useRef<Editor | null>(null);
  const revision = useRef(0);
  const savedRevision = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const saving = useRef<Promise<void> | null>(null);
  const resaveAfter = useRef(false);

  const setStatus = useCallback((next: SaveStatus) => {
    statusRef.current = next;
    setStatusState(next);
  }, []);

  const saveOnce = useCallback(async () => {
    const editor = editorRef.current;
    if (!editor || statusRef.current === "conflict") return;
    const start = revision.current;
    if (start === savedRevision.current) return;
    window.clearTimeout(timer.current);
    setStatus("saving");
    setMessage("");
    try {
      const body = new Blob([JSON.stringify({ schemaVersion: noteSchemaVersion, doc: editor.getJSON() })], { type: "application/json" });
      if (body.size > uploadPurposes["note-content"].maxBytes) throw new Error(`Notes must stay under ${formatBytes(uploadPurposes["note-content"].maxBytes)}. Split this note.`);
      const key = await uploadObject(itemId, "note-content", body, "application/json");
      await saveItem(itemId, { content: { key } });
      savedRevision.current = start;
      setStatus(revision.current === start ? "saved" : "unsaved");
      void refresh();
    } catch (failure) {
      const conflict = failure instanceof WorkspaceApiError && failure.status === 409 && /another tab/.test(failure.message);
      setStatus(conflict ? "conflict" : "error");
      setMessage(failure instanceof Error ? failure.message : "The note could not be saved.");
    }
  }, [itemId, saveItem, refresh, setStatus]);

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
    editorRef.current = editor;
    // Block ids assigned when a note opens are dispatched outside history and aren't edits.
    if (statusRef.current === "conflict" || transaction.getMeta("addToHistory") === false) return;
    revision.current += 1;
    if (statusRef.current === "saved") setStatus("unsaved");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void saveNow(), autosaveDelayMs);
  }, [saveNow, setStatus]);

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
      // Leaving the page within the autosave delay still saves the last edits.
      if (revision.current !== savedRevision.current && statusRef.current !== "conflict") void saveOnce();
    };
  }, [saveNow, saveOnce]);

  return { status, message, onUpdate, saveNow, setMessage };
}
