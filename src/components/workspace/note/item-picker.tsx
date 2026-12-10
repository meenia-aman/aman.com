"use client";

import { ArrowLeft, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { NoteNode } from "@/lib/blocks/document";
import { workspaceApi } from "@/lib/workspace-client";
import type { ItemWithUrlsJson, SearchResultJson, WorkspaceItemKind } from "@/lib/workspace";
import { Button } from "../../ui/button";
import { ItemIcon, kindLabels } from "../item-icon";

export type PickerMode = "embed" | "canvas" | "link";
export type Picked = { item: SearchResultJson; blockId: string | null };
type BlockOption = { id: string; label: string; type: string; depth: number };

const titles: Record<PickerMode, string> = { embed: "Embed a note, block, canvas, or file", canvas: "Show a canvas", link: "Link to an item" };
const kindsFor: Record<PickerMode, WorkspaceItemKind[]> = { embed: ["note", "canvas", "file"], canvas: ["canvas"], link: ["note", "canvas", "file"] };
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
  const [note, setNote] = useState<{ item: SearchResultJson; blocks: BlockOption[] | null } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!modal.current?.open) modal.current?.showModal();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const found = await workspaceApi<SearchResultJson[]>(`/api/admin/workspace/search?q=${encodeURIComponent(query.trim())}`);
        if (!cancelled) setResults(found.filter((item) => item.id !== excludeId && kindsFor[mode].includes(item.kind)));
      } catch {
        if (!cancelled) setError("Search is unavailable right now.");
      }
    }, query ? 150 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, mode, excludeId]);

  async function choose(item: SearchResultJson) {
    if (mode !== "embed" || item.kind !== "note") {
      onPick({ item, blockId: null });
      modal.current?.close();
      return;
    }
    // Notes can be embedded whole or by block.
    setNote({ item, blocks: null });
    try {
      const { contentUrl } = await workspaceApi<ItemWithUrlsJson>(`/api/admin/workspace/items/${item.id}`);
      const doc = contentUrl ? (await (await fetch(contentUrl)).json() as { doc: NoteNode }).doc : { type: "doc" };
      setNote({ item, blocks: blockOptions(doc) });
    } catch {
      setNote({ item, blocks: [] });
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
            <div className="item-picker-list" role="listbox" aria-label="Blocks">
              <button type="button" role="option" aria-selected={false} onClick={() => pickBlock(null)}>
                <ItemIcon kind="note" /><span><strong>Whole note</strong></span>
              </button>
              {note.blocks === null ? <p className="muted" role="status">Loading blocks…</p> : note.blocks.map((block) => (
                <button key={block.id} type="button" role="option" aria-selected={false} style={{ paddingLeft: `${10 + block.depth * 16}px` }} onClick={() => pickBlock(block.id)}>
                  <span className="item-picker-type">{block.type}</span><span>{block.label}</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <label className="item-picker-search">
              <Search size={16} aria-hidden />
              <span className="sr-only">Search the workspace</span>
              <input type="search" autoFocus value={query} maxLength={100} placeholder="Search by title, text, or tag" onChange={(event) => setQuery(event.target.value)} />
            </label>
            {error && <p className="field-error" role="alert">{error}</p>}
            <div className="item-picker-list" role="listbox" aria-label="Results">
              {results === null ? <p className="muted" role="status">Searching…</p>
                : !results.length ? <p className="muted">No matching {mode === "canvas" ? "canvases" : "items"}.</p>
                  : results.map((item) => (
                    <button key={item.id} type="button" role="option" aria-selected={false} onClick={() => void choose(item)}>
                      <ItemIcon kind={item.kind} /><span><strong>{item.title}</strong><small>{kindLabels[item.kind]}</small></span>
                    </button>
                  ))}
            </div>
          </>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
