export const maxMediaUpload = 4 * 1024 * 1024;
export const maxSceneBytes = 2 * 1024 * 1024;
export const maxMediaPerEntry = 30;

export type ArticleMedia = {
  id: string;
  alt: string;
  caption: string;
  drawing: boolean;
  width: number;
  height: number;
  sceneContext: string[];
};

export function supportsMedia(kind: string) {
  return kind === "article" || kind === "note" || kind === "paper";
}

export function mediaPath(id: string) {
  return `/media/${id}`;
}

export function mediaIdFromPath(path?: string) {
  return path?.match(/^\/media\/([a-f0-9-]{36})$/i)?.[1];
}

export function mediaReferences(markdown: string) {
  return [...new Set([...markdown.matchAll(/\/media\/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})(?![a-f0-9-])/gi)]
    .map((match) => match[1].toLowerCase()))];
}

export function figureMarkdown(asset: ArticleMedia) {
  const alt = asset.alt.replace(/[\\\[\]]/g, "\\$&");
  const caption = asset.caption.replace(/[\\"]/g, "\\$&");
  return `![${alt}](${mediaPath(asset.id)}${caption ? ` "${caption}"` : ""})`;
}
