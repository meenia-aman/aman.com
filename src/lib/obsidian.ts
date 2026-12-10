import { decompressFromBase64 } from "lz-string";
import { parseDocument } from "yaml";
import { unified } from "unified";
import remarkParse from "remark-parse";
import { maxSceneBytes } from "./article-media";

const parser = unified().use(remarkParse);
const frontmatter = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m;
const drawingFence = /^\s*`{3,}(json|compressed-json)\s*\r?\n([\s\S]*?)^\s*`{3,}[ \t]*$/gm;
const wikiPattern = /(!?)\[\[([^\]\r\n|]+)(?:\|([^\]\r\n]+))?\]\]/g;

export function isObsidianDrawing(value: string) {
  return /^excalidraw-plugin:/m.test(value) || /^#{1,3}\s+Excalidraw Data\s*$/m.test(value) ||
    (/^#{1,3}\s+Drawing\s*$/m.test(value) && /^(?:%%|```compressed-json)/m.test(value));
}

export function looksLikeDrawing(value: string) {
  return isObsidianDrawing(value) || /^\s*\{[\s\S]{0,500}"type"\s*:\s*"(?:excalidraw|excalidraw\/clipboard)"/.test(value);
}

export function drawingJson(value: string) {
  if (new Blob([value]).size > maxSceneBytes) throw new Error("Keep the editable drawing under 2 MB.");
  const drawingBlock = isObsidianDrawing(value)
    ? [...value.matchAll(drawingFence)].find((block) => block[1] === "compressed-json" || /"elements"\s*:/.test(block[2]))
    : undefined;
  const source = drawingBlock?.[1] === "compressed-json"
    ? decompressFromBase64(drawingBlock[2].replace(/\s+/g, ""))
    : drawingBlock?.[2] ?? value;
  if (!source || new Blob([source]).size > maxSceneBytes) throw new Error("Keep the editable drawing under 2 MB.");
  const document = JSON.parse(source);
  if (!Array.isArray(document?.elements) || !document.elements.length || document.elements.length > 1500) {
    throw new Error("Use an Excalidraw drawing with between 1 and 1,500 elements.");
  }
  const expected = document.elements.some((element: { type?: string; isDeleted?: boolean }) => typeof element?.type === "string" && !element.isDeleted);
  if (!expected) throw new Error("The drawing has no visible elements.");
  if (document.type !== "excalidraw" && document.type !== "excalidraw/clipboard" && !drawingBlock) throw new Error("Choose an Excalidraw drawing.");
  return JSON.stringify({ ...document, type: "excalidraw", version: document.version || 2 });
}

export function importNote(source: string) {
  if (source.length > 180_000) throw new Error("Use a Markdown note under 180,000 characters.");
  if (looksLikeDrawing(source)) throw new Error("Open Draw diagram to import an Excalidraw drawing.");
  const match = frontmatter.exec(source);
  const body = (match?.index === 0 ? source.slice(match[0].length) : source).trim();
  const metadata = match?.index === 0 ? parseDocument(match[1], { schema: "core" }) : undefined;
  if (metadata?.errors.length) throw new Error("The note’s YAML frontmatter could not be read.");
  const fields = metadata?.toJS({ maxAliasCount: 20 }) as Record<string, unknown> | undefined;
  const titleHeading = parser.parse(body).children[0];
  const heading = titleHeading?.type === "heading" && titleHeading.depth === 1 ? /^#\s+(.+?)\s*#*$/m.exec(body) : null;
  const scalar = (value: unknown) => typeof value === "string" ? value.trim() : undefined;
  const list = (value: unknown, delimiter: string) => Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string").join(delimiter)
    : scalar(value);
  const title = scalar(fields?.title) || heading?.[1];
  const date = scalar(fields?.date) || scalar(fields?.publishedAt);
  return {
    title,
    summary: scalar(fields?.summary) || scalar(fields?.description),
    articleCategory: scalar(fields?.category),
    contentDate: date?.match(/^\d{4}-\d{2}-\d{2}/)?.[0],
    tags: list(fields?.tags, ", "),
    technologies: list(fields?.technologies, ", "),
    takeaways: list(fields?.takeaways, "\n"),
    body: heading?.index === 0 && heading[1] === title ? body.slice(heading[0].length).trimStart() : body,
  };
}

type WikiReference = { markup: string; target: string; label: string; embed: boolean; offset: number };

function wikiReferences(source: string): WikiReference[] {
  if (!source.includes("[[")) return [];
  const excluded: Array<[number, number]> = [];
  function visit(node: ReturnType<typeof parser.parse> | import("mdast").RootContent) {
    if ((node.type === "code" || node.type === "inlineCode") && node.position?.start.offset !== undefined && node.position.end.offset !== undefined) {
      excluded.push([node.position.start.offset, node.position.end.offset]);
      return;
    }
    if ("children" in node) for (const child of node.children) visit(child);
  }
  visit(parser.parse(source));
  return [...source.matchAll(wikiPattern)].flatMap((match) => {
    const offset = match.index;
    if (source[offset - 1] === "\\" || excluded.some(([start, end]) => offset >= start && offset < end)) return [];
    return [{ markup: match[0], target: match[2].trim(), label: match[3]?.trim() || match[2].trim(), embed: Boolean(match[1]), offset }];
  });
}

export function vaultEmbeds(source: string) {
  return [...new Map(wikiReferences(source).filter((reference) => reference.embed).map((reference) => [reference.markup, reference])).values()];
}

function substitute(source: string, transform: (reference: WikiReference) => string) {
  let output = source;
  for (const reference of wikiReferences(source).reverse()) {
    output = output.slice(0, reference.offset) + transform(reference) + output.slice(reference.offset + reference.markup.length);
  }
  return output;
}

export function resolveVaultEmbed(source: string, markup: string, figure: string) {
  return substitute(source, (reference) => reference.embed && reference.markup === markup ? figure : reference.markup);
}

export function portableMarkdown(source: string) {
  return substitute(source, (reference) => {
    const label = reference.label.replace(/[\\`*_{}\[\]<>]/g, "\\$&");
    return reference.embed ? `_Attachment: ${label}_` : label;
  });
}
