"use client";

import type { Editor, JSONContent, Range } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import { BubbleMenu } from "@tiptap/react/menus";
import { BookOpen, Bold, ClipboardCopy, Code, FileDown, FileUp, Highlighter, Italic, Link as LinkIcon, NotebookPen, ScrollText, Send, Strikethrough } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type MouseEvent, type Ref } from "react";
import { ArticleOutline, type ArticleHeading } from "@/components/article-outline";
import { useWorkspace } from "@/hooks/use-workspace";
import { uploadNoteImage, useNoteDocument, useNoteSaver } from "@/hooks/use-note-editor";
import { publishKindLabels, publishKinds, type PublishedNoteJson, type PublishKind } from "@/lib/publishing";
import { isNetworkError, itemPath, workspaceApi } from "@/lib/workspace-client";
import { workspaceRequestMessage } from "@/lib/workspace-request-error";
import type { ItemJson } from "@/lib/workspace";
import { Button } from "../../ui/button";
import { canvasImports, drawingTitle, excalidrawFileTypes, readDrawingFile } from "../canvas-imports";
import { RowMenu } from "../row-menu";
import { SaveIndicator } from "../save-indicator";
import { LoadError, NoteSkeleton, PendingRow } from "../skeleton";
import { NoteEditableContext } from "./editable-context";
import { noteExtensions } from "./extensions";
import { ItemPicker, type PickerMode } from "./item-picker";
import { openOnInsert } from "./node-views";
import type { SlashAction } from "./slash-menu";

// Only at the very start of the file, so `---` dividers later in a note are kept.
const frontmatter = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;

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

export type NoteEditorHandle = { flush: () => Promise<void> };

function LoadedNoteEditor({ item, initialDoc, preview = false, ref, onReload }: {
  item: ItemJson; initialDoc: JSONContent; preview?: boolean; ref?: Ref<NoteEditorHandle>; onReload: () => void;
}) {
  const { refresh, items, rememberItem } = useWorkspace();
  const saver = useNoteSaver(item.id, { paused: preview });
  const { saveNow } = saver;
  const blocked = saver.status === "blocked";
  const editable = !preview && !blocked;
  const [picker, setPicker] = useState<PickerMode | null>(null);
  const [notice, setNotice] = useState("");
  const [creatingCanvas, setCreatingCanvas] = useState(false);
  const [canvasFailure, setCanvasFailure] = useState<{ message: string; retry: () => void; label?: string } | null>(null);
  const canvasPending = useRef(false);
  const imageInput = useRef<HTMLInputElement>(null);
  const markdownInput = useRef<HTMLInputElement>(null);
  const drawingInput = useRef<HTMLInputElement>(null);
  const importAt = useRef<number | undefined>(undefined);
  const router = useRouter();
  const [published, setPublished] = useState<{ entryId: string; warnings: string[] } | null>(null);
  const [publishing, setPublishing] = useState(false);
  const actionRef = useRef<(action: SlashAction, editor: Editor, range: Range) => void>(() => undefined);
  const insertImagesRef = useRef<(files: File[], pos?: number) => void>(() => undefined);

  // Extensions are created once; their callbacks read the latest handlers from refs.
  const [extensions] = useState(() => noteExtensions({
    onAction: (action, editor, range) => actionRef.current(action, editor, range),
    renderNote: NoteRenderer,
  }));

  useImperativeHandle(ref, () => ({ flush: saveNow }), [saveNow]);

  const editor = useEditor({
    extensions,
    content: initialDoc,
    editable: !preview,
    immediatelyRender: false,
    onUpdate: saver.onUpdate,
    // Content that breaks the schema would load as an empty note and the next edit would replace it.
    enableContentCheck: true,
    onContentError: ({ editor: failed }) => {
      failed.setEditable(false, false);
      saver.block("This note contains content the editor can't open, so editing is turned off to protect it.");
    },
    editorProps: {
      attributes: { class: "note-prose", "aria-label": `Note: ${item.title}` },
      handlePaste: (view, event) => {
        if (!view.editable) return false;
        const files = [...event.clipboardData?.files ?? []].filter((file) => file.type.startsWith("image/"));
        if (!files.length) return false;
        insertImagesRef.current(files);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (!view.editable) return false;
        const files = [...event.dataTransfer?.files ?? []].filter((file) => file.type.startsWith("image/"));
        if (moved || !files.length) return false;
        event.preventDefault();
        insertImagesRef.current(files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos);
        return true;
      },
    },
  });

  // Sync read-only mode without emitting TipTap `update` events, which would mark the note unsaved.
  useEffect(() => {
    if (!editor) return;
    if (editor.isEditable !== editable) {
      if (!editable) editor.commands.blur();
      editor.setEditable(editable, false);
    }
  }, [editor, editable]);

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

  /** Creates a canvas next to this note and opens it. An imported drawing is loaded into it and saved. */
  async function createCanvas(at: Editor, file?: File, pos = at.state.selection.from) {
    if (at.isDestroyed || canvasPending.current) return;
    canvasPending.current = true;
    setCreatingCanvas(true);
    setCanvasFailure(null);
    try {
      const scene = file ? await readDrawingFile(file) : null;
      if (at.isDestroyed) return;
      const current = items.get(item.id);
      const canvas = await workspaceApi<ItemJson>("/api/admin/workspace/items", "POST", {
        kind: "canvas", title: (file ? drawingTitle(file) : `${item.title} drawing`).slice(0, 160), folderId: current ? current.folderId : item.folderId,
      });
      rememberItem(canvas);
      void refresh();
      if (at.isDestroyed) return;
      if (scene) canvasImports.set(canvas.id, scene);
      openOnInsert.add(canvas.id);
      at.chain().focus().setTextSelection(Math.min(pos, at.state.doc.content.size)).insertExcalidraw(canvas.id).run();
    } catch (failure) {
      setCanvasFailure(isNetworkError(failure) ? {
        message: "The connection dropped before creation was confirmed. Refresh the workspace to check for the new canvas.",
        retry: () => { setCanvasFailure(null); void refresh(); },
        label: "Refresh workspace",
      } : {
        message: workspaceRequestMessage(failure, "The canvas could not be created."),
        retry: () => void createCanvas(at, file, pos),
      });
    } finally {
      canvasPending.current = false;
      setCreatingCanvas(false);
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
      case "importCanvas":
        chain.run();
        if (canvasPending.current) return;
        importAt.current = at.state.selection.from;
        return drawingInput.current?.click();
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

  function importDrawing(file: File) {
    if (!editor) return;
    const pos = importAt.current;
    importAt.current = undefined;
    void createCanvas(editor, file, pos);
  }

  /** Saves the note, then copies it into a new draft entry. Nothing is public until the draft is published. */
  async function publish(kind: PublishKind) {
    if (publishing) return;
    setPublishing(true);
    setPublished(null);
    saver.setMessage("");
    try {
      await saver.saveNow();
      if (!saver.isSaved()) throw new Error("Save the note before copying it to a draft.");
      setNotice(`Creating a ${publishKindLabels[kind].toLowerCase()} draft…`);
      const result = await workspaceApi<PublishedNoteJson>(`/api/admin/workspace/items/${item.id}/publish`, "POST", { kind });
      if (!result.warnings.length) {
        router.push(`/admin/entries/${result.entryId}`);
        return;
      }
      setPublished(result);
      setNotice("");
    } catch (failure) {
      setNotice("");
      saver.setMessage(failure instanceof Error ? failure.message : "The note could not be copied to a draft.");
    } finally {
      setPublishing(false);
    }
  }

  async function copyMarkdown() {
    if (!editor) return;
    await navigator.clipboard.writeText(editor.getMarkdown());
    setNotice("Copied as Markdown.");
    window.setTimeout(() => setNotice(""), 2500);
  }

  function handlePreviewClick(event: MouseEvent<HTMLDivElement>) {
    if (editable || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const link = target.closest("a[href]");
    if (!link || link.closest(".note-atom-bar, .note-embed-file")) return;
    const href = link.getAttribute("href");
    if (!href) return;
    if (href.startsWith("/admin/notes/")) {
      event.preventDefault();
      router.push(href);
    } else if (href.startsWith("#")) {
      event.preventDefault();
      window.location.hash = href;
    } else if (/^https?:/i.test(href)) {
      event.preventDefault();
      window.open(href, link.getAttribute("target") || "_blank", "noopener,noreferrer");
    }
  }

  return (
    <section className="workspace-note" aria-label="Note" data-view={preview ? "preview" : "edit"}>
      {preview && editor && <PreviewOutline editor={editor} />}
      <SaveIndicator status={saver.status} message={saver.message} readOnly={preview} onSave={() => void saver.saveNow()}
        onDiscard={saver.status === "error" ? () => {
          if (window.confirm("Discard the changes that couldn't be synced? The note goes back to its last synced version.")) {
            saver.discard();
            onReload();
          }
        } : undefined}>
        {notice && <p className="workspace-status" role="status">{notice}</p>}
        {!preview && (
          <Button type="button" variant="ghost" size="sm" onClick={() => markdownInput.current?.click()}><FileDown aria-hidden />Import Markdown</Button>
        )}
        <Button type="button" variant="ghost" size="sm" onClick={() => void copyMarkdown()}><ClipboardCopy aria-hidden />Copy Markdown</Button>
        {!preview && (
          <>
            <Button type="button" variant="ghost" size="sm" disabled={creatingCanvas} onClick={() => {
              importAt.current = undefined;
              drawingInput.current?.click();
            }}><FileUp aria-hidden />Import Excalidraw</Button>
            <RowMenu label="Copy this note to a draft" trigger={<><Send aria-hidden />{publishing ? "Copying…" : "Publish"}</>}
              actions={publishKinds.map((kind) => ({
                label: `New ${publishKindLabels[kind].toLowerCase()} draft`,
                icon: kind === "article" ? <NotebookPen size={15} aria-hidden /> : kind === "note" ? <BookOpen size={15} aria-hidden /> : <ScrollText size={15} aria-hidden />,
                onSelect: () => void publish(kind),
              }))} />
          </>
        )}
      </SaveIndicator>
      {published && (
        <div className="form-success note-published" role="status">
          <p>Draft created. <Link href={`/admin/entries/${published.entryId}`}>Open the draft</Link> to review and publish it.</p>
          <ul>{published.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
        </div>
      )}
      {creatingCanvas && <PendingRow label="Creating canvas…" />}
      {canvasFailure && <LoadError message={canvasFailure.message} onRetry={canvasFailure.retry} retryLabel={canvasFailure.label} />}
      {editor && !preview && !blocked && <SelectionMenu editor={editor} />}
      <NoteEditableContext value={editable}>
        <EditorContent editor={editor} onClick={handlePreviewClick} />
      </NoteEditableContext>
      {picker && editor && editable && (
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
      <input ref={drawingInput} type="file" accept={excalidrawFileTypes} className="sr-only" tabIndex={-1} aria-label="Choose an Excalidraw drawing"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void importDrawing(file);
          else importAt.current = undefined;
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

/**
 * The section rail shown beside published articles, for previewing a note as it will read. The
 * preview is read-only, so the headings are collected once. Ids are the blocks' `data-id`s.
 */
function PreviewOutline({ editor }: { editor: Editor }) {
  const [headings] = useState(() => {
    const found: ArticleHeading[] = [];
    editor.state.doc.descendants((node) => {
      const text = node.textContent.trim();
      if (node.type.name === "heading" && typeof node.attrs.id === "string" && text) {
        found.push({ id: node.attrs.id, text, depth: Math.max(2, Number(node.attrs.level) || 2) });
      }
      // Headings inside embeds and other atoms aren't in this document, so only blocks are walked.
      return !node.isAtom;
    });
    return found;
  });
  return <ArticleOutline headings={headings} />;
}

export function NoteEditor({ item, preview = false, ref }: { item: ItemJson; preview?: boolean; ref?: Ref<NoteEditorHandle> }) {
  const { doc, error, retry, reload } = useNoteDocument(item.id, item.hasContent);
  const [generation, setGeneration] = useState(0);
  if (error) return <LoadError message={error} onRetry={retry} />;
  if (!doc) return <NoteSkeleton />;
  // A new key mounts a fresh editor with the reloaded document after a discard.
  return <LoadedNoteEditor key={generation} ref={ref} item={item} initialDoc={doc} preview={preview} onReload={() => {
    setGeneration((value) => value + 1);
    reload();
  }} />;
}
