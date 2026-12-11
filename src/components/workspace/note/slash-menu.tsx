"use client";

import { computePosition, flip, offset, shift } from "@floating-ui/dom";
import { Extension, type Editor, type Range } from "@tiptap/core";
import { ReactRenderer } from "@tiptap/react";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import {
  ChevronRight, Code2, Columns2, Columns3, FileText, FileUp, Heading1, Heading2, Heading3, Image as ImageIcon, Link2, List, ListChecks,
  ListOrdered, Minus, PenTool, Pilcrow, Quote, StickyNote, Workflow, type LucideIcon,
} from "lucide-react";

export type SlashAction =
  | "paragraph" | "heading1" | "heading2" | "heading3" | "bulletList" | "orderedList" | "taskList" | "toggle" | "callout"
  | "quote" | "columns2" | "columns3" | "codeBlock" | "mermaid" | "newCanvas" | "importCanvas" | "existingCanvas" | "embed" | "linkNote" | "image" | "divider";

type SlashItem = { action: SlashAction; title: string; hint: string; keywords: string; icon: LucideIcon };

export const slashItems: SlashItem[] = [
  { action: "paragraph", title: "Text", hint: "Plain paragraph", keywords: "text paragraph p", icon: Pilcrow },
  { action: "heading1", title: "Heading 1", hint: "Large section heading", keywords: "h1 title", icon: Heading1 },
  { action: "heading2", title: "Heading 2", hint: "Medium heading", keywords: "h2 subtitle", icon: Heading2 },
  { action: "heading3", title: "Heading 3", hint: "Small heading", keywords: "h3", icon: Heading3 },
  { action: "bulletList", title: "Bulleted list", hint: "Nest with Tab", keywords: "ul bullet unordered -", icon: List },
  { action: "orderedList", title: "Numbered list", hint: "Nest with Tab", keywords: "ol ordered number 1.", icon: ListOrdered },
  { action: "taskList", title: "To-do list", hint: "Checkboxes, nestable", keywords: "todo task checkbox [] check", icon: ListChecks },
  { action: "toggle", title: "Toggle", hint: "Collapsible blocks", keywords: "toggle details collapse fold", icon: ChevronRight },
  { action: "callout", title: "Callout", hint: "Highlighted box for any blocks", keywords: "callout note tip warning info aside", icon: StickyNote },
  { action: "quote", title: "Quote", hint: "Block quote", keywords: "quote blockquote >", icon: Quote },
  { action: "columns2", title: "Two columns", hint: "Side-by-side blocks", keywords: "columns layout grid split", icon: Columns2 },
  { action: "columns3", title: "Three columns", hint: "Side-by-side blocks", keywords: "columns layout grid", icon: Columns3 },
  { action: "codeBlock", title: "Code", hint: "Code block, ``` with a language", keywords: "code snippet pre ```", icon: Code2 },
  { action: "mermaid", title: "Mermaid diagram", hint: "Diagram from text", keywords: "mermaid diagram flowchart sequence chart", icon: Workflow },
  { action: "newCanvas", title: "Excalidraw drawing", hint: "New canvas inside this note", keywords: "excalidraw draw canvas sketch diagram", icon: PenTool },
  { action: "importCanvas", title: "Import Excalidraw", hint: ".excalidraw, Obsidian drawing, or PNG/SVG with scene", keywords: "excalidraw import upload drawing obsidian file", icon: FileUp },
  { action: "existingCanvas", title: "Existing canvas", hint: "Show a workspace canvas", keywords: "excalidraw canvas existing", icon: PenTool },
  { action: "embed", title: "Embed note or block", hint: "Live copy from another note", keywords: "embed transclude block reference include", icon: FileText },
  { action: "linkNote", title: "Link to note", hint: "Inline link, shows in backlinks", keywords: "link mention reference [[", icon: Link2 },
  { action: "image", title: "Image", hint: "Upload an image", keywords: "image picture photo upload", icon: ImageIcon },
  { action: "divider", title: "Divider", hint: "Horizontal rule", keywords: "divider hr line ---", icon: Minus },
];

function filterItems(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return slashItems.filter((item) => words.every((word) => `${item.title} ${item.keywords}`.toLowerCase().includes(word)));
}

type MenuProps = { items: SlashItem[]; selected: number; onPick: (item: SlashItem) => void };

function SlashMenu({ items, selected, onPick }: MenuProps) {
  if (!items.length) return <div className="slash-menu" role="listbox" aria-label="Blocks"><p className="slash-empty">No matching blocks</p></div>;
  return (
    <div className="slash-menu" role="listbox" aria-label="Blocks">
      {items.map((item, index) => (
        <button key={item.action} type="button" role="option" aria-selected={index === selected}
          ref={(element) => { if (index === selected) element?.scrollIntoView({ block: "nearest" }); }}
          onMouseDown={(event) => event.preventDefault()} onClick={() => onPick(item)}>
          <item.icon size={16} aria-hidden />
          <span><strong>{item.title}</strong><small>{item.hint}</small></span>
        </button>
      ))}
    </div>
  );
}

/** Type `/` to insert any block. Actions that need a dialog or upload are handed to `onAction`. */
export const SlashCommand = Extension.create<{ onAction: (action: SlashAction, editor: Editor, range: Range) => void }>({
  name: "slashCommand",
  addOptions: () => ({ onAction: () => undefined }),
  addProseMirrorPlugins() {
    return [Suggestion<SlashItem, SlashItem>({
      editor: this.editor,
      char: "/",
      allow: ({ state, range }) => this.editor.isEditable && !state.doc.resolve(range.from).parent.type.spec.code,
      items: ({ query }) => filterItems(query),
      command: ({ editor, range, props }) => this.options.onAction(props.action, editor, range),
      render: () => {
        let renderer: ReactRenderer<unknown, MenuProps> | undefined;
        let latest: SuggestionProps<SlashItem, SlashItem> | undefined;
        let selected = 0;
        const place = () => {
          const rect = latest?.clientRect?.();
          if (!renderer || !rect) return;
          const element = renderer.element as HTMLElement;
          computePosition({ getBoundingClientRect: () => rect }, element, {
            placement: "bottom-start", strategy: "fixed", middleware: [offset(6), flip(), shift({ padding: 8 })],
          }).then(({ x, y }) => Object.assign(element.style, { left: `${x}px`, top: `${y}px` }));
        };
        const update = (props: SuggestionProps<SlashItem, SlashItem>) => {
          latest = props;
          selected = Math.min(selected, Math.max(props.items.length - 1, 0));
          renderer?.updateProps({ items: props.items, selected, onPick: (item: SlashItem) => props.command(item) });
          place();
        };
        return {
          onStart: (props) => {
            selected = 0;
            latest = props;
            renderer = new ReactRenderer(SlashMenu, { editor: props.editor, props: { items: props.items, selected, onPick: (item: SlashItem) => props.command(item) } });
            const element = renderer.element as HTMLElement;
            element.className = "slash-menu-layer";
            document.body.appendChild(element);
            place();
          },
          onUpdate: update,
          onKeyDown: ({ event }) => {
            if (!latest) return false;
            if (event.key === "Escape") {
              renderer?.destroy();
              renderer?.element.remove();
              renderer = undefined;
              return true;
            }
            const count = latest.items.length;
            if ((event.key === "ArrowDown" || event.key === "ArrowUp") && count) {
              selected = (selected + (event.key === "ArrowDown" ? 1 : count - 1)) % count;
              update(latest);
              return true;
            }
            if (event.key === "Enter" && count) {
              latest.command(latest.items[selected]);
              return true;
            }
            return false;
          },
          onExit: () => {
            renderer?.destroy();
            renderer?.element.remove();
            renderer = undefined;
          },
        };
      },
    })];
  },
});
