"use client";

import { Download, ExternalLink, FileUp, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useWorkspace } from "@/hooks/use-workspace";
import { formatBytes, itemObjectPath, relayedPath, retryImageThroughRelay, uploadObject, WorkspaceApiError } from "@/lib/workspace-client";
import { uploadPurposes, type ItemJson } from "@/lib/workspace";
import { Button } from "../ui/button";

const previewable = /^image\/(png|jpeg|webp|gif)$/;

export function FileView({ item, onChange }: { item: ItemJson; onChange: (item: ItemJson) => void }) {
  const { saveItem, refresh, takePendingFile } = useWorkspace();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  // Changes after each upload so the preview reloads.
  const [revision, setRevision] = useState(item.version);

  async function upload(file: File) {
    setError("");
    if (file.size > uploadPurposes.file.maxBytes) {
      setError(`Choose a file under ${formatBytes(uploadPurposes.file.maxBytes)}.`);
      return;
    }
    setUploading(true);
    try {
      const key = await uploadObject(item.id, "file", file, file.type || "application/octet-stream");
      const saved = await saveItem(item.id, { content: { key }, fileName: file.name.replace(/["\\/\r\n\t]/g, "_").slice(0, 200) });
      onChange(saved);
      setRevision(saved.version);
      await refresh();
    } catch (failure) {
      setError(failure instanceof WorkspaceApiError || failure instanceof Error ? failure.message : "The file could not be uploaded.");
    } finally {
      setUploading(false);
    }
  }

  // A file chosen from the sidebar starts uploading as soon as its page opens.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const pending = takePendingFile(item.id);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- starts the upload handed over by the sidebar.
    if (pending) void upload(pending);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once for the file handed over by the sidebar.
  }, []);

  const url = relayedPath(`${itemObjectPath(item.id, "content")}?v=${revision}`);
  return (
    <section className="workspace-file" aria-label="File">
      {item.hasContent ? (
        <>
          <dl className="workspace-file-meta">
            <div><dt>Name</dt><dd>{item.fileName ?? item.title}</dd></div>
            <div><dt>Type</dt><dd>{item.mimeType ?? "Unknown"}</dd></div>
            <div><dt>Size</dt><dd>{formatBytes(item.byteSize)}</dd></div>
          </dl>
          <div className="admin-actions">
            <Button asChild variant="outline" size="sm"><a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden />Open</a></Button>
            <Button asChild variant="outline" size="sm"><a href={`${url}&download`}><Download aria-hidden />Download</a></Button>
            <Button type="button" variant="ghost" size="sm" disabled={uploading} onClick={() => input.current?.click()}><FileUp aria-hidden />Replace file</Button>
          </div>
          {item.mimeType && previewable.test(item.mimeType) && (
            // eslint-disable-next-line @next/next/no-img-element -- a private signed image, not an optimizable asset.
            <img className="workspace-file-preview" src={url} alt={item.title} onError={(event) => void retryImageThroughRelay(event.currentTarget)} />
          )}
        </>
      ) : (
        <button type="button" className="media-file workspace-dropzone" disabled={uploading} onClick={() => input.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const file = event.dataTransfer.files[0];
            if (file) void upload(file);
          }}>
          <FileUp size={20} aria-hidden />
          <span>Choose or drop a file <small>PDFs, images, or any file up to {formatBytes(uploadPurposes.file.maxBytes)}</small></span>
        </button>
      )}
      {uploading && <p role="status" className="workspace-status"><LoaderCircle size={14} className="command-spinner" aria-hidden />Uploading to storage…</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-label="Choose a file"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }} />
    </section>
  );
}
