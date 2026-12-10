import { mergeAttributes, Node, type JSONContent } from "@tiptap/core";
import { Details } from "@tiptap/extension-details";
import { ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import type { ComponentType } from "react";
import { CalloutView, EmbedView, ExcalidrawView, ImageView, MermaidView } from "./node-views";

export const calloutVariants = ["note", "tip", "warning", "info"] as const;
export type CalloutVariant = (typeof calloutVariants)[number];

// Inputs inside atom node views (Mermaid source, image alt text) handle their own events.
const stopInputEvents = ({ event }: { event: Event }) => event.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(event.target.tagName);
const view = (component: ComponentType<ReactNodeViewProps>) => ReactNodeViewRenderer(component, { stopEvent: stopInputEvents });

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    noteBlocks: {
      setCallout: (variant?: CalloutVariant) => ReturnType;
      setColumns: (count: 2 | 3) => ReturnType;
      insertMermaid: () => ReturnType;
      insertExcalidraw: (itemId: string) => ReturnType;
      insertEmbed: (attrs: { itemId: string; blockId: string | null; kind: string }) => ReturnType;
      insertNoteImage: (attrs: { sha256: string; alt: string; width: number | null; height: number | null }) => ReturnType;
    };
  }
}

/** A highlighted box that holds any blocks, including other callouts. */
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      variant: {
        default: "note",
        parseHTML: (element) => calloutVariants.find((variant) => variant === element.getAttribute("data-callout")) ?? "note",
        renderHTML: (attrs) => ({ "data-callout": attrs.variant }),
      },
    };
  },
  parseHTML: () => [{ tag: "aside[data-callout]" }],
  renderHTML: ({ HTMLAttributes }) => ["aside", mergeAttributes(HTMLAttributes, { class: "note-callout" }), 0],
  addNodeView: () => view(CalloutView),
  addCommands() {
    return {
      setCallout: (variant = "note") => ({ commands }) => commands.wrapIn(this.name, { variant }),
    };
  },
  renderMarkdown: (node: JSONContent, h) => h.wrapInBlock("> ", `[!${node.attrs?.variant ?? "note"}]\n${h.renderChildren(node.content ?? [], "\n\n")}`),
});

export const Column = Node.create({
  name: "column",
  content: "block+",
  isolating: true,
  parseHTML: () => [{ tag: "div[data-column]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-column": "", class: "note-column" }), 0],
  renderMarkdown: (node: JSONContent, h) => h.renderChildren(node.content ?? [], "\n\n"),
});

/** Two or three side-by-side columns, each holding any blocks. */
export const Columns = Node.create({
  name: "columns",
  group: "block",
  content: "column{2,3}",
  defining: true,
  parseHTML: () => [{ tag: "div[data-columns]" }],
  renderHTML: ({ HTMLAttributes, node }) => ["div", mergeAttributes(HTMLAttributes, { "data-columns": node.childCount, class: "note-columns" }), 0],
  addCommands() {
    return {
      setColumns: (count) => ({ commands }) => commands.insertContent({
        type: this.name,
        content: Array.from({ length: count }, () => ({ type: "column", content: [{ type: "paragraph" }] })),
      }),
    };
  },
  renderMarkdown: (node: JSONContent, h) => h.renderChildren(node.content ?? [], "\n\n"),
});

/** A Mermaid diagram written as text and previewed as it renders on the site. */
export const Mermaid = Node.create({
  name: "mermaid",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({ source: { default: "" } }),
  parseHTML: () => [{ tag: "div[data-mermaid]", getAttrs: (element) => ({ source: element.textContent ?? "" }) }],
  renderHTML: ({ HTMLAttributes, node }) => ["div", mergeAttributes(HTMLAttributes, { "data-mermaid": "" }), node.attrs.source],
  addNodeView: () => view(MermaidView),
  addCommands() {
    return { insertMermaid: () => ({ commands }) => commands.insertContent({ type: this.name }) };
  },
  renderMarkdown: (node: JSONContent) => `\`\`\`mermaid\n${node.attrs?.source ?? ""}\n\`\`\``,
});

/** A workspace canvas shown inside the note. Editing it updates the canvas item itself. */
export const Excalidraw = Node.create({
  name: "excalidraw",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({ itemId: { default: null } }),
  parseHTML: () => [{ tag: "div[data-excalidraw]", getAttrs: (element) => ({ itemId: element.getAttribute("data-excalidraw") }) }],
  renderHTML: ({ HTMLAttributes, node }) => ["div", mergeAttributes(HTMLAttributes, { "data-excalidraw": node.attrs.itemId })],
  addNodeView: () => view(ExcalidrawView),
  addCommands() {
    return { insertExcalidraw: (itemId) => ({ commands }) => commands.insertContent({ type: this.name, attrs: { itemId } }) };
  },
  renderMarkdown: (node: JSONContent) => `[Canvas](/admin/notes/${node.attrs?.itemId})`,
});

/**
 * A read-only copy of another note, one of its blocks, a canvas, or a file. It updates when the
 * source changes. Embeds inside embeds show as links, so notes that embed each other stay finite.
 */
export const Embed = Node.create<{ depth: number; renderNote?: ComponentType<{ doc: JSONContent; depth: number }> }>({
  name: "embed",
  group: "block",
  atom: true,
  draggable: true,
  addOptions: () => ({ depth: 0, renderNote: undefined }),
  addAttributes: () => ({ itemId: { default: null }, blockId: { default: null }, kind: { default: "note" } }),
  parseHTML: () => [{ tag: "div[data-embed]", getAttrs: (element) => ({ itemId: element.getAttribute("data-embed"), blockId: element.getAttribute("data-block") }) }],
  renderHTML: ({ HTMLAttributes, node }) => ["div", mergeAttributes(HTMLAttributes, { "data-embed": node.attrs.itemId, "data-block": node.attrs.blockId })],
  addNodeView: () => view(EmbedView),
  addCommands() {
    return { insertEmbed: (attrs) => ({ commands }) => commands.insertContent({ type: this.name, attrs }) };
  },
  renderMarkdown: (node: JSONContent) => `> Embedded: [${node.attrs?.blockId ? "block" : node.attrs?.kind ?? "note"}](/admin/notes/${node.attrs?.itemId}${node.attrs?.blockId ? `#block-${node.attrs.blockId}` : ""})`,
});

/** An image stored once in R2 by SHA-256. */
export const NoteImage = Node.create({
  name: "noteImage",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({ sha256: { default: null }, alt: { default: "" }, width: { default: null }, height: { default: null } }),
  parseHTML: () => [{ tag: "img[data-sha256]", getAttrs: (element) => ({ sha256: element.getAttribute("data-sha256"), alt: element.getAttribute("alt") ?? "" }) }],
  renderHTML: ({ HTMLAttributes, node }) => ["img", mergeAttributes(HTMLAttributes, {
    "data-sha256": node.attrs.sha256, alt: node.attrs.alt, src: `/api/admin/workspace/assets/${node.attrs.sha256}`,
  })],
  addNodeView: () => view(ImageView),
  addCommands() {
    return { insertNoteImage: (attrs) => ({ commands }) => commands.insertContent({ type: this.name, attrs }) };
  },
  renderMarkdown: (node: JSONContent) => `![${String(node.attrs?.alt ?? "").replace(/[[\]]/g, "")}](/api/admin/workspace/assets/${node.attrs?.sha256})`,
});

/** Toggle blocks, exported to Markdown as HTML details. */
export const Toggle = Details.extend({
  renderMarkdown: (node: JSONContent, h) => {
    const [summary, content] = node.content ?? [];
    return `<details>\n<summary>${h.renderChildren(summary?.content ?? [])}</summary>\n\n${h.renderChildren(content?.content ?? [], "\n\n")}\n\n</details>`;
  },
});
