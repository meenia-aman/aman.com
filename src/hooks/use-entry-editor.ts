"use client";

import { useRouter } from "next/navigation";
import { useActionState, useRef, useState, type ChangeEvent, type ClipboardEvent } from "react";
import { deleteEntry, saveEntry } from "@/app/admin/actions/entry";
import { figureMarkdown, maxSceneBytes, mediaPath, supportsMedia, type ArticleMedia } from "@/lib/article-media";
import type { Entry } from "@/lib/content-model";
import { fieldProps, linkText, toSlug, type ControlEvent } from "@/lib/editor-fields";
import { importNote, looksLikeDrawing, resolveVaultEmbed } from "@/lib/obsidian";
import { publishKinds, type CompiledNoteJson, type PublishedNoteJson, type PublishKind } from "@/lib/publishing";
import { workspaceApi } from "@/lib/workspace-client";

export function useEntryEditor(entry: Entry | undefined, initialMedia: ArticleMedia[], startArticle: boolean) {
  const [state, action, pending] = useActionState(saveEntry.bind(null, entry?.id ?? null), {});
  const [values, setValues] = useState<Record<string, string>>({
    kind: entry?.kind ?? (startArticle ? "article" : "project"), title: entry?.title ?? "", slug: entry?.slug ?? "", summary: entry?.summary ?? "",
    body: entry?.body ?? "", status: entry?.status ?? "draft", visual: entry?.visual ?? "none", label: entry?.label ?? "",
    contentDate: entry?.contentDate ?? "", period: entry?.period ?? "", sortOrder: String(entry?.sortOrder ?? 100),
    tags: entry?.tags.join(", ") ?? "", links: entry ? linkText(entry.links) : "",
    articleCategory: entry?.articleCategory ?? "", technologies: entry?.technologies.join(", ") ?? "",
    takeaways: entry?.takeaways.join("\n") ?? "", coverMediaId: entry?.coverMediaId ?? "",
  });
  const [media, setMedia] = useState(initialMedia);
  const markdown = useRef<HTMLTextAreaElement>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  const [importState, setImportState] = useState<{ status: "idle" | "loading" | "success" | "error"; message?: string }>({ status: "idle" });
  const importRequest = useRef(0);
  const [pastedDrawing, setPastedDrawing] = useState<string>();
  const [featured, setFeatured] = useState(entry?.featured ?? false);
  const [slugTouched, setSlugTouched] = useState(Boolean(entry));
  const errors = state.fields;
  const field = (name: string, hint?: boolean) => fieldProps(name, values, errors, update, hint);

  function update(event: ControlEvent) {
    const control = event.target;
    if (control.name === "slug") setSlugTouched(true);
    setValues((old) => ({
      ...old,
      [control.name]: control.value,
      ...(control.name === "title" && !slugTouched ? { slug: toSlug(control.value) } : {}),
    }));
  }

  function applyNote(source: string) {
    setImportState({ status: "idle" });
    try {
      if (looksLikeDrawing(source)) {
        if (new Blob([source]).size > maxSceneBytes) throw new Error("Keep the editable drawing under 2 MB.");
        if (!entry || !supportsMedia(entry.kind)) throw new Error("Save the article or note as a draft before importing a drawing.");
        setPastedDrawing(source);
        return;
      }
      const note = importNote(source);
      if (!note.body) throw new Error("The Markdown note is empty.");
      if (values.body.trim() && !window.confirm("Replace the current Markdown with this note?")) return;
      setValues((old) => {
        const metadata = { ...old };
        for (const name of ["title", "summary", "articleCategory", "contentDate", "tags", "technologies", "takeaways"] as const) {
          if (!old[name] && note[name]) metadata[name] = note[name];
        }
        if (!slugTouched && !metadata.slug && metadata.title) {
          metadata.slug = toSlug(metadata.title);
        }
        return { ...metadata, body: note.body };
      });
      setImportState({ status: "success", message: "Markdown imported." });
    } catch (error) {
      setImportState({ status: "error", message: error instanceof Error ? error.message : "Could not import the Markdown note." });
    }
  }

  function pasteMarkdown(event: ClipboardEvent<HTMLTextAreaElement>) {
    const source = event.clipboardData.getData("text/plain");
    if (looksLikeDrawing(source) || (!values.body && /^\uFEFF?---[ \t]*\r?\n/.test(source))) {
      event.preventDefault();
      importRequest.current += 1;
      applyNote(source);
    }
  }

  function insertMedia(asset: ArticleMedia, previous?: ArticleMedia, replaceMarkup?: string) {
    const figure = figureMarkdown(asset);
    const original = previous && figureMarkdown(previous);
    const body = values.body;
    const start = markdown.current?.selectionStart ?? body.length;
    const end = markdown.current?.selectionEnd ?? start;
    let nextBody: string;
    let caret: number;
    if (replaceMarkup) {
      nextBody = resolveVaultEmbed(body, replaceMarkup, figure);
      caret = Math.min(start, nextBody.length);
    } else if (original && body.includes(original)) {
      nextBody = body.replaceAll(original, () => figure);
      caret = nextBody.indexOf(figure) + figure.length;
    } else if (previous && body.includes(mediaPath(previous.id))) {
      nextBody = body.replaceAll(mediaPath(previous.id), mediaPath(asset.id));
      caret = Math.min(start, nextBody.length);
    } else if (previous && previous.id === values.coverMediaId) {
      nextBody = body;
      caret = start;
    } else {
      const before = body.slice(0, start);
      const after = body.slice(end);
      const insert = `${before ? "\n\n" : ""}${figure}${after ? "\n\n" : ""}`;
      nextBody = before + insert + after;
      caret = before.length + insert.length;
    }
    setMedia((current) => current.some(({ id }) => id === asset.id) ? current : [...current, asset]);
    setValues((current) => ({ ...current, body: nextBody, coverMediaId: previous?.id === current.coverMediaId ? asset.id : current.coverMediaId }));
    requestAnimationFrame(() => {
      markdown.current?.focus();
      markdown.current?.setSelectionRange(caret, caret);
    });
  }

  const router = useRouter();
  const [notePicker, setNotePicker] = useState(false);
  const canImportNote = (publishKinds as readonly string[]).includes(values.kind);

  /**
   * Fills the body from a workspace note. A saved entry gets the Markdown to review and save, with
   * the note's images and canvases added to Article media. A new entry is created as a draft first.
   */
  async function importFromNote(itemId: string) {
    const request = ++importRequest.current;
    try {
      if (!entry) {
        const typed = values.title.trim() || values.summary.trim() || values.body.trim();
        if (typed && !window.confirm("Create a new draft from the note? What you typed here will be discarded.")) return;
        setImportState({ status: "loading" });
        const created = await workspaceApi<PublishedNoteJson>(`/api/admin/workspace/items/${itemId}/publish`, "POST", { kind: values.kind as PublishKind });
        if (created.warnings.length) {
          setImportState({ status: "success", message: `Draft created. ${created.warnings.join(" ")}` });
          window.setTimeout(() => router.push(`/admin/entries/${created.entryId}`), 4000);
        } else {
          router.push(`/admin/entries/${created.entryId}`);
        }
        return;
      }
      if (values.body.trim() && !window.confirm("Replace the current Markdown with the note?")) return;
      setImportState({ status: "loading" });
      const compiled = await workspaceApi<CompiledNoteJson>(`/api/admin/entries/${entry.id}/import-note`, "POST", { itemId });
      if (request !== importRequest.current) return;
      setMedia(compiled.media);
      setValues((old) => ({
        ...old,
        body: compiled.markdown,
        title: old.title || compiled.note.title.slice(0, 120),
        summary: old.summary || compiled.note.summary,
        tags: old.tags || compiled.note.tags.join(", "),
      }));
      setImportState({ status: "success", message: [`Imported “${compiled.note.title}”. Review it, then save.`, ...compiled.warnings].join(" ") });
    } catch (error) {
      if (request === importRequest.current) setImportState({ status: "error", message: error instanceof Error ? error.message : "The note could not be imported." });
    }
  }

  const sizes = Object.fromEntries(media.map(({ id, width, height }) => [id, { width, height }]));

  function importMarkdownFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const request = ++importRequest.current;
    if (file.size > maxSceneBytes) {
      setImportState({ status: "error", message: "Choose a file under 2 MB." });
      return;
    }
    setImportState({ status: "loading" });
    void file.text().then((source) => {
      if (request === importRequest.current) applyNote(source);
    }).catch(() => {
      if (request === importRequest.current) setImportState({ status: "error", message: "Could not read the file." });
    });
  }

  return {
    state, action, pending, values, errors, field, markdown, filePicker, media, sizes, featured, setFeatured,
    importState, importMarkdownFile, pastedDrawing, pasteMarkdown, insertMedia,
    notePicker, setNotePicker, canImportNote, importFromNote,
    updateBody: (event: ChangeEvent<HTMLTextAreaElement>) => update(event),
    clearDrawing: () => setPastedDrawing(undefined),
    removeMedia: (id: string) => setMedia((current) => current.filter((asset) => asset.id !== id)),
  };
}

export function useDeleteEntry(id: string, version: number) {
  return useActionState(deleteEntry.bind(null, id, version), {});
}
