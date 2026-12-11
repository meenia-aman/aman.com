// Converts Markdown into a workspace note document, for notes created outside the editor
// (the agent CLI). The editor imports Markdown itself through TipTap.
import type { BlockContent, DefinitionContent, PhrasingContent, Root, RootContent } from "mdast";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { calloutVariants, noteSchemaVersion, type NoteDocument, type NoteNode } from "./document";

type Mark = NonNullable<NoteNode["marks"]>[number];
/** Turns an image reference into a block (usually a `noteImage` or `excalidraw` node), or null to keep its alt text. */
export type ImageResolver = (url: string, alt: string) => NoteNode | null;

const parser = unified().use(remarkParse).use(remarkGfm);
const calloutMarker = /^\[!(\w+)\][+-]?[ \t]*/;

function phrasing(nodes: PhrasingContent[], marks: Mark[] = []): NoteNode[] {
  return nodes.flatMap((node): NoteNode[] => {
    switch (node.type) {
      case "text": return node.value ? [{ type: "text", text: node.value, ...(marks.length ? { marks } : {}) }] : [];
      case "strong": return phrasing(node.children, [...marks, { type: "bold" }]);
      case "emphasis": return phrasing(node.children, [...marks, { type: "italic" }]);
      case "delete": return phrasing(node.children, [...marks, { type: "strike" }]);
      // Code excludes other marks in the editor.
      case "inlineCode": return node.value ? [{ type: "text", text: node.value, marks: [{ type: "code" }] }] : [];
      case "link": return phrasing(node.children, [...marks.filter((mark) => mark.type !== "link"), { type: "link", attrs: { href: node.url } }]);
      case "break": return [{ type: "hardBreak" }];
      case "image": return node.alt ? [{ type: "text", text: node.alt, ...(marks.length ? { marks } : {}) }] : [];
      case "html": return node.value ? [{ type: "text", text: node.value, ...(marks.length ? { marks } : {}) }] : [];
      default: return "children" in node ? phrasing(node.children as PhrasingContent[], marks) : [];
    }
  });
}

const paragraph = (content: NoteNode[]): NoteNode => content.length ? { type: "paragraph", content } : { type: "paragraph" };

function listItems(node: Extract<RootContent, { type: "list" }>, source: string, images: ImageResolver): NoteNode {
  const task = node.children.some((item) => typeof item.checked === "boolean");
  const items = node.children.map((item): NoteNode => {
    const content = item.children.flatMap((child) => block(child, source, images));
    // List items start with a paragraph in the editor's schema.
    if (content[0]?.type !== "paragraph") content.unshift(paragraph([]));
    return task ? { type: "taskItem", attrs: { checked: Boolean(item.checked) }, content } : { type: "listItem", content };
  });
  if (task) return { type: "taskList", content: items };
  return node.ordered ? { type: "orderedList", attrs: { start: node.start ?? 1 }, content: items } : { type: "bulletList", content: items };
}

function block(node: RootContent | BlockContent | DefinitionContent, source: string, images: ImageResolver): NoteNode[] {
  switch (node.type) {
    case "paragraph": {
      // Images become blocks after the paragraph's text. Unresolved images keep their alt text.
      const resolved = new Map(node.children.flatMap((child) => child.type === "image" ? [[child, images(child.url, child.alt ?? "")] as const] : []));
      const text = phrasing(node.children.filter((child) => child.type !== "image" || !resolved.get(child)));
      const blocks = [...resolved.values()].filter((value) => value !== null);
      return [...(text.length ? [paragraph(text)] : []), ...blocks];
    }
    case "heading": return [{ type: "heading", attrs: { level: Math.min(node.depth, 3) }, ...(node.children.length ? { content: phrasing(node.children) } : {}) }];
    case "thematicBreak": return [{ type: "horizontalRule" }];
    case "code": {
      if (node.lang?.toLowerCase() === "mermaid") return [{ type: "mermaid", attrs: { source: node.value } }];
      return [{ type: "codeBlock", attrs: { language: node.lang ?? null }, ...(node.value ? { content: [{ type: "text", text: node.value }] } : {}) }];
    }
    case "blockquote": {
      const [first, ...rest] = node.children;
      const head = first?.type === "paragraph" && first.children[0]?.type === "text" ? calloutMarker.exec(first.children[0].value) : null;
      if (head && first.type === "paragraph" && first.children[0].type === "text") {
        // Obsidian callout: > [!tip] Title
        const variant = calloutVariants.find((name) => name === head[1].toLowerCase()) ?? "note";
        // The text after the marker, up to the end of the line, is the callout's title.
        const remainder = first.children[0].value.slice(head[0].length);
        const lineEnd = remainder.indexOf("\n");
        const title = (lineEnd < 0 ? remainder : remainder.slice(0, lineEnd)).trim();
        const firstText = lineEnd < 0 ? "" : remainder.slice(lineEnd + 1);
        // A title that shares its line with more inline content stays part of the first paragraph.
        const hasTitle = Boolean(title) && (lineEnd >= 0 || first.children.length === 1);
        const titleBlock = hasTitle ? [paragraph([{ type: "text", text: title, marks: [{ type: "bold" }] }])] : [];
        const firstValue = lineEnd >= 0 ? firstText : hasTitle ? "" : remainder;
        const children = [{ ...first, children: [{ ...first.children[0], value: firstValue }, ...first.children.slice(1)] }, ...rest];
        const content = [...titleBlock, ...children.flatMap((child) => block(child, source, images))].filter((child) => child.type !== "paragraph" || child.content?.length);
        return [{ type: "callout", attrs: { variant }, content: content.length ? content : [paragraph([])] }];
      }
      const content = node.children.flatMap((child) => block(child, source, images));
      return [{ type: "blockquote", content: content.length ? content : [paragraph([])] }];
    }
    case "list": return [listItems(node, source, images)];
    case "table": {
      // Notes have no table block, so the table keeps its Markdown source in a code block.
      const text = node.position ? source.slice(node.position.start.offset, node.position.end.offset) : "";
      return text ? [{ type: "codeBlock", attrs: { language: "markdown" }, content: [{ type: "text", text }] }] : [];
    }
    case "html": return node.value.trim() ? [paragraph([{ type: "text", text: node.value }])] : [];
    default: return [];
  }
}

/** A note document for `markdown`. YAML frontmatter should be removed first. */
export function markdownToNote(markdown: string, images: ImageResolver = () => null): NoteDocument {
  const tree = parser.parse(markdown) as Root;
  const content = tree.children.flatMap((node) => block(node, markdown, images));
  return { schemaVersion: noteSchemaVersion, doc: { type: "doc", content: content.length ? content : [paragraph([])] } };
}

/** Every image URL in the Markdown, so the caller can upload local files before converting. */
export function markdownImageUrls(markdown: string) {
  const urls = new Set<string>();
  const visit = (node: Root | RootContent) => {
    if (node.type === "image") urls.add(node.url);
    if ("children" in node) node.children.forEach(visit);
  };
  visit(parser.parse(markdown) as Root);
  return [...urls];
}
