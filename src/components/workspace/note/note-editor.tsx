"use client";

import type { Editor, JSONContent, Range } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import { BubbleMenu } from "@tiptap/react/menus";
import { Bold, ClipboardCopy, Code, FileDown, Highlighter, Italic, Link as LinkIcon, Strikethrough } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useWorkspace } from "@/hooks/use-workspace";
import { uploadNoteImage, useNoteDocument, useNoteSaver } from "@/hooks/use-note-editor";
import { itemPath, workspaceApi } from "@/lib/workspace-client";
import type { ItemJson } from "@/lib/workspace";
import { Button } from "../../ui/button";
import { SaveIndicator } from "../save-indicator";
import { noteExtensions } from "./extensions";
import { ItemPicker, type PickerMode } from "./item-picker";
import { openOnInsert } from "./node-views";
import type { SlashAction } from "./slash-menu";

const frontmatter = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?^---[ \t]*(?:\r?\n|$)/m;

/** A read-only note, used for embeds. Its own embeds render as links. */
export function NoteRenderer({ doc, depth }: { doc: JSONContent; depth: number }) {
  const extensions = useMemo(() => noteExtensions({ depth, editable: false, renderNote: NoteRenderer }), [depth]);
  const editor = useEditor({ extensions, content: doc, editable: false, immediatelyRender: false }, [doc]);
  return <EditorContent editor={editor} className="note-prose note-prose-embedded" />;
}

function SelectionMenu({ editor }: { editor: Editor }) {
  const [linking, setLinking] = useState(false);
  const [href, setHref] = useState("");
  const marks = [
    { name: "bold", label: "Bold", icon: Bold, run: () => editor.chain().focus().toggleBold().run() },
    { name: "italic", label: "Italic", icon: Italic, run: () => editor.chain().focus().toggleItalic().run() },
    { name: "strike", label: "Strikethrough", icon: Strikethrough, run: () => editor.chain().focus().toggleStrike().run() },
    { name: "code", label: "Inline code", icon: Code, run: () => editor.chain().focus().toggleCode().run() },
    { name: "highlight", label: "Highlight", icon: Highlighter, run: () => editor.chain().focus().toggleHighlight().run() },
  ];
  return (
    <BubbleMenu editor={editor} className="note-bubble" shouldShow={({ editor: current, state, from, to }) => from !== to && state.selection instanceof TextSelection && current.isEditable && !current.isActive("codeBlock")}>
      {linking ? (
        <form onSubmit={(event) => {
          event.preventDefault();
          const value = href.trim();
          const chain = editor.chain().focus().extendMarkRange("link");
          (value ? chain.setLink({ href: value }) : chain.unsetLink()).run();
          setLinking(false);
        }}>
          <input aria-label="Link address" autoFocus value={href} placeholder="https://… or /admin/notes/…" onChange={(event) => setHref(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Escape") setLinking(false); }} />
        </form>
      ) : (
        <>
          {marks.map((mark) => (
            <button key={mark.name} type="button" aria-label={mark.label} aria-pressed={editor.isActive(mark.name)} onClick={mark.run}><mark.icon size={15} aria-hidden /></button>
          ))}
          <button type="button" aria-label="Link" aria-pressed={editor.isActive("link")} onClick={() => {
            setHref(String(editor.getAttributes("link").href ?? ""));
            setLinking(true);
          }}><LinkIcon size={15} aria-hidden /></button>
        </>
      )}
    </BubbleMenu>
  );
}

function LoadedNoteEditor({ item, initialDoc }: { item: ItemJson; initialDoc: JSONContent }) {
  const { refresh, items } = useWorkspace();
  const saver = useNoteSaver(item.id);
  const [picker, setPicker] = useState<PickerMode | null>(null);
  const [notice, setNotice] = useState("");
  const imageInput = useRef<HTMLInputElement>(null);
  const markdownInput = useRef<HTMLInputElement>(null);
  const actionRef = useRef<(action: SlashAction, editor: Editor, range: Range) => void>(() => undefined);
  const insertImagesRef = useRef<(files: File[], pos?: number) => void>(() => undefined);

  // Extensions are created once; their callbacks read the latest handlers from refs.
  // eslint-disable-next-line react-hooks/refs -- TipTap calls onAction from key and click handlers, never during render.
  const [extensions] = useState(() => noteExtensions({
    onAction: (action, editor, range) => actionRef.current(action, editor, range),
    renderNote: NoteRenderer,
  }));

  const editor = useEditor({
    extensions,
    content: initialDoc,
    immediatelyRender: false,
    onUpdate: saver.onUpdate,
    editorProps: {
      attributes: { class: "note-prose", "aria-label": `Note: ${item.title}` },
      handlePaste: (_view, event) => {
        const files = [...event.clipboardData?.files ?? []].filter((file) => file.type.startsWith("image/"));
        if (!files.length) return false;
        insertImagesRef.current(files);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = [...event.dataTransfer?.files ?? []].filter((file) => file.type.startsWith("image/"));
        if (moved || !files.length) return false;
        event.preventDefault();
        insertImagesRef.current(files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos);
        return true;
      },
    },
  });

  // Links to #block-<id> scroll to that block and highlight it, including links within this page.
  useEffect(() => {
    if (!editor) return;
    const view = editor.view;
    function showTarget() {
      view.dom.querySelectorAll(".note-block-target").forEach((element) => element.classList.remove("note-block-target"));
      if (!location.hash.startsWith("#block-")) return;
      const id = location.hash.slice("#block-".length);
      // Found in the document, not the DOM, because custom block views don't render the id.
      let position: number | undefined;
      view.state.doc.descendants((node, pos) => {
        if (position === undefined && node.attrs.id === id) position = pos;
        return position === undefined;
      });
      const element = position === undefined ? null : view.nodeDOM(position);
      if (!(element instanceof HTMLElement)) return;
      element.scrollIntoView({ block: "center" });
      element.classList.add("note-block-target");
    }
    showTarget();
    window.addEventListener("hashchange", showTarget);
    return () => window.removeEventListener("hashchange", showTarget);
  }, [editor]);

  const insertImages = async (files: File[], pos?: number) => {
    if (!editor) return;
    setNotice("Uploading image…");
    for (const file of files) {
      try {
        const attrs = await uploadNoteImage(item.id, file);
        editor.chain().focus().insertContentAt(pos ?? editor.state.selection.to, { type: "noteImage", attrs }).run();
      } catch (failure) {
        saver.setMessage(failure instanceof Error ? failure.message : "The image could not be uploaded.");
      }
    }
    setNotice("");
  };

  async function createCanvas(at: Editor) {
    try {
      const canvas = await workspaceApi<ItemJson>("/api/admin/workspace/items", "POST", {
        kind: "canvas", title: `${item.title} drawing`.slice(0, 160), folderId: items.get(item.id)?.folderId ?? item.folderId,
      });
      await refresh();
      openOnInsert.add(canvas.id);
      at.chain().focus().insertExcalidraw(canvas.id).run();
    } catch (failure) {
      saver.setMessage(failure instanceof Error ? failure.message : "The canvas could not be created.");
    }
  }

  const runAction = (action: SlashAction, at: Editor, range: Range) => {
    const chain = at.chain().focus().deleteRange(range);
    switch (action) {
      case "paragraph": return chain.setParagraph().run();
      case "heading1": return chain.setHeading({ level: 1 }).run();
      case "heading2": return chain.setHeading({ level: 2 }).run();
      case "heading3": return chain.setHeading({ level: 3 }).run();
      case "bulletList": return chain.toggleBulletList().run();
      case "orderedList": return chain.toggleOrderedList().run();
      case "taskList": return chain.toggleTaskList().run();
      // New toggles start open so Enter in the title moves into the toggle.
      case "toggle": return chain.setDetails().updateAttributes("details", { open: true }).run();
      case "callout": return chain.setCallout().run();
      case "quote": return chain.toggleBlockquote().run();
      case "columns2": return chain.setColumns(2).run();
      case "columns3": return chain.setColumns(3).run();
      case "codeBlock": return chain.toggleCodeBlock().run();
      case "mermaid": return chain.insertMermaid().run();
      case "divider": return chain.setHorizontalRule().run();
      case "newCanvas":
        chain.run();
        return void createCanvas(at);
      case "image":
        chain.run();
        return imageInput.current?.click();
      case "existingCanvas":
      case "embed":
      case "linkNote":
        chain.run();
        return setPicker(action === "existingCanvas" ? "canvas" : action === "embed" ? "embed" : "link");
    }
  };

  useEffect(() => {
    actionRef.current = runAction;
    insertImagesRef.current = (files, pos) => void insertImages(files, pos);
  });

  async function importMarkdown(file: File) {
    if (!editor) return;
    if (file.size > 1024 * 1024) {
      saver.setMessage("Choose a Markdown file under 1 MB.");
      return;
    }
    const text = (await file.text()).replace(frontmatter, "");
    editor.chain().focus("end").insertContent(text, { contentType: "markdown" }).run();
    setNotice(`Imported ${file.name}.`);
  }

  async function copyMarkdown() {
    if (!editor) return;
    await navigator.clipboard.writeText(editor.getMarkdown());
    setNotice("Copied as Markdown.");
    window.setTimeout(() => setNotice(""), 2500);
  }

  return (
    <section className="workspace-note" aria-label="Note">
      <SaveIndicator status={saver.status} message={saver.message} onSave={() => void saver.saveNow()}>
        {notice && <p className="workspace-status" role="status">{notice}</p>}
        <Button type="button" variant="ghost" size="sm" onClick={() => markdownInput.current?.click()}><FileDown aria-hidden />Import Markdown</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => void copyMarkdown()}><ClipboardCopy aria-hidden />Copy Markdown</Button>
      </SaveIndicator>
      {editor && <SelectionMenu editor={editor} />}
      <EditorContent editor={editor} />
      {picker && editor && (
        <ItemPicker mode={picker} excludeId={item.id} onClose={() => setPicker(null)} onPick={({ item: target, blockId }) => {
          const chain = editor.chain().focus();
          if (picker === "canvas") chain.insertExcalidraw(target.id).run();
          else if (picker === "embed") chain.insertEmbed({ itemId: target.id, blockId, kind: target.kind }).run();
          else chain.insertContent([{ type: "text", text: target.title, marks: [{ type: "link", attrs: { href: itemPath(target.id) } }] }, { type: "text", text: " " }]).run();
        }} />
      )}
      <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" className="sr-only" tabIndex={-1} aria-label="Choose an image"
        onChange={(event) => {
          const files = [...event.target.files ?? []];
          event.target.value = "";
          if (files.length) insertImagesRef.current(files);
        }} />
      <input ref={markdownInput} type="file" accept=".md,.markdown,text/markdown,text/plain" className="sr-only" tabIndex={-1} aria-label="Choose a Markdown file"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void importMarkdown(file);
        }} />
    </section>
  );
}

export function NoteEditor({ item }: { item: ItemJson }) {
  const { doc, error } = useNoteDocument(item.id, item.hasContent);
  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (!doc) return <p className="muted" role="status">Loading note…</p>;
  return <LoadedNoteEditor item={item} initialDoc={doc} />;
}
