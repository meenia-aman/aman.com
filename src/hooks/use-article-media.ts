"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { mediaReferences, type ArticleMedia } from "@/lib/article-media";
import { vaultEmbeds } from "@/lib/obsidian";

type DialogState = { drawing: boolean; original?: ArticleMedia; replaceMarkup?: string };

export function useArticleMedia({ title, body, assets, coverId, pastedDrawing, onRemove }: {
  title: string; body: string; assets: ArticleMedia[];
  coverId?: string; pastedDrawing?: string; onRemove: (id: string) => void;
}) {
  const [dialog, setDialog] = useState<DialogState>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<string>();
  const references = mediaReferences(body);
  const deferredBody = useDeferredValue(body);
  const embeds = useMemo(() => vaultEmbeds(deferredBody), [deferredBody]);
  const [embedChoice, setEmbedChoice] = useState("");
  const selectedEmbed = embeds.find((embed) => embed.markup === embedChoice)?.markup;
  const currentDialog = pastedDrawing ? { drawing: true, replaceMarkup: selectedEmbed } : dialog;

  async function copyBrief() {
    const figures = [...new Set([...references, ...(coverId ? [coverId] : [])])].flatMap((id) => {
      const asset = assets.find((item) => item.id === id);
      if (!asset) return [];
      return [[
        `Figure: ${asset.alt}`,
        asset.caption && `Caption: ${asset.caption}`,
        asset.sceneContext.length > 0 && `Diagram text and connections: ${asset.sceneContext.join("; ")}`,
      ].filter(Boolean).join("\n")];
    });
    const brief = [
      "Help me revise this technical article for engineers. Use my draft and diagram details as source material. Preserve technical accuracy, flag missing information, and suggest where a figure would clarify the explanation. Finish with a short YouTube walkthrough outline that explains the diagrams in sequence.",
      `# ${title || "Untitled article"}`, body || "Draft to be written.",
      ...figures,
    ].join("\n\n");
    setError("");
    try {
      await navigator.clipboard.writeText(brief);
      setNotice("Writing and YouTube brief copied.");
    } catch {
      setNotice("");
      setError("Clipboard access is unavailable. Copy the draft from the Markdown editor.");
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this unused attachment?")) return;
    setError("");
    setNotice("");
    setRemoving(id);
    try {
      const response = await fetch(`/api/admin/media/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const message = await response.json().catch(() => ({}));
        if (response.status !== 404) throw new Error(message.error || "The attachment could not be deleted.");
      }
      onRemove(id);
      setNotice("Attachment deleted.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The attachment could not be deleted.");
    } finally {
      setRemoving(undefined);
    }
  }

  function markSaved() {
    setError("");
    setNotice("Figure ready. Save the entry to keep the change.");
  }

  return { currentDialog, notice, error, removing, references, embeds, selectedEmbed, setEmbedChoice, setDialog, copyBrief, remove, markSaved };
}
