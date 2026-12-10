import "server-only";
import { unified } from "unified";
import remarkParse from "remark-parse";

const markdown = unified().use(remarkParse);

export function workHighlights(body: string) {
  const blocks = markdown.parse(body).children;
  const items = blocks.flatMap((block) => block.type === "list" ? block.children : []).slice(0, 4);
  const definitions = blocks.filter((block) => block.type === "definition");
  const excerpt = (nodes: typeof items | typeof definitions) => nodes.map(({ position }) =>
    body.slice(position?.start.offset ?? 0, position?.end.offset ?? 0),
  ).join("\n");

  return items.length ? [excerpt(items), excerpt(definitions)].filter(Boolean).join("\n\n") : "";
}
