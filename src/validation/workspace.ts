import { z } from "zod";
import { assetRule, uploadPurposes, workspaceItemKinds, workspaceRefTypes, type UploadPurpose } from "@/lib/workspace";
import { tags, uuidSchema, versionSchema } from "./common";

const oneLine = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\r\n\t/\\]+$/, "Use one line without slashes.");
const sortOrder = z.number().int().min(0).max(1_000_000);
const mimeType = z.string().trim().toLowerCase().max(127)
  .regex(/^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/, "Use a valid MIME type.");
const sha256 = z.string().regex(/^[0-9a-f]{64}$/, "Use a lowercase hex SHA-256 hash.");
const fileName = z.string().trim().min(1).max(200).regex(/^[^\r\n\t/\\"]+$/, "Use a file name without slashes or quotes.");

export const workspaceIdParams = z.object({ id: uuidSchema });
export const emptyRequest = z.object({});

export const createFolderSchema = z.object({
  name: oneLine(80),
  parentId: uuidSchema.nullable().default(null),
}).strict();

export const updateFolderSchema = z.object({
  name: oneLine(80).optional(),
  parentId: uuidSchema.nullable().optional(),
  sortOrder: sortOrder.optional(),
  archived: z.boolean().optional(),
}).strict().refine((patch) => Object.keys(patch).length > 0, "Change at least one field.");

export const createItemSchema = z.object({
  kind: z.enum(workspaceItemKinds),
  title: z.string().trim().min(1).max(160),
  folderId: uuidSchema.nullable().default(null),
  fileName: fileName.optional(),
}).strict();

const refSchema = z.object({
  targetItemId: uuidSchema,
  targetBlockId: z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/).nullable().default(null),
  refType: z.enum(workspaceRefTypes),
}).strict();

export const updateItemSchema = z.object({
  version: versionSchema,
  title: z.string().trim().min(1).max(160).optional(),
  folderId: uuidSchema.nullable().optional(),
  fileName: fileName.optional(),
  tags: tags.optional(),
  pinned: z.boolean().optional(),
  sortOrder: sortOrder.optional(),
  archived: z.boolean().optional(),
  // A committed upload from POST /api/admin/storage/presign, with the text and references derived from it.
  content: z.object({
    key: z.string().max(200),
    searchText: z.string().max(50_000).default(""),
    refs: z.array(refSchema).max(500).default([]),
    // Canvas images presigned since the last save, by SHA-256. Notes derive theirs on the server.
    assets: z.array(sha256).max(200).default([]),
  }).strict().optional(),
  previewKey: z.string().max(200).nullable().optional(),
}).strict();

export const purgeItemSchema = z.object({ id: uuidSchema, version: versionSchema });

const assetPresignSchema = z.object({
  itemId: uuidSchema,
  purpose: z.literal("asset"),
  sha256,
  contentType: z.enum(assetRule.types),
  byteSize: z.number().int().positive().max(assetRule.maxBytes, `Keep images under ${assetRule.maxBytes / 1024 / 1024} MB.`),
}).strict();

const itemPresignSchema = z.object({
  itemId: uuidSchema,
  purpose: z.enum(Object.keys(uploadPurposes) as [UploadPurpose, ...UploadPurpose[]]),
  contentType: mimeType,
  byteSize: z.number().int().positive(),
}).strict().superRefine(({ purpose, contentType, byteSize }, ctx) => {
  const rule = uploadPurposes[purpose];
  const types: readonly string[] | null = rule.types;
  if (types && !types.includes(contentType)) {
    ctx.addIssue({ code: "custom", path: ["contentType"], message: `Use ${types.join(" or ")}.` });
  }
  if (byteSize > rule.maxBytes) {
    ctx.addIssue({ code: "custom", path: ["byteSize"], message: `Keep this upload under ${rule.maxBytes / 1024 / 1024} MB.` });
  }
});

export const presignSchema = z.union([assetPresignSchema, itemPresignSchema]);
export const assetParams = z.object({ sha256 });
export const assetUrlsSchema = z.object({ hashes: z.array(sha256).min(1).max(200) }).strict();

export const workspaceSearchSchema = z.string().nullable().transform((query) => query?.trim().slice(0, 100) ?? "");

export const folderPatchRequest = z.object({ params: workspaceIdParams, body: updateFolderSchema });
export const itemPatchRequest = z.object({ params: workspaceIdParams, body: updateItemSchema });

/** PUT /api/admin/storage/relay: an upload sent through the app, described by its headers. */
export const relayRequest = z.object({
  key: z.string().min(1).max(200),
  contentType: z.string().trim().toLowerCase().max(127),
  byteSize: z.coerce.number().int().nonnegative(),
});
