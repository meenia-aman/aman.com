"use client";

import { FileText, FolderOpen, RefreshCw, Save, Trash2 } from "lucide-react";
import { useDeleteEntry, useEntryEditor } from "@/hooks/use-entry-editor";
import {
  categories,
  editableKinds,
  statuses,
  visuals,
  type Entry,
} from "@/lib/content-model";
import { supportsMedia, type ArticleMedia } from "@/lib/article-media";
import { ArticleMediaPanel } from "./article-media-panel";
import { Field, FormFeedback } from "./editor-field";
import { MarkdownEditor } from "./markdown-editor";
import { ItemPicker } from "./workspace/note/item-picker";
import { Button } from "./ui/button";

const visualLabels = {
  none: "Default",
  webhook: "Webhook delivery diagram",
  code: "Code",
  messages: "Messages",
  terminal: "Terminal",
  layers: "Layers",
};

export function EntryEditor({
  siteOrigin,
  entry,
  initialMedia,
  startArticle = false,
}: {
  siteOrigin: string;
  entry?: Entry;
  initialMedia: ArticleMedia[];
  startArticle?: boolean;
}) {
  const {
    state,
    action,
    pending,
    values,
    errors,
    field,
    markdown,
    filePicker,
    media,
    sizes,
    featured,
    setFeatured,
    importState,
    importMarkdownFile,
    pastedDrawing,
    pasteMarkdown,
    insertMedia,
    updateBody,
    clearDrawing,
    removeMedia,
    notePicker,
    setNotePicker,
    canImportNote,
    importFromNote,
  } = useEntryEditor(entry, initialMedia, startArticle);

  const kindOptions = entry?.kind === "contribution" ? [...editableKinds, "contribution" as const] : editableKinds;

  return (
    <form className="editing-form" action={action} aria-busy={pending}>
      {values.kind !== "project" && (
        <input type="hidden" name="visual" value={values.visual} />
      )}
      {values.kind === "article" && (
        <input type="hidden" name="label" value={values.label} />
      )}
      {values.kind !== "education" && (
        <input type="hidden" name="period" value={values.period} />
      )}
      {entry && <input type="hidden" name="version" value={entry.version} />}
      <FormFeedback state={state} />
      <div className="editor-fields">
        <Field name="title" label="Title" error={errors?.title}>
          <input {...field("title")} required maxLength={120} />
        </Field>
        <Field name="slug" label="URL slug" error={errors?.slug}>
          <input
            {...field("slug")}
            required
            maxLength={96}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
          />
        </Field>
        {startArticle ? (
          <input type="hidden" name="kind" value="article" />
        ) : (
          <Field name="kind" label="Content type" error={errors?.kind}>
            <select {...field("kind")}>
              {kindOptions.map((kind) => (
                <option key={kind} value={kind}>
                  {categories[kind].label}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field name="status" label="Publication status" error={errors?.status}>
          <select {...field("status")}>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {status[0].toUpperCase() + status.slice(1)}
              </option>
            ))}
          </select>
        </Field>
        <Field
          name="contentDate"
          label="Publication date"
          error={errors?.contentDate}
        >
          <input {...field("contentDate")} type="date" />
        </Field>
        <Field
          name="sortOrder"
          label="Display order"
          hint="Lower numbers appear first."
          error={errors?.sortOrder}
        >
          <input
            {...field("sortOrder", true)}
            type="number"
            min={0}
            max={9999}
            required
          />
        </Field>
        {values.kind !== "article" && (
          <Field name="label" label="Display label" error={errors?.label}>
            <input
              {...field("label")}
              maxLength={48}
              placeholder="e.g. In development"
            />
          </Field>
        )}
        {values.kind === "education" && (
          <Field name="period" label="Date range" error={errors?.period}>
            <input
              {...field("period")}
              maxLength={80}
              placeholder="Aug 2020 – May 2024"
            />
          </Field>
        )}
        <Field
          name="tags"
          label="Topics"
          hint="Separate topics with commas."
          error={errors?.tags}
        >
          <input {...field("tags", true)} maxLength={1200} />
        </Field>
        {values.kind === "project" && (
          <Field name="visual" label="Project visual" error={errors?.visual}>
            <select {...field("visual")}>
              {visuals.map((visual) => (
                <option key={visual} value={visual}>
                  {visualLabels[visual]}
                </option>
              ))}
            </select>
          </Field>
        )}
        {values.kind === "article" && (
          <>
            <Field
              name="articleCategory"
              label="Blog category"
              error={errors?.articleCategory}
            >
              <input
                {...field("articleCategory")}
                maxLength={60}
                placeholder="System design, Build log, or Tutorial"
              />
            </Field>
            <Field
              name="technologies"
              label="Technologies"
              error={errors?.technologies}
            >
              <input
                {...field("technologies")}
                maxLength={1200}
                placeholder="PostgreSQL, Docker"
              />
            </Field>
            <Field
              name="coverMediaId"
              label="Cover image"
              error={errors?.coverMediaId}
              hint="Upload a figure in Article media, then select it here."
            >
              <select {...field("coverMediaId", true)}>
                <option value="">Default illustration</option>
                {media.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.alt}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}
      </div>
      {values.kind === "project" && (
        <label className="check-field">
          <input
            name="featured"
            type="checkbox"
            checked={featured}
            onChange={(event) => setFeatured(event.target.checked)}
          />{" "}
          Feature on the homepage
        </label>
      )}
      <Field name="summary" label="Summary" error={errors?.summary}>
        <textarea {...field("summary")} maxLength={320} rows={2} required />
      </Field>
      {values.kind === "article" && (
        <Field
          name="takeaways"
          label="What I learned"
          hint="Enter one takeaway per line."
          error={errors?.takeaways}
        >
          <textarea {...field("takeaways", true)} rows={4} maxLength={2410} />
        </Field>
      )}
      {importState.status === "success" && (
        <p className="form-success" role="status">
          {importState.message}
        </p>
      )}
      {importState.status === "error" && (
        <p className="form-error" role="alert">
          {importState.message}
        </p>
      )}
      <MarkdownEditor
        siteOrigin={siteOrigin}
        name="body"
        value={values.body}
        textareaRef={markdown}
        sizes={sizes}
        onPaste={supportsMedia(values.kind) ? pasteMarkdown : undefined}
        controls={
          supportsMedia(values.kind) && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={importState.status === "loading"}
                onClick={() => filePicker.current?.click()}
              >
                <FolderOpen aria-hidden />
                {importState.status === "loading"
                  ? "Importing…"
                  : "Import Markdown"}
              </Button>
              <input
                ref={filePicker}
                type="file"
                aria-label="Import Markdown file"
                className="sr-only"
                tabIndex={-1}
                accept=".md,.markdown,.excalidraw,.json,text/markdown"
                onChange={importMarkdownFile}
              />
              {canImportNote && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={importState.status === "loading"}
                  onClick={() => setNotePicker(true)}
                >
                  <FileText aria-hidden />
                  Import from notes
                </Button>
              )}
              {canImportNote && entry?.sourceItemId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={importState.status === "loading"}
                  title="Import the note this entry came from again"
                  onClick={() => void importFromNote(entry.sourceItemId!)}
                >
                  <RefreshCw aria-hidden />
                  Update from note
                </Button>
              )}
            </>
          )
        }
        onChange={updateBody}
        error={errors?.body}
      />
      {supportsMedia(values.kind) && (
        <ArticleMediaPanel
          entryId={entry && supportsMedia(entry.kind) ? entry.id : undefined}
          title={values.title}
          body={values.body}
          assets={media}
          onInsert={insertMedia}
          coverId={values.coverMediaId}
          pastedDrawing={pastedDrawing}
          onDrawingConsumed={clearDrawing}
          onRemove={removeMedia}
        />
      )}
      {notePicker && (
        <ItemPicker
          mode="note"
          excludeId=""
          onClose={() => setNotePicker(false)}
          onPick={({ item }) => void importFromNote(item.id)}
        />
      )}
      <Field
        name="links"
        label="Links"
        hint="One per line in Label | URL format."
        error={errors?.links}
      >
        <textarea
          {...field("links", true)}
          rows={4}
          placeholder="Source | https://github.com/…"
        />
      </Field>
      <Button type="submit" disabled={pending}>
        <Save aria-hidden />
        {pending ? "Saving…" : "Save entry"}
      </Button>
    </form>
  );
}

export function DeleteEntry({ id, version }: { id: string; version: number }) {
  const [state, action, pending] = useDeleteEntry(id, version);
  return (
    <details className="delete-panel">
      <summary>Delete entry</summary>
      <form action={action}>
        <FormFeedback state={state} />
        <label className="check-field">
          <input name="confirm" type="checkbox" required /> Permanently delete
          this entry.
        </label>
        <Button type="submit" variant="destructive" disabled={pending}>
          <Trash2 aria-hidden />
          {pending ? "Deleting…" : "Delete entry"}
        </Button>
      </form>
    </details>
  );
}
