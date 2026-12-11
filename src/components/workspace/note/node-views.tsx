"use client";

import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import type { JSONContent } from "@tiptap/core";
import { AlertTriangle, ExternalLink, Info, Lightbulb, Link2, Pencil, StickyNote, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ComponentType } from "react";
import { MermaidDiagram } from "@/components/mermaid";
import { useWorkspace } from "@/hooks/use-workspace";
import { findBlock, type NoteNode } from "@/lib/blocks/document";
import { fetchSigned, itemObjectPath, itemPath, relayedPath, retryImageThroughRelay, workspaceApi, WorkspaceApiError } from "@/lib/workspace-client";
import { workspaceRequestMessage } from "@/lib/workspace-request-error";
import type { ItemWithUrlsJson } from "@/lib/workspace";
import { ItemIcon } from "../item-icon";
import { CanvasSkeleton, LoadingSkeleton, LoadError, SkeletonLines } from "../skeleton";
import { CanvasDialog } from "./canvas-dialog";
import { useNoteEditable } from "./editable-context";

/** Canvases created from the slash menu open for editing as soon as they appear. */
export const openOnInsert = new Set<string>();

const calloutIcons = { note: StickyNote, tip: Lightbulb, warning: AlertTriangle, info: Info } as const;

export function CalloutView({ node, updateAttributes, editor }: NodeViewProps) {
  const editable = useNoteEditable(editor);
  const variant = (node.attrs.variant as keyof typeof calloutIcons) in calloutIcons ? node.attrs.variant as keyof typeof calloutIcons : "note";
  const Icon = calloutIcons[variant];
  return (
    <NodeViewWrapper as="aside" className="note-callout" data-callout={variant}>
      <div className="note-callout-icon" contentEditable={false}>
        {editable ? (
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
  const editable = useNoteEditable(editor);
  const source = String(node.attrs.source ?? "");
  const [editing, setEditing] = useState(!source.trim());
  return (
    <NodeViewWrapper className="note-atom note-mermaid" data-selected={selected || undefined}>
      {editable && (
        <div className="note-atom-bar" contentEditable={false} data-drag-handle="">
          <span>Mermaid</span>
          <button type="button" onClick={() => setEditing(!editing)} aria-expanded={editing}>{editing ? "Done" : "Edit source"}</button>
        </div>
      )}
      {editing && editable && (
        <textarea aria-label="Mermaid source" value={source} rows={Math.max(3, Math.min(14, source.split("\n").length + 1))} spellCheck={false}
          autoFocus={!source} placeholder={"flowchart LR\n  Follower --> Candidate --> Leader"}
          onChange={(event) => updateAttributes({ source: event.target.value })} />
      )}
      {source.trim() ? <div contentEditable={false}><MermaidDiagram source={source} /></div> : !editable && <p className="note-atom-empty">Empty Mermaid diagram.</p>}
    </NodeViewWrapper>
  );
}

function CanvasPreview({ item, revision, onDoubleClick }: {
  item: { id: string; title: string }; revision: string; onDoubleClick?: () => void;
}) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  if (status === "error") return <LoadError message={error}
    onRetry={() => { setStatus("loading"); setAttempt((current) => current + 1); }} />;

  return (
    <>
      {status === "loading" && <CanvasSkeleton compact label="Loading canvas preview…" />}
      {/* eslint-disable-next-line @next/next/no-img-element -- a private signed preview. */}
      <img className="workspace-preview-image" hidden={status !== "ready"} src={relayedPath(`${itemObjectPath(item.id, "preview")}?v=${revision}&retry=${attempt}`)}
        alt={`Preview of ${item.title}`} onLoad={() => setStatus("ready")} onDoubleClick={onDoubleClick} onError={(event) => {
          if (retryImageThroughRelay(event.currentTarget)) return;
          setError(navigator.onLine === false ? "You’re offline. Reconnect to load the canvas preview." : "The canvas preview could not be loaded.");
          setStatus("error");
        }} />
    </>
  );
}

export function ExcalidrawView({ node, selected, editor, deleteNode }: NodeViewProps) {
  const editable = useNoteEditable(editor);
  const { items, refresh, refreshing } = useWorkspace();
  const itemId = node.attrs.itemId as string | null;
  const item = itemId ? items.get(itemId) : undefined;
  const [editing, setEditing] = useState(() => Boolean(itemId && openOnInsert.delete(itemId)));
  const [closedRevision, setClosedRevision] = useState(0);
  const revision = `${item?.version ?? 0}-${closedRevision}`;

  return (
    <NodeViewWrapper className="note-atom note-excalidraw" data-selected={selected || undefined}>
      {/* Preview shows the drawing as a figure, the way a published post does. */}
      {editable && (
        <div className="note-atom-bar" contentEditable={false} data-drag-handle="">
          <span><ItemIcon kind="canvas" size={13} />{item?.title ?? "Canvas"}</span>
          {item && <button type="button" onClick={() => setEditing(true)}><Pencil size={13} aria-hidden />Edit</button>}
          {item && <Link href={itemPath(item.id)}><ExternalLink size={13} aria-hidden />Open</Link>}
          {!item && <button type="button" onClick={deleteNode}><Trash2 size={13} aria-hidden />Remove</button>}
        </div>
      )}
      <div contentEditable={false} className="note-embed-body">
        {!item ? (refreshing ? <CanvasSkeleton compact label="Looking up canvas…" />
          : <LoadError message="This canvas could not be found." onRetry={() => void refresh()} />)
          : !item.hasPreview ? (editable
            ? <button type="button" className="note-atom-empty" onClick={() => setEditing(true)}>Empty canvas. Click to draw.</button>
            : <p className="note-atom-empty">Empty canvas.</p>)
          : <CanvasPreview key={`${item.id}-${revision}`} item={item} revision={revision} onDoubleClick={() => editable && setEditing(true)} />}
      </div>
      {editing && editable && item && (
        <CanvasDialog itemId={item.id} title={item.title} onClose={() => {
          setEditing(false);
          setClosedRevision(Date.now());
        }} />
      )}
    </NodeViewWrapper>
  );
}

type EmbedTarget = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; item: ItemWithUrlsJson; doc?: JSONContent };

function useEmbedTarget(itemId: string | null, blockId: string | null, loadContent: boolean) {
  const [attempt, setAttempt] = useState(0);
  const request = `${itemId}/${blockId}/${loadContent}/${attempt}`;
  const [response, setResponse] = useState<{ request: string; target: EmbedTarget } | null>(null);
  const target: EmbedTarget = response?.request === request ? response.target : { status: "loading" };
  useEffect(() => {
    let cancelled = false;
    // A newer load or unmount cancels this request instead of just ignoring its answer.
    const controller = new AbortController();
    (async () => {
      try {
        if (!itemId) throw new Error("The embedded item could not be found.");
        const item = await workspaceApi<ItemWithUrlsJson>(`/api/admin/workspace/items/${itemId}`, "GET", undefined, { signal: controller.signal });
        if (item.archivedAt) throw new Error("The embedded item is in the trash.");
        let doc: JSONContent | undefined;
        if (loadContent && item.kind === "note") {
          if (item.contentUrl) {
            const content = await fetchSigned(item.contentUrl, itemObjectPath(item.id, "content"), controller.signal);
            if (!content.ok) throw new Error("The embedded note could not be loaded.");
            const note = await content.json() as { doc?: NoteNode };
            if (note.doc?.type !== "doc") throw new Error("The embedded note could not be read.");
            const block = blockId ? findBlock(note.doc, blockId) : note.doc;
            if (block) doc = (block.type === "doc" ? block : { type: "doc", content: [block] }) as JSONContent;
          }
          if (blockId && !doc) throw new Error("The embedded block could not be found.");
        }
        if (!cancelled) setResponse({ request, target: { status: "ready", item, doc } });
      } catch (failure) {
        const message = failure instanceof WorkspaceApiError && failure.status === 404 ? "The embedded item could not be found."
          : workspaceRequestMessage(failure, "The embedded item could not be loaded.");
        if (!cancelled) setResponse({ request, target: { status: "error", message } });
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [itemId, blockId, loadContent, request]);
  return { target, retry: () => setAttempt((current) => current + 1) };
}

export function EmbedView({ node, selected, extension, editor, deleteNode }: NodeViewProps) {
  const editable = useNoteEditable(editor);
  const { items } = useWorkspace();
  const { depth, renderNote: RenderNote } = extension.options as { depth: number; renderNote?: ComponentType<{ doc: JSONContent; depth: number }> };
  const itemId = node.attrs.itemId as string | null;
  const blockId = node.attrs.blockId as string | null;
  // Beyond one level, embeds show as links so notes that embed each other stay finite.
  const nested = depth >= 1;
  const { target, retry } = useEmbedTarget(itemId, blockId, !nested);
  const href = itemId ? `${itemPath(itemId)}${blockId ? `#block-${blockId}` : ""}` : "#";

  function renderBody() {
    if (target.status === "loading") {
      return <LoadingSkeleton label="Loading embedded item…" className="workspace-skeleton-embed"><SkeletonLines /></LoadingSkeleton>;
    }
    if (target.status === "error") return <LoadError message={target.message} onRetry={retry} />;

    const { item } = target;
    if (nested) return <p className="note-atom-empty"><Link href={href}>Open {item.title}</Link></p>;
    if (item.kind === "canvas") {
      const summary = items.get(item.id);
      const canvas = summary && summary.version > item.version ? summary : item;
      return canvas.hasPreview ? <CanvasPreview key={`${canvas.id}-${canvas.version}`} item={canvas} revision={String(canvas.version)} />
        : <p className="note-atom-empty">This canvas is empty.</p>;
    }
    if (item.kind === "file") {
      if (!editable) return <p className="note-atom-empty">{item.fileName ?? item.title} stays private and is left out when published.</p>;
      return <a className="note-embed-file" href={itemObjectPath(item.id, "content")} target="_blank" rel="noopener noreferrer">
        <ItemIcon kind="file" />{item.fileName ?? item.title}
      </a>;
    }
    return target.doc && RenderNote ? <RenderNote doc={target.doc} depth={depth + 1} /> : <p className="note-atom-empty">This note is empty.</p>;
  }

  return (
    <NodeViewWrapper className="note-atom note-embed" data-selected={selected || undefined}>
      {/* Preview inlines embedded notes and canvases, as publishing does. */}
      {editable && (
        <div className="note-atom-bar" contentEditable={false} data-drag-handle="">
          <span>
            <Link2 size={13} aria-hidden />
            {target.status === "ready" ? <>{blockId ? "Block from " : "Embedded "}<Link href={href}>{target.item.title}</Link></> : "Embedded item"}
          </span>
          <button type="button" onClick={deleteNode} aria-label="Remove embed"><Trash2 size={13} aria-hidden /></button>
        </div>
      )}
      <div contentEditable={false} className="note-embed-body">{renderBody()}</div>
    </NodeViewWrapper>
  );
}

export function ImageView({ node, selected, updateAttributes, editor }: NodeViewProps) {
  const editable = useNoteEditable(editor);
  const alt = String(node.attrs.alt ?? "");
  return (
    <NodeViewWrapper className="note-image" data-selected={selected || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a private signed image. */}
      <img src={relayedPath(`/api/admin/workspace/assets/${node.attrs.sha256}`)} alt={alt} data-drag-handle={editable ? "" : undefined}
        onError={(event) => void retryImageThroughRelay(event.currentTarget)}
        width={node.attrs.width ?? undefined} height={node.attrs.height ?? undefined} />
      {selected && editable && (
        <input aria-label="Image description (alt text)" placeholder="Describe the image" value={alt} maxLength={240}
          onChange={(event) => updateAttributes({ alt: event.target.value })} />
      )}
    </NodeViewWrapper>
  );
}
