import type { Element } from "hast";
import type { ReactNode } from "react";
import { mediaIdFromPath } from "@/lib/article-media";

export function MediaParagraph({ node, children }: { node?: Element; children?: ReactNode }) {
  const image = node?.children[0];
  if (node?.children.length !== 1 || image?.type !== "element" || image.tagName !== "img" ||
    !mediaIdFromPath(String(image.properties.src ?? ""))) {
    return <p>{children}</p>;
  }
  return (
    <figure className="article-figure">
      {children}
      {typeof image.properties.title === "string" && image.properties.title && <figcaption>{image.properties.title}</figcaption>}
    </figure>
  );
}

export type ImageSizes = Record<string, { width: number; height: number }>;

export function ArticleImage({ src, alt, sizes }: { src?: string | Blob; alt?: string; sizes?: ImageSizes }) {
  if (typeof src !== "string" || !src) return <span>{alt}</span>;
  const id = mediaIdFromPath(src);
  const aspect = id ? sizes?.[id] : undefined;
  // Article authors can use both stored media and external Markdown image URLs.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt ?? ""} width={aspect?.width} height={aspect?.height} loading="lazy" decoding="async" />;
}
