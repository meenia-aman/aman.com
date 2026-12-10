// R2 keys are built from immutable ids so renames and moves never touch storage.
export const mediaImageType = "image/webp";
export const sceneType = "application/vnd.excalidraw+json";

export function mediaImageKey(entryId: string, mediaId: string) {
  return `media/${entryId}/${mediaId}/image.webp`;
}

export function mediaSceneKey(entryId: string, mediaId: string) {
  return `media/${entryId}/${mediaId}/scene.excalidraw`;
}

const workspaceDirs = { note: "notes", canvas: "canvases", file: "files" } as const;

/** Each upload gets a fresh revision id so a saved key never changes content. */
export function workspaceObjectKey(kind: keyof typeof workspaceDirs, itemId: string, revisionId: string, field: "content" | "preview") {
  const base = `workspace/${workspaceDirs[kind]}/${itemId}/${revisionId}`;
  if (field === "preview") return `${base}.preview`;
  return kind === "note" ? `${base}.blocks.json` : kind === "canvas" ? `${base}.excalidraw` : base;
}

export function workspaceItemPrefix(kind: keyof typeof workspaceDirs, itemId: string) {
  return `workspace/${workspaceDirs[kind]}/${itemId}/`;
}

/** Images pasted into canvases and notes, stored once per SHA-256 and shared. */
export function assetKey(sha256: string) {
  return `workspace/assets/${sha256}`;
}
