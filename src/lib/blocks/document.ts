// The stored format of a workspace note, shared by the editor and the server.
//
// A note is a TipTap (ProseMirror) JSON tree. Container blocks such as callouts, toggles,
// columns, and list items hold other blocks, which is what makes "blocks in blocks" work.
// Every block carries a stable `attrs.id`, so other notes can embed a single block.
import type { WorkspaceRefType } from "../workspace";

export const noteSchemaVersion = 1;
export const maxNoteDepth = 64;
export const maxNoteRefs = 500;
export const maxNoteImages = 200;

/** Every node and mark the editor understands. A stored note may use only these. */
export const noteNodeTypes = new Set([
  "doc", "text", "paragraph", "heading", "blockquote", "codeBlock", "hardBreak", "horizontalRule",
  "bulletList", "orderedList", "listItem", "taskList", "taskItem",
  "details", "detailsSummary", "detailsContent", "callout", "columns", "column",
  "mermaid", "excalidraw", "embed", "noteImage",
]);
export const calloutVariants = ["note", "tip", "warning", "info"] as const;
export const noteMarkTypes = new Set(["bold", "italic", "strike", "underline", "code", "highlight", "link"]);

export type NoteNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: NoteNode[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
};
export type NoteDocument = { schemaVersion: typeof noteSchemaVersion; doc: NoteNode };
export type NoteRef = { targetItemId: string; targetBlockId: string | null; refType: WorkspaceRefType };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sha256 = /^[0-9a-f]{64}$/;
const blockId = /^[A-Za-z0-9_-]{1,64}$/;
const noteLink = /^\/admin\/notes\/([0-9a-f-]{36})(?:#block-([A-Za-z0-9_-]{1,64}))?$/i;
// Blocks whose text should be separated from the next block's in search text.
const textBlocks = new Set(["paragraph", "heading", "codeBlock", "detailsSummary", "taskItem", "listItem"]);

export function emptyNote(): NoteDocument {
  return { schemaVersion: noteSchemaVersion, doc: { type: "doc", content: [{ type: "paragraph" }] } };
}

function visit(node: NoteNode, callback: (node: NoteNode) => void, depth = 0) {
  if (depth > maxNoteDepth) throw new Error("The note is nested too deeply.");
  callback(node);
  for (const child of node.content ?? []) visit(child, callback, depth + 1);
}

/** Finds the block with `attrs.id === id`, for block embeds. */
export function findBlock(node: NoteNode, id: string): NoteNode | undefined {
  if (node.attrs?.id === id) return node;
  for (const child of node.content ?? []) {
    const found = findBlock(child, id);
    if (found) return found;
  }
}

/** Plain text, references to other items, and image hashes, derived from the document. */
export function analyzeNote(doc: NoteNode) {
  const parts: string[] = [];
  const refs = new Map<string, NoteRef>();
  const assets = new Set<string>();
  const addRef = (targetItemId: unknown, targetBlockId: unknown, refType: WorkspaceRefType) => {
    if (typeof targetItemId !== "string" || !uuid.test(targetItemId)) return;
    const block = typeof targetBlockId === "string" && blockId.test(targetBlockId) ? targetBlockId : null;
    const id = targetItemId.toLowerCase();
    refs.set(`${id}|${block}|${refType}`, { targetItemId: id, targetBlockId: block, refType });
  };

  visit(doc, (node) => {
    const attrs = node.attrs ?? {};
    if (node.text) parts.push(node.text);
    if (textBlocks.has(node.type)) parts.push("\n");
    switch (node.type) {
      case "mermaid":
        if (typeof attrs.source === "string") parts.push(attrs.source, "\n");
        break;
      case "excalidraw":
        addRef(attrs.itemId, null, "embed_canvas");
        break;
      case "embed":
        addRef(attrs.itemId, attrs.blockId, attrs.kind === "canvas" ? "embed_canvas" : attrs.blockId ? "embed_block" : "embed_note");
        break;
      case "noteImage":
        if (typeof attrs.sha256 === "string" && sha256.test(attrs.sha256)) assets.add(attrs.sha256);
        if (typeof attrs.alt === "string" && attrs.alt) parts.push(attrs.alt, "\n");
        break;
    }
    for (const mark of node.marks ?? []) {
      const match = mark.type === "link" && typeof mark.attrs?.href === "string" ? noteLink.exec(mark.attrs.href) : null;
      if (match) addRef(match[1], match[2], "link");
    }
  });

  const searchText = parts.join("").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim().slice(0, 50_000);
  return { searchText, refs: [...refs.values()], assets: [...assets] };
}
