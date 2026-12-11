"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { itemPath, workspaceApi } from "@/lib/workspace-client";
import type { BacklinkJson } from "@/lib/workspace";
import { ItemIcon } from "./item-icon";

const refLabels: Record<BacklinkJson["refType"], string> = {
  embed_note: "embeds this", embed_block: "embeds a block", embed_canvas: "shows this canvas", link: "links here",
};

/** Notes that embed or link to this item. */
export function Backlinks({ itemId }: { itemId: string }) {
  const [links, setLinks] = useState<BacklinkJson[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    // A newer load or unmount cancels this request instead of just ignoring its answer.
    const controller = new AbortController();
    workspaceApi<BacklinkJson[]>(`/api/admin/workspace/items/${itemId}/backlinks`, "GET", undefined, { signal: controller.signal })
      .then((result) => { if (!cancelled) setLinks(result); }, () => { if (!cancelled) setLinks([]); });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [itemId]);

  if (!links?.length) return null;
  const unique = [...new Map(links.map((link) => [`${link.sourceItemId}|${link.refType}|${link.targetBlockId}`, link])).values()];
  return (
    <section className="workspace-backlinks" aria-labelledby="backlinks-heading">
      <h2 id="backlinks-heading">Referenced in</h2>
      <ul>
        {unique.map((link) => (
          <li key={`${link.sourceItemId}|${link.refType}|${link.targetBlockId}`}>
            <Link href={itemPath(link.sourceItemId)}><ItemIcon kind={link.kind} />{link.title}</Link>
            <span>{refLabels[link.refType]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
