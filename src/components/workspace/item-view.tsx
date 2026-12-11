"use client";

import dynamic from "next/dynamic";
import { Eye, Pencil, Pin, PinOff, RotateCcw } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { folderPath, useWorkspace } from "@/hooks/use-workspace";
import type { ItemJson } from "@/lib/workspace";
import { Button } from "../ui/button";
import { Backlinks } from "./backlinks";
import type { CanvasEditorHandle } from "./canvas-editor";
import { FileView } from "./file-view";
import { ItemIcon, kindLabels } from "./item-icon";
import type { NoteEditorHandle } from "./note/note-editor";
import { CanvasSkeleton, NoteSkeleton } from "./skeleton";
import { TagInput } from "./tag-input";

const NoteEditor = dynamic(() => import("./note/note-editor").then((module) => module.NoteEditor), {
  ssr: false, loading: () => <NoteSkeleton />,
});

const CanvasEditor = dynamic(() => import("./canvas-editor").then((module) => module.CanvasEditor), {
  ssr: false, loading: () => <CanvasSkeleton />,
});

type TagSaveStatus = { kind: "idle" | "saving" } | { kind: "error"; message: string };

export function ItemView({ initial }: { initial: ItemJson }) {
  const { items, folders, toggle, actions, setVersion } = useWorkspace();
  const [item, setItem] = useState(initial);
  const summary = items.get(item.id);
  const title = summary?.title ?? item.title;
  const pinned = summary?.pinned ?? item.pinned;
  // `folderId` is null at the root, so check for the summary rather than using `??`.
  const path = folderPath(folders, summary ? summary.folderId : item.folderId);
  const archived = Boolean(item.archivedAt);
  const supportsPreview = !archived && item.kind !== "file";
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const preview = supportsPreview && searchParams.get("view") === "preview";
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftTags, setDraftTags] = useState(item.tags);
  const [fileTagText, setFileTagText] = useState(() => item.kind === "file" ? item.tags.join(", ") : "");
  const [tagSaveStatus, setTagSaveStatus] = useState<TagSaveStatus>({ kind: "idle" });
  const pendingTagSave = useRef<{ timer: number; commit: () => Promise<void> } | null>(null);
  const tagSaveRevision = useRef(0);
  const [switching, setSwitching] = useState(false);
  const switchingRef = useRef(false);
  const noteRef = useRef<NoteEditorHandle>(null);
  const canvasRef = useRef<CanvasEditorHandle>(null);

  // The page was rendered just now, so its version may be newer than the sidebar's.
  useEffect(() => {
    setVersion(initial.id, initial.version);
  }, [initial.id, initial.version, setVersion]);

  // Show the item in the sidebar by opening its folders.
  const pathKey = path.map((folder) => folder.id).join("/");
  useEffect(() => {
    for (const id of pathKey.split("/").filter(Boolean)) toggle(id, true);
  }, [pathKey, toggle]);

  // Follow renames made in the sidebar.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mirrors the shared tree into the local draft.
    setDraftTitle(title);
  }, [title]);

  const save = useCallback(async (patch: Record<string, unknown>, options?: Parameters<typeof actions.updateItem>[2]) => {
    const saved = await actions.updateItem(item.id, patch, options);
    if (saved) setItem((current) => ({ ...current, ...saved }));
    return saved;
  }, [actions, item.id]);

  const saveTitle = useCallback(() => {
    const next = draftTitle.trim();
    if (!next) setDraftTitle(title);
    else if (next !== title) void save({ title: next });
  }, [draftTitle, title, save, setDraftTitle]);

  function saveFileTags() {
    const tags = [...new Set(fileTagText.split(",").map((tag) => tag.trim()).filter(Boolean))].slice(0, 24);
    if (tags.join(",") !== item.tags.join(",")) void save({ tags });
    setFileTagText(tags.join(", "));
  }

  const flushTags = useCallback(() => {
    const pending = pendingTagSave.current;
    if (!pending) return;
    pendingTagSave.current = null;
    window.clearTimeout(pending.timer);
    void pending.commit();
  }, []);

  // Leaving the item within the workspace should still save chips added just before navigation.
  useEffect(() => flushTags, [flushTags]);

  function saveTags(tags: string[], debounce = true) {
    if (pendingTagSave.current) window.clearTimeout(pendingTagSave.current.timer);
    const revision = ++tagSaveRevision.current;
    setDraftTags(tags);
    setTagSaveStatus({ kind: "saving" });
    const commit = async () => {
      const saved = await save({ tags }, {
        onError: ({ message }) => {
          if (revision === tagSaveRevision.current) setTagSaveStatus({ kind: "error", message });
        },
      });
      if (saved && revision === tagSaveRevision.current) setTagSaveStatus({ kind: "idle" });
    };
    if (debounce) {
      pendingTagSave.current = { timer: window.setTimeout(flushTags, 400), commit };
    } else {
      pendingTagSave.current = null;
      void commit();
    }
  }

  const setPreviewMode = useCallback(async (nextPreview: boolean) => {
    if (!supportsPreview || nextPreview === preview || switchingRef.current) return;
    switchingRef.current = true;
    setSwitching(true);
    try {
      if (nextPreview) {
        saveTitle();
        flushTags();
        await (item.kind === "canvas" ? canvasRef.current?.flush() : noteRef.current?.flush());
      }
      const params = new URLSearchParams(searchParams.toString());
      if (nextPreview) params.set("view", "preview");
      else params.delete("view");
      const query = params.toString();
      const hash = typeof window !== "undefined" ? window.location.hash : "";
      router.replace(`${query ? `${pathname}?${query}` : pathname}${hash}`, { scroll: false });
    } finally {
      switchingRef.current = false;
      setSwitching(false);
    }
  }, [supportsPreview, preview, item.kind, searchParams, pathname, router, saveTitle, flushTags]);

  const togglePreviewRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    togglePreviewRef.current = () => { void setPreviewMode(!preview); };
  });

  useEffect(() => {
    if (!supportsPreview) return;
    function onKey(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "e") return;
      if (document.querySelector("dialog[open]")) return;
      event.preventDefault();
      event.stopPropagation();
      togglePreviewRef.current();
    }
    // Capture phase intercepts Cmd/Ctrl+E before TipTap's inline-code shortcut runs.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [supportsPreview]);

  return (
    <article className="workspace-item" data-kind={item.kind} data-view={supportsPreview ? (preview ? "preview" : "edit") : undefined}>
      <header className="workspace-item-header">
        <nav aria-label="Breadcrumb" className="workspace-breadcrumb">
          <ol>
            <li><Link href="/admin/notes">Workspace</Link></li>
            {path.map((folder) => <li key={folder.id}>{folder.name}</li>)}
          </ol>
        </nav>
        <div className="workspace-item-actions">
          <span className="workspace-kind"><ItemIcon kind={item.kind} size={13} />{kindLabels[item.kind]}</span>
          {supportsPreview && (
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-muted p-0.5" role="group" aria-label="View mode">
              <Button type="button" variant={preview ? "ghost" : "outline"} size="sm"
                className={`h-7 px-2.5 text-xs ${preview ? "border-transparent text-muted-foreground" : "border-border shadow-xs"}`}
                aria-pressed={!preview} disabled={switching} onClick={() => void setPreviewMode(false)}>
                <Pencil aria-hidden />Edit
              </Button>
              <Button type="button" variant={preview ? "outline" : "ghost"} size="sm"
                className={`h-7 px-2.5 text-xs ${preview ? "border-border shadow-xs" : "border-transparent text-muted-foreground"}`}
                aria-pressed={preview} aria-keyshortcuts="Meta+E Control+E" disabled={switching} onClick={() => void setPreviewMode(true)}>
                <Eye aria-hidden />Preview
              </Button>
            </div>
          )}
          {!archived && (
            <Button type="button" variant="ghost" size="sm" aria-pressed={pinned} onClick={() => void save({ pinned: !pinned })}>
              {pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}{pinned ? "Unpin" : "Pin"}
            </Button>
          )}
        </div>
        {preview ? null : (
          <>
            <input className="workspace-title" aria-label="Title" value={draftTitle} maxLength={160} disabled={archived}
              onChange={(event) => setDraftTitle(event.target.value)} onBlur={saveTitle}
              onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
            {item.kind === "file" && (
              <label className="workspace-tags">
                <span>Tags</span>
                <input value={fileTagText} placeholder="Add tags, separated by commas" disabled={archived} maxLength={600}
                  onChange={(event) => setFileTagText(event.target.value)} onBlur={saveFileTags}
                  onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
              </label>
            )}
          </>
        )}
        {item.kind !== "file" && (
          <div className="workspace-tag-editor" hidden={preview && tagSaveStatus.kind === "idle"}>
            <div hidden={preview}><TagInput tags={draftTags} onChange={saveTags} disabled={archived} /></div>
            <p className="workspace-tag-saving" role="status">{tagSaveStatus.kind === "saving" ? "Saving tags…" : ""}</p>
            {tagSaveStatus.kind === "error" && (
              <div className="workspace-tag-error">
                <p className="field-error" role="alert">{tagSaveStatus.message}</p>
                <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-xs" disabled={archived}
                  onClick={() => saveTags(draftTags, false)}>Retry</Button>
              </div>
            )}
          </div>
        )}
      </header>
      {archived ? (
        <div className="workspace-archived" role="status">
          <p>This {kindLabels[item.kind].toLowerCase()} is in the trash.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void save({ archived: false })}><RotateCcw aria-hidden />Restore</Button>
        </div>
      ) : item.kind === "canvas" ? <CanvasEditor ref={canvasRef} itemId={item.id} hasContent={item.hasContent} hasPreview={item.hasPreview} preview={preview} />
        : item.kind === "file" ? <FileView item={item} onChange={setItem} />
          : (
            // Preview uses the layout and typography of a published article. The editor stays mounted
            // in the same place across modes, so switching never reloads the note.
            <div className={preview ? "detail article-detail note-article-preview" : "note-edit-frame"}>
              {preview && (
                <header className="detail-heading article-heading">
                  <p className="eyebrow">Preview</p>
                  <h1>{draftTitle.trim() || title}</h1>
                  {draftTags.length > 0 && <ul className="tags" aria-label="Topics">{draftTags.map((tag) => <li key={tag}>{tag}</li>)}</ul>}
                </header>
              )}
              <NoteEditor ref={noteRef} item={{ ...item, title }} preview={preview} />
            </div>
          )}
      <Backlinks itemId={item.id} />
    </article>
  );
}
