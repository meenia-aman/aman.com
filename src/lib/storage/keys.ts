// R2 keys are built from immutable ids so renames and moves never touch storage.
export const mediaImageType = "image/webp";
export const sceneType = "application/vnd.excalidraw+json";

export function mediaImageKey(entryId: string, mediaId: string) {
  return `media/${entryId}/${mediaId}/image.webp`;
}

export function mediaSceneKey(entryId: string, mediaId: string) {
  return `media/${entryId}/${mediaId}/scene.excalidraw`;
}
