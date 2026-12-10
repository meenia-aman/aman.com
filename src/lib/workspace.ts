// Shared by the database schema, validation, server routes, and the admin UI.
export const workspaceItemKinds = ["note", "canvas", "file"] as const;
export type WorkspaceItemKind = (typeof workspaceItemKinds)[number];

export const workspaceRefTypes = ["embed_note", "embed_block", "embed_canvas", "link"] as const;
export type WorkspaceRefType = (typeof workspaceRefTypes)[number];

const megabyte = 1024 * 1024;

/** What a presigned upload is for. Each purpose fixes the item kind, item field, allowed types, and size cap. */
export const uploadPurposes = {
  "note-content": { kind: "note", field: "content", types: ["application/json"], maxBytes: 5 * megabyte },
  "canvas-scene": { kind: "canvas", field: "content", types: ["application/vnd.excalidraw+json", "application/json"], maxBytes: 15 * megabyte },
  "canvas-preview": { kind: "canvas", field: "preview", types: ["image/webp", "image/png"], maxBytes: 5 * megabyte },
  "file": { kind: "file", field: "content", types: null, maxBytes: 25 * megabyte },
} as const satisfies Record<string, {
  kind: WorkspaceItemKind;
  field: "content" | "preview";
  types: readonly string[] | null;
  maxBytes: number;
}>;
export type UploadPurpose = keyof typeof uploadPurposes;

/**
 * Images pasted into a canvas are stored once per SHA-256 hash and shared between canvases.
 * The scene keeps only the hash, so it stays small.
 */
export const canvasAssetRule = {
  types: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"],
  maxBytes: 10 * megabyte,
} as const;

/** Uploads that are never committed are deleted after this delay. */
export const pendingUploadTtlMs = 24 * 60 * 60 * 1000;

// JSON shapes returned by /api/admin/workspace/*. Dates arrive as ISO strings.
export type FolderJson = { id: string; parentId: string | null; name: string; sortOrder: number; updatedAt: string };
export type ItemSummaryJson = {
  id: string; folderId: string | null; kind: WorkspaceItemKind; title: string; pinned: boolean; sortOrder: number;
  version: number; updatedAt: string;
};
export type TreeJson = { folders: FolderJson[]; items: ItemSummaryJson[] };
export type ItemJson = ItemSummaryJson & {
  fileName: string | null; mimeType: string | null; byteSize: number; tags: string[];
  archivedAt: string | null; createdAt: string; hasContent: boolean; hasPreview: boolean;
};
export type ItemWithUrlsJson = Omit<ItemJson, "hasContent" | "hasPreview"> & { contentUrl: string | null; previewUrl: string | null };
export type SearchResultJson = ItemSummaryJson & { snippet: string };
export type BacklinkJson = { sourceItemId: string; title: string; kind: WorkspaceItemKind; targetBlockId: string | null; refType: WorkspaceRefType };
export type PresignJson = { objectKey: string; uploadUrl?: string; headers?: Record<string, string>; exists?: boolean };
