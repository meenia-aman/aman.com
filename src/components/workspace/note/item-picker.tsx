"use client";

import { ArrowLeft, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { NoteNode } from "@/lib/blocks/document";
import { fetchSigned, itemObjectPath, workspaceApi } from "@/lib/workspace-client";
import { workspaceRequestMessage } from "@/lib/workspace-request-error";
import type { ItemWithUrlsJson, SearchResultJson, WorkspaceItemKind } from "@/lib/workspace";
import { Button } from "../../ui/button";
import { ItemIcon, kindLabels } from "../item-icon";
import { ListSkeleton, LoadError } from "../skeleton";

export type PickerMode = "embed" | "canvas" | "link" | "note";
export type Picked = { item: SearchResultJson; blockId: string | null };
type BlockOption = { id: string; label: string; type: string; depth: number };

const titles: Record<PickerMode, string> = { embed: "Embed a note, block, canvas, or file", canvas: "Show a canvas", link: "Link to an item", note: "Import from a note" };
const kindsFor: Record<PickerMode, WorkspaceItemKind[]> = { embed: ["note", "canvas", "file"], canvas: ["canvas"], link: ["note", "canvas", "file"], note: ["note"] };
const blockLabels: Record<string, string> = {
  paragraph: "Text", heading: "Heading", callout: "Callout", details: "Toggle", codeBlock: "Code", mermaid: "Mermaid",
  bulletList: "List", orderedList: "List", taskList: "To-dos", blockquote: "Quote", columns: "Columns", excalidraw: "Canvas", noteImage: "Image",
};

function textOf(node: NoteNode): string {
  return node.text ?? (node.content ?? []).map(textOf).join(" ");
}

/** Blocks worth embedding on their own: top-level blocks and the contents of containers, up to three levels. */
function blockOptions(doc: NoteNode) {
  const options: BlockOption[] = [];
  const walk = (nodes: NoteNode[], depth: number) => {
    for (const node of nodes) {
      const id = node.attrs?.id;
      if (typeof id === "string" && blockLabels[node.type]) {
        const label = (node.type === "mermaid" ? String(node.attrs?.source ?? "") : textOf(node)).replace(/\s+/g, " ").trim();
        options.push({ id, label: label.slice(0, 90) || "(empty)", type: blockLabels[node.type], depth });
      }
      if (depth < 3 && ["callout", "details", "detailsContent", "columns", "column", "blockquote"].includes(node.type)) {
        walk(node.content ?? [], node.type === "detailsContent" || node.type === "column" ? depth : depth + 1);
      }
    }
  };
  walk(doc.content ?? [], 0);
  return options.slice(0, 300);
}

export function ItemPicker({ mode, excludeId, onPick, onClose }: { mode: PickerMode; excludeId: string; onPick: (picked: Picked) => void; onClose: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResultJson[] | null>(null);
  const [note, setNote] = useState<{ item: SearchResultJson; blocks: BlockOption[] | null; error?: string } | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const term = query.trim();

  useEffect(() => {
    if (!modal.current?.open) modal.current?.showModal();
  }, []);

  useEffect(() => {
    let cancelled = false;
    // A newer load or unmount cancels this request instead of just ignoring its answer.
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const found = await workspaceApi<SearchResultJson[]>(`/api/admin/workspace/search?q=${encodeURIComponent(term)}`, "GET", undefined, { signal: controller.signal });
        if (!cancelled) setResults(found.filter((item) => item.id !== excludeId && kindsFor[mode].includes(item.kind)));
      } catch (failure) {
        if (!cancelled) setError(workspaceRequestMessage(failure, "Search is unavailable right now."));
      }
    }, term ? 150 : 0);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [term, mode, excludeId, attempt]);

  async function choose(item: SearchResultJson) {
    if (mode !== "embed" || item.kind !== "note") {
      onPick({ item, blockId: null });
      modal.current?.close();
      return;
    }
    // Notes can be embedded whole or by block.
    const loading = { item, blocks: null };
    setNote(loading);
    try {
      const { contentUrl, archivedAt } = await workspaceApi<ItemWithUrlsJson>(`/api/admin/workspace/items/${item.id}`);
      if (archivedAt) throw new Error("This note is in the trash.");
      let blocks: BlockOption[] = [];
      if (contentUrl) {
        const response = await fetchSigned(contentUrl, itemObjectPath(item.id, "content"));
        if (!response.ok) throw new Error("The note’s blocks could not be loaded.");
        const { doc } = await response.json() as { doc?: NoteNode };
        if (doc?.type !== "doc") throw new Error("The note’s blocks could not be read.");
        blocks = blockOptions(doc);
      }
      setNote((current) => current === loading ? { item, blocks } : current);
    } catch (failure) {
      const message = workspaceRequestMessage(failure, "The note’s blocks could not be loaded.");
      setNote((current) => current === loading ? { ...loading, error: message } : current);
    }
  }

  function pickBlock(blockId: string | null) {
    if (!note) return;
    onPick({ item: note.item, blockId });
    modal.current?.close();
  }

  return createPortal(
    <dialog ref={modal} className="media-dialog item-picker" aria-labelledby={heading} onClose={onClose}>
      <header className="media-dialog-header">
        <h2 id={heading}>{note ? `Embed from “${note.item.title}”` : titles[mode]}</h2>
        <Button type="button" variant="ghost" size="icon" aria-label="Close" onClick={() => modal.current?.close()}><X aria-hidden /></Button>
      </header>
      <div className="media-dialog-form">
        {note ? (
          <>
            <Button type="button" variant="ghost" size="sm" className="item-picker-back" onClick={() => setNote(null)}><ArrowLeft aria-hidden />Back</Button>
            <div className="item-picker-list" role="listbox" aria-label="Blocks" aria-busy={!note.error && note.blocks === null}>
              <button type="button" role="option" aria-selected={false} onClick={() => pickBlock(null)}>
                <ItemIcon kind="note" /><span><strong>Whole note</strong></span>
              </button>
              {note.blocks?.map((block) => (
                <button key={block.id} type="button" role="option" aria-selected={false} style={{ paddingLeft: `${10 + block.depth * 16}px` }} onClick={() => pickBlock(block.id)}>
                  <span className="item-picker-type">{block.type}</span><span>{block.label}</span>
                </button>
              ))}
            </div>
            {note.error ? <LoadError message={note.error} onRetry={() => void choose(note.item)} />
              : note.blocks === null && <ListSkeleton label="Loading note blocks…" />}
          </>
        ) : (
          <>
            <label className="item-picker-search">
              <Search size={16} aria-hidden />
              <span className="sr-only">Search the workspace</span>
              <input type="search" autoFocus value={query} maxLength={100} placeholder="Search by title, text, or tag" onChange={(event) => {
                const value = event.target.value;
                setQuery(value);
                if (value.trim() !== term) {
                  setResults(null);
                  setError("");
                }
              }} />
            </label>
            <div className="item-picker-list" role="listbox" aria-label="Results" aria-busy={!error && results === null}>
              {results?.map((item) => (
                    <button key={item.id} type="button" role="option" aria-selected={false} onClick={() => void choose(item)}>
                      <ItemIcon kind={item.kind} /><span><strong>{item.title}</strong><small>{kindLabels[item.kind]}</small></span>
                    </button>
                  ))}
            </div>
            {error ? <LoadError message={error} onRetry={() => {
              setResults(null);
              setError("");
              setAttempt((current) => current + 1);
            }} /> : results === null ? <ListSkeleton label="Searching workspace…" />
              : !results.length && <p className="muted">No matching {mode === "canvas" ? "canvases" : mode === "note" ? "notes" : "items"}.</p>}
          </>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
