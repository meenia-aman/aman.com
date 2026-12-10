"use client";

import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import type { JSONContent } from "@tiptap/core";
import { AlertTriangle, ExternalLink, Info, Lightbulb, Link2, Pencil, StickyNote, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ComponentType } from "react";
import { MermaidDiagram } from "@/components/mermaid";
import { useWorkspace } from "@/hooks/use-workspace";
import { findBlock, type NoteNode } from "@/lib/blocks/document";
import { itemObjectPath, itemPath, workspaceApi } from "@/lib/workspace-client";
import type { ItemWithUrlsJson } from "@/lib/workspace";
import { ItemIcon } from "../item-icon";
import { CanvasDialog } from "./canvas-dialog";

/** Canvases created from the slash menu open for editing as soon as they appear. */
export const openOnInsert = new Set<string>();

const calloutIcons = { note: StickyNote, tip: Lightbulb, warning: AlertTriangle, info: Info } as const;

export function CalloutView({ node, updateAttributes, editor }: NodeViewProps) {
  const variant = (node.attrs.variant as keyof typeof calloutIcons) in calloutIcons ? node.attrs.variant as keyof typeof calloutIcons : "note";
  const Icon = calloutIcons[variant];
  return (
    <NodeViewWrapper as="aside" className="note-callout" data-callout={variant}>
      <div className="note-callout-icon" contentEditable={false}>
        {editor.isEditable ? (
          <label>
            <span className="sr-only">Callout style</span>
            <Icon size={16} aria-hidden />
            <select value={variant} onChange={(event) => updateAttributes({ variant: event.target.value })}>
              {Object.keys(calloutIcons).map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
            </select>
          </label>
        ) : <Icon size={16} aria-hidden />}
      </div>
      <NodeViewContent className="note-callout-body" />
    </NodeViewWrapper>
  );
}

export function MermaidView({ node, updateAttributes, selected, editor }: NodeViewProps) {
  const source = String(node.attrs.source ?? "");
  const [editing, setEditing] = useState(!source.trim());
  return (
    <NodeViewWrapper className="note-atom note-mermaid" data-selected={selected || undefined}>
      <div className="note-atom-bar" contentEditable={false} data-drag-handle>
        <span>Mermaid</span>
        {editor.isEditable && <button type="button" onClick={() => setEditing(!editing)} aria-expanded={editing}>{editing ? "Done" : "Edit source"}</button>}
      </div>
      {editing && editor.isEditable && (
        <textarea aria-label="Mermaid source" value={source} rows={Math.max(3, Math.min(14, source.split("\n").length + 1))} spellCheck={false}
          autoFocus={!source} placeholder={"flowchart LR\n  Follower --> Candidate --> Leader"}
          onChange={(event) => updateAttributes({ source: event.target.value })} />
      )}
      {source.trim() && <div contentEditable={false}><MermaidDiagram source={source} /></div>}
    </NodeViewWrapper>
  );
}

export function ExcalidrawView({ node, selected, editor, deleteNode }: NodeViewProps) {
  const { items } = useWorkspace();
  const itemId = node.attrs.itemId as string | null;
  const item = itemId ? items.get(itemId) : undefined;
  const [editing, setEditing] = useState(() => Boolean(itemId && openOnInsert.delete(itemId)));
  const [revision, setRevision] = useState(() => item?.version ?? 0);
  const [previewFailed, setPreviewFailed] = useState(false);
  const empty = previewFailed || !item?.hasPreview;

  return (
    <NodeViewWrapper className="note-atom note-excalidraw" data-selected={selected || undefined}>
      <div className="note-atom-bar" contentEditable={false} data-drag-handle>
        <span><ItemIcon kind="canvas" size={13} />{item?.title ?? "Canvas"}</span>
        {item && editor.isEditable && <button type="button" onClick={() => setEditing(true)}><Pencil size={13} aria-hidden />Edit</button>}
        {item && <Link href={itemPath(item.id)}><ExternalLink size={13} aria-hidden />Open</Link>}
        {!item && editor.isEditable && <button type="button" onClick={deleteNode}><Trash2 size={13} aria-hidden />Remove</button>}
      </div>
      {!item ? <p className="note-atom-empty">This canvas was moved to the trash or deleted.</p>
        : empty ? <button type="button" className="note-atom-empty" disabled={!editor.isEditable} onClick={() => setEditing(true)}>Empty canvas. Click to draw.</button>
          : (
            // eslint-disable-next-line @next/next/no-img-element -- a private signed preview.
            <img src={`${itemObjectPath(item.id, "preview")}?v=${revision}`} alt={`Preview of ${item.title}`} contentEditable={false}
              onError={() => setPreviewFailed(true)} onDoubleClick={() => editor.isEditable && setEditing(true)} />
          )}
      {editing && item && (
        <CanvasDialog itemId={item.id} title={item.title} onClose={() => {
          setEditing(false);
          setPreviewFailed(false);
          setRevision(Date.now());
        }} />
      )}
    </NodeViewWrapper>
  );
}

type EmbedTarget = { status: "loading" } | { status: "missing" } | { status: "ready"; item: ItemWithUrlsJson; doc?: JSONContent };

function useEmbedTarget(itemId: string | null, blockId: string | null, loadContent: boolean) {
  const [target, setTarget] = useState<EmbedTarget>({ status: "loading" });
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!itemId) throw new Error("missing");
        const item = await workspaceApi<ItemWithUrlsJson>(`/api/admin/workspace/items/${itemId}`);
        if (item.archivedAt) throw new Error("missing");
        let doc: JSONContent | undefined;
        if (loadContent && item.kind === "note" && item.contentUrl) {
          const note = await (await fetch(item.contentUrl)).json() as { doc: NoteNode };
          const block = blockId ? findBlock(note.doc, blockId) : note.doc;
          if (!block) throw new Error("missing");
          doc = (block.type === "doc" ? block : { type: "doc", content: [block] }) as JSONContent;
        }
        if (!cancelled) setTarget({ status: "ready", item, doc });
      } catch {
        if (!cancelled) setTarget({ status: "missing" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [itemId, blockId, loadContent]);
  return target;
}

export function EmbedView({ node, selected, extension, editor, deleteNode }: NodeViewProps) {
  const { depth, renderNote: RenderNote } = extension.options as { depth: number; renderNote?: ComponentType<{ doc: JSONContent; depth: number }> };
  const itemId = node.attrs.itemId as string | null;
  const blockId = node.attrs.blockId as string | null;
  // Beyond one level, embeds show as links so notes that embed each other stay finite.
  const nested = depth >= 1;
  const target = useEmbedTarget(itemId, blockId, !nested);
  const href = itemId ? `${itemPath(itemId)}${blockId ? `#block-${blockId}` : ""}` : "#";

  return (
    <NodeViewWrapper className="note-atom note-embed" data-selected={selected || undefined}>
      <div className="note-atom-bar" contentEditable={false} data-drag-handle>
        <span>
          <Link2 size={13} aria-hidden />
          {target.status === "ready" ? <>{blockId ? "Block from " : "Embedded "}<Link href={href}>{target.item.title}</Link></> : "Embedded item"}
        </span>
        {editor.isEditable && <button type="button" onClick={deleteNode} aria-label="Remove embed"><Trash2 size={13} aria-hidden /></button>}
      </div>
      <div contentEditable={false} className="note-embed-body">
        {target.status === "loading" ? <p className="note-atom-empty" role="status">Loading…</p>
          : target.status === "missing" ? <p className="note-atom-empty">The embedded item or block no longer exists.</p>
            : nested ? <p className="note-atom-empty"><Link href={href}>Open {target.item.title}</Link></p>
              : target.item.kind === "canvas" && !target.item.hasPreview ? <p className="note-atom-empty">This canvas is empty.</p>
              : target.item.kind === "canvas" ? (
                // eslint-disable-next-line @next/next/no-img-element -- a private signed preview.
                <img src={itemObjectPath(target.item.id, "preview")} alt={`Preview of ${target.item.title}`} />
              ) : target.item.kind === "file" ? (
                <a className="note-embed-file" href={itemObjectPath(target.item.id, "content")} target="_blank" rel="noopener noreferrer">
                  <ItemIcon kind="file" />{target.item.fileName ?? target.item.title}
                </a>
              ) : target.doc && RenderNote ? <RenderNote doc={target.doc} depth={depth + 1} />
                : <p className="note-atom-empty">This note is empty.</p>}
      </div>
    </NodeViewWrapper>
  );
}

export function ImageView({ node, selected, updateAttributes, editor }: NodeViewProps) {
  const alt = String(node.attrs.alt ?? "");
  return (
    <NodeViewWrapper className="note-image" data-selected={selected || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a private signed image. */}
      <img src={`/api/admin/workspace/assets/${node.attrs.sha256}`} alt={alt} data-drag-handle
        width={node.attrs.width ?? undefined} height={node.attrs.height ?? undefined} />
      {selected && editor.isEditable && (
        <input aria-label="Image description (alt text)" placeholder="Describe the image" value={alt} maxLength={240}
          onChange={(event) => updateAttributes({ alt: event.target.value })} />
      )}
    </NodeViewWrapper>
  );
}
