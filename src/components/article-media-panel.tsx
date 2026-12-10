"use client";

import { Download, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useArticleMedia } from "@/hooks/use-article-media";
import { mediaPath, type ArticleMedia } from "@/lib/article-media";
import { ArticleImage } from "./article-image";
import { ArticleMediaDialog } from "./article-media-dialog";
import { Button } from "./ui/button";

export function ArticleMediaPanel({ entryId, title, body, assets, onInsert, onRemove, coverId, pastedDrawing, onDrawingConsumed }: {
  entryId?: string; title: string; body: string; assets: ArticleMedia[];
  onInsert: (asset: ArticleMedia, original?: ArticleMedia, replaceMarkup?: string) => void;
  coverId?: string; pastedDrawing?: string; onDrawingConsumed: () => void;
  onRemove: (id: string) => void;
}) {
  const {
    currentDialog, notice, error, removing, references, embeds, selectedEmbed,
    setEmbedChoice, setDialog, copyBrief, remove, markSaved,
  } = useArticleMedia({ title, body, assets, coverId, pastedDrawing, onRemove });

  return (
    <section className="article-media-panel" aria-label="Article media">
      <div className="article-media-header">
        <div><h2>Article media</h2><p className="muted">{entryId ? "Add figures with alt text and captions." : "Save this draft to start attaching figures."}</p></div>
        <div className="media-buttons">
          <Button type="button" size="sm" variant="outline" disabled={!entryId} onClick={() => setDialog({ drawing: false, replaceMarkup: selectedEmbed })}><ImagePlus aria-hidden />Add image</Button>
          <Button type="button" size="sm" variant="outline" disabled={!entryId} onClick={() => setDialog({ drawing: true, replaceMarkup: selectedEmbed })}><Pencil aria-hidden />Draw diagram</Button>
          <Button type="button" size="sm" variant="ghost" disabled={!body.trim() && !title.trim()} onClick={copyBrief}>Copy AI brief</Button>
        </div>
      </div>
      {embeds.length > 0 && <div className="field vault-embeds">
        <label htmlFor="vault-embed">Replace an Obsidian attachment</label>
        <select id="vault-embed" value={selectedEmbed ?? ""} onChange={(event) => setEmbedChoice(event.target.value)}>
          <option value="">Insert at the cursor</option>
          {embeds.map((embed) => <option key={embed.markup} value={embed.markup}>{embed.target}</option>)}
        </select>
        <small>Select a vault embed, then upload, draw, or insert its file.</small>
      </div>}
      {notice && <p className="media-notice" role="status">{notice}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {assets.length > 0 && <ul className="media-list">
        {assets.map((asset) => <li key={asset.id} className="media-item">
          <div className="media-thumb"><ArticleImage src={mediaPath(asset.id)} alt="" /></div>
          <div className="media-description"><b>{asset.alt}</b>{asset.caption && <span>{asset.caption}</span>}</div>
          <div className="media-buttons">
            <Button type="button" size="sm" variant="outline" onClick={() => onInsert(asset, undefined, selectedEmbed)}><Plus aria-hidden />Insert</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setDialog({ drawing: asset.drawing, original: asset })}>
              <Pencil aria-hidden />{asset.drawing ? "Edit drawing" : "Edit image"}
            </Button>
            {asset.drawing &&
              <Button asChild size="icon" variant="ghost">
                <a href={`/api/admin/media/${asset.id}`} download aria-label={`Download editable drawing: ${asset.alt}`} title="Download editable drawing"><Download aria-hidden /></a>
              </Button>}
            {coverId !== asset.id && !references.includes(asset.id) && <Button type="button" size="icon" variant="ghost" disabled={Boolean(removing)} onClick={() => remove(asset.id)}
              aria-label={`Delete attachment: ${asset.alt}`} title="Delete unused attachment"><Trash2 aria-hidden /></Button>}
          </div>
        </li>)}
      </ul>}
      {entryId && currentDialog && <ArticleMediaDialog entryId={entryId} drawing={currentDialog.drawing} original={currentDialog.original} pastedDrawing={pastedDrawing}
        onClose={() => { setDialog(undefined); onDrawingConsumed(); }} onSaved={(asset, original) => {
          onInsert(asset, original, currentDialog.replaceMarkup);
          markSaved();
        }} />}
    </section>
  );
}
