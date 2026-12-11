import type { AnyExtension, JSONContent } from "@tiptap/core";
import { DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import { Highlight } from "@tiptap/extension-highlight";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { UniqueID } from "@tiptap/extension-unique-id";
import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import { StarterKit } from "@tiptap/starter-kit";
import type { ComponentType } from "react";
import { Callout, Column, Columns, Embed, Excalidraw, Mermaid, NoteImage, Toggle } from "./nodes";
import { SlashCommand, type SlashAction } from "./slash-menu";
import type { Editor, Range } from "@tiptap/core";

// Every block gets a stable id so other notes can embed it.
const blockTypes = [
  "paragraph", "heading", "blockquote", "codeBlock", "bulletList", "orderedList", "listItem", "taskList", "taskItem",
  "details", "callout", "columns", "column", "mermaid", "excalidraw", "embed", "noteImage", "horizontalRule",
];

type Options = {
  depth?: number;
  editable?: boolean;
  onAction?: (action: SlashAction, editor: Editor, range: Range) => void;
  renderNote?: ComponentType<{ doc: JSONContent; depth: number }>;
};

export function noteExtensions({ depth = 0, editable = true, onAction, renderNote }: Options = {}): AnyExtension[] {
  return [
    StarterKit.configure({
      link: { openOnClick: !editable, autolink: true, defaultProtocol: "https", HTMLAttributes: { rel: "noopener noreferrer" } },
      heading: { levels: [1, 2, 3] },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Highlight,
    Toggle.configure({ persist: true, HTMLAttributes: { class: "note-toggle" } }),
    DetailsSummary,
    DetailsContent,
    Callout,
    Columns,
    Column,
    Mermaid,
    Excalidraw,
    Embed.configure({ depth, renderNote }),
    NoteImage,
    UniqueID.configure({ types: blockTypes }),
    Markdown,
    ...(editable ? [
      Placeholder.configure({
        includeChildren: true,
        placeholder: ({ node }) => node.type.name === "heading" ? "Heading" : node.type.name === "detailsSummary" ? "Toggle title" : "Type / for blocks",
      }),
      SlashCommand.configure({ onAction }),
    ] : []),
  ];
}
