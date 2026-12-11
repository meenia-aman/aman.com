// Compiles a stored workspace note into Markdown for the public site.
//
// The output only uses Markdown the public renderer supports (GFM, Mermaid fences, `/media/<id>`
// figures). Raw HTML is skipped there, so toggles and callouts become plain Markdown. Anything
// that points into the private workspace goes through `resolve`, so the caller decides what
// becomes public: unresolved canvases, images, and embeds are dropped and links lose their URL.
import type { NoteNode } from "./document";

export type MarkdownResolver = {
  /** Markdown for an image stored as workspace/assets/<sha256>, or null to drop it. */
  image: (sha256: string, alt: string) => string | null;
  /** Markdown for a canvas, usually a figure of its preview, or null to drop it. */
  canvas: (itemId: string) => string | null;
  /** The blocks to inline for an embedded note or block, a Markdown string for other items, or null to drop it. */
  embed: (itemId: string, blockId: string | null, kind: string) => NoteNode[] | string | null;
  /** The public URL for a link, or null to keep only its text. */
  link: (href: string) => string | null;
};

const calloutLabels: Record<string, string> = { note: "Note", tip: "Tip", warning: "Warning", info: "Info" };
// Embeds inside embeds are inlined this many levels deep, so notes that embed each other stay finite.
const maxEmbedDepth = 3;

function escapeText(text: string) {
  return text.replace(/[\\`*_[\]<>~|]/g, "\\$&").replace(/^([#+-])(?=\s)/gm, "\\$1").replace(/^(\d+)([.)])(?=\s)/gm, "$1\\$2");
}

function fence(text: string, info = "") {
  const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map((match) => match[0].length));
  const ticks = "`".repeat(longest + 1);
  return `${ticks}${info}\n${text}\n${ticks}`;
}

function indent(text: string, prefix: string, first = prefix) {
  return text.split("\n").map((line, index) => (index === 0 ? first : line ? prefix : prefix.trimEnd()) + line).join("\n");
}

function inline(nodes: NoteNode[] | undefined, resolve: MarkdownResolver): string {
  return (nodes ?? []).map((node) => {
    if (node.type === "hardBreak") return "\\\n";
    if (node.type !== "text" || !node.text) return "";
    const marks = node.marks ?? [];
    if (marks.some((mark) => mark.type === "code")) {
      const longest = Math.max(0, ...[...node.text.matchAll(/`+/g)].map((match) => match[0].length));
      const ticks = "`".repeat(longest + 1);
      const padded = node.text.startsWith("`") || node.text.endsWith("`") ? ` ${node.text} ` : node.text;
      return `${ticks}${padded}${ticks}`;
    }
    // Emphasis can't start or end with whitespace, so it wraps the trimmed text.
    const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(node.text)!;
    if (!core) return node.text;
    let text = escapeText(core);
    for (const mark of marks) {
      if (mark.type === "bold") text = `**${text}**`;
      else if (mark.type === "italic") text = `_${text}_`;
      else if (mark.type === "strike") text = `~~${text}~~`;
    }
    const link = marks.find((mark) => mark.type === "link");
    const href = typeof link?.attrs?.href === "string" ? resolve.link(link.attrs.href) : null;
    if (href) text = /[\s()<>]/.test(href) ? `[${text}](<${href.replace(/[<>\s]/g, encodeURIComponent)}>)` : `[${text}](${href})`;
    return lead + text + trail;
  }).join("");
}

function textOf(node: NoteNode): string {
  return node.text ?? (node.content ?? []).map(textOf).join("");
}

const listTypes = new Set(["bulletList", "orderedList", "taskList"]);

/** One list item. Continuation lines are indented to the list marker's width, not past a task checkbox. */
function listItem(node: NoteNode, marker: string, resolve: MarkdownResolver, depth: number, width = marker.length) {
  const children = (node.content ?? []).map((child) => ({ child, text: block(child, resolve, depth) })).filter(({ text }) => text.trim());
  // A nested list directly after the text keeps the list tight.
  const body = children.map(({ child, text }, index) => (index === 0 ? "" : listTypes.has(child.type) ? "\n" : "\n\n") + text).join("");
  return indent(body, " ".repeat(width), marker);
}

function block(node: NoteNode, resolve: MarkdownResolver, depth: number): string {
  const attrs = node.attrs ?? {};
  switch (node.type) {
    case "paragraph": return inline(node.content, resolve);
    case "heading": return `${"#".repeat(Math.min(Math.max(Number(attrs.level) || 1, 1), 3))} ${inline(node.content, resolve)}`;
    case "blockquote": return indent(blocks(node.content, resolve, depth), "> ");
    case "codeBlock": return fence(textOf(node), typeof attrs.language === "string" ? attrs.language.replace(/[`\s]/g, "") : "");
    case "horizontalRule": return "---";
    case "bulletList": return (node.content ?? []).map((item) => listItem(item, "- ", resolve, depth)).join("\n");
    case "orderedList": {
      const start = Number(attrs.start) || 1;
      return (node.content ?? []).map((item, index) => listItem(item, `${start + index}. `, resolve, depth)).join("\n");
    }
    case "taskList": return (node.content ?? []).map((item) => listItem(item, item.attrs?.checked ? "- [x] " : "- [ ] ", resolve, depth, 2)).join("\n");
    case "details": {
      const [summary, content] = node.content ?? [];
      const title = inline(summary?.content, resolve);
      return [title && `**${title}**`, blocks(content?.content, resolve, depth)].filter(Boolean).join("\n\n");
    }
    case "callout": {
      // A callout that starts with a bold line already has a title; others get their variant as one.
      const [first] = node.content ?? [];
      const titled = first?.type === "paragraph" && Boolean(first.content?.length) && first.content!.every((child) => child.type === "text" && child.marks?.some((mark) => mark.type === "bold"));
      const label = titled ? "" : `**${calloutLabels[String(attrs.variant)] ?? "Note"}**`;
      return indent([label, blocks(node.content, resolve, depth)].filter(Boolean).join("\n\n"), "> ");
    }
    case "columns":
    case "column":
      return blocks(node.content, resolve, depth);
    case "mermaid": return typeof attrs.source === "string" && attrs.source.trim() ? fence(attrs.source.trim(), "mermaid") : "";
    case "excalidraw": return typeof attrs.itemId === "string" ? resolve.canvas(attrs.itemId) ?? "" : "";
    case "noteImage": return typeof attrs.sha256 === "string" ? resolve.image(attrs.sha256, String(attrs.alt ?? "")) ?? "" : "";
    case "embed": {
      if (typeof attrs.itemId !== "string") return "";
      const kind = String(attrs.kind ?? "note");
      if (kind === "canvas") return resolve.canvas(attrs.itemId) ?? "";
      const embedded = depth < maxEmbedDepth ? resolve.embed(attrs.itemId, typeof attrs.blockId === "string" ? attrs.blockId : null, kind) : null;
      return typeof embedded === "string" ? embedded : embedded ? blocks(embedded, resolve, depth + 1) : "";
    }
    default: return blocks(node.content, resolve, depth);
  }
}

function blocks(nodes: NoteNode[] | undefined, resolve: MarkdownResolver, depth: number): string {
  return (nodes ?? []).map((node) => block(node, resolve, depth)).filter((text) => text.trim()).join("\n\n");
}

/** Markdown for a note document. */
export function noteToMarkdown(doc: NoteNode, resolve: MarkdownResolver) {
  return `${blocks(doc.content, resolve, 0).replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

/** The first paragraph's text, for an entry summary. */
export function noteSummary(doc: NoteNode, maxLength = 300) {
  let found = "";
  const visit = (node: NoteNode) => {
    if (found) return;
    if (node.type === "paragraph") found = textOf(node).replace(/\s+/g, " ").trim();
    else (node.content ?? []).forEach(visit);
  };
  visit(doc);
  return found.length > maxLength ? `${found.slice(0, maxLength - 1).replace(/\s+\S*$/, "")}…` : found;
}

/** Every image (hash and alt text), canvas id, and embedded item the note uses, so the caller can resolve them first. */
export function noteDependencies(doc: NoteNode) {
  const images = new Map<string, string>();
  const canvases = new Set<string>();
  const embeds: { itemId: string; blockId: string | null; kind: string }[] = [];
  const visit = (node: NoteNode) => {
    const attrs = node.attrs ?? {};
    if (node.type === "noteImage" && typeof attrs.sha256 === "string" && !images.has(attrs.sha256)) images.set(attrs.sha256, String(attrs.alt ?? ""));
    if (node.type === "excalidraw" && typeof attrs.itemId === "string") canvases.add(attrs.itemId);
    if (node.type === "embed" && typeof attrs.itemId === "string") {
      if (attrs.kind === "canvas") canvases.add(attrs.itemId);
      else embeds.push({ itemId: attrs.itemId, blockId: typeof attrs.blockId === "string" ? attrs.blockId : null, kind: String(attrs.kind ?? "note") });
    }
    (node.content ?? []).forEach(visit);
  };
  visit(doc);
  return { images: [...images], canvases: [...canvases], embeds };
}
