"use client";

import dynamic from "next/dynamic";
import { Pin, PinOff, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { folderPath, useWorkspace } from "@/hooks/use-workspace";
import type { ItemJson } from "@/lib/workspace";
import { Button } from "../ui/button";
import { Backlinks } from "./backlinks";
import { FileView } from "./file-view";
import { ItemIcon, kindLabels } from "./item-icon";

const NoteEditor = dynamic(() => import("./note/note-editor").then((module) => module.NoteEditor), {
  ssr: false, loading: () => <p className="muted" role="status">Loading editor…</p>,
});

const CanvasEditor = dynamic(() => import("./canvas-editor").then((module) => module.CanvasEditor), {
  ssr: false, loading: () => <p className="drawing-loading workspace-canvas-loading" role="status">Loading Excalidraw…</p>,
});

export function ItemView({ initial }: { initial: ItemJson }) {
  const { items, folders, toggle, actions } = useWorkspace();
  const [item, setItem] = useState(initial);
  const summary = items.get(item.id);
  const title = summary?.title ?? item.title;
  const pinned = summary?.pinned ?? item.pinned;
  // `folderId` is null at the root, so check for the summary rather than using `??`.
  const path = folderPath(folders, summary ? summary.folderId : item.folderId);
  const archived = Boolean(item.archivedAt);
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftTags, setDraftTags] = useState(item.tags.join(", "));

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

  async function save(patch: Record<string, unknown>) {
    const saved = await actions.updateItem(item.id, patch);
    if (saved) setItem((current) => ({ ...current, ...saved }));
    return saved;
  }

  function saveTitle() {
    const next = draftTitle.trim();
    if (!next) setDraftTitle(title);
    else if (next !== title) void save({ title: next });
  }

  function saveTags() {
    const tags = [...new Set(draftTags.split(",").map((tag) => tag.trim()).filter(Boolean))].slice(0, 24);
    if (tags.join(",") !== item.tags.join(",")) void save({ tags });
    setDraftTags(tags.join(", "));
  }

  return (
    <article className="workspace-item" data-kind={item.kind}>
      <header className="workspace-item-header">
        <nav aria-label="Breadcrumb" className="workspace-breadcrumb">
          <ol>
            <li><Link href="/admin/notes">Workspace</Link></li>
            {path.map((folder) => <li key={folder.id}>{folder.name}</li>)}
          </ol>
        </nav>
        <div className="workspace-item-actions">
          <span className="workspace-kind"><ItemIcon kind={item.kind} size={13} />{kindLabels[item.kind]}</span>
          {!archived && (
            <Button type="button" variant="ghost" size="sm" aria-pressed={pinned} onClick={() => void save({ pinned: !pinned })}>
              {pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}{pinned ? "Unpin" : "Pin"}
            </Button>
          )}
        </div>
        <input className="workspace-title" aria-label="Title" value={draftTitle} maxLength={160} disabled={archived}
          onChange={(event) => setDraftTitle(event.target.value)} onBlur={saveTitle}
          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
        <label className="workspace-tags">
          <span>Tags</span>
          <input value={draftTags} placeholder="Add tags, separated by commas" disabled={archived} maxLength={600}
            onChange={(event) => setDraftTags(event.target.value)} onBlur={saveTags}
            onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
        </label>
      </header>
      {archived ? (
        <div className="workspace-archived" role="status">
          <p>This {kindLabels[item.kind].toLowerCase()} is in the trash.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void save({ archived: false })}><RotateCcw aria-hidden />Restore</Button>
        </div>
      ) : item.kind === "canvas" ? <CanvasEditor itemId={item.id} hasContent={item.hasContent} />
        : item.kind === "file" ? <FileView item={item} onChange={setItem} />
          : <NoteEditor item={{ ...item, title }} />}
      <Backlinks itemId={item.id} />
    </article>
  );
}
