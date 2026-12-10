import { Braces, CircleDot, CornerDownRight, Terminal, Waypoints } from "lucide-react";
import { mediaPath, type ArticleMedia } from "@/lib/article-media";

export function ArticleCover({ cover }: { cover?: Pick<ArticleMedia, "id" | "width" | "height" | "alt"> }) {
  if (cover) {
    return (
      <div className="article-cover article-cover-upload">
        {/* The media route handles publication visibility and serves the processed image. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={mediaPath(cover.id)} alt={cover.alt} width={cover.width} height={cover.height} decoding="async" />
      </div>
    );
  }
  return (
    <div className="article-cover article-cover-default" aria-hidden>
      <span className="cover-coordinates"><CircleDot size={14} /><span /><CircleDot size={14} /></span>
      <span className="cover-shape cover-terminal"><Terminal size={31} strokeWidth={1.4} /></span>
      <span className="cover-shape cover-core"><Waypoints size={57} strokeWidth={1.15} /></span>
      <span className="cover-shape cover-code"><Braces size={28} strokeWidth={1.5} /></span>
      <CornerDownRight size={26} strokeWidth={1.15} className="cover-connector" />
    </div>
  );
}
