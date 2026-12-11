import { sql } from "drizzle-orm";
import { type AnyPgColumn, boolean, check, customType, date, foreignKey, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { kinds, statuses, visuals, type ContentLink, type Profile } from "../lib/content-model";
import { workspaceItemKinds, workspaceRefTypes } from "../lib/workspace";

export const kind = pgEnum("content_kind", kinds);
export const status = pgEnum("content_status", statuses);
export const visual = pgEnum("content_visual", visuals);

export const entries = pgTable("entries", {
  id: uuid().defaultRandom().primaryKey(),
  kind: kind().notNull(),
  slug: text().notNull(),
  title: text().notNull(),
  summary: text().notNull(),
  body: text().notNull().default(""),
  status: status().notNull().default("draft"),
  visual: visual().notNull().default("none"),
  label: text().notNull().default(""),
  period: text().notNull().default(""),
  contentDate: date("content_date"),
  tags: text().array().notNull().default(sql`'{}'::text[]`),
  links: jsonb().$type<ContentLink[]>().notNull().default([]),
  featured: boolean().notNull().default(false),
  articleCategory: text("article_category").notNull().default(""),
  technologies: text().array().notNull().default(sql`'{}'::text[]`),
  takeaways: text().array().notNull().default(sql`'{}'::text[]`),
  coverMediaId: uuid("cover_media_id"),
  // The workspace note this entry was last imported from. Admin-only; never shown publicly.
  sourceItemId: uuid("source_item_id").references((): AnyPgColumn => workspaceItems.id, { onDelete: "set null" }),
  sortOrder: integer("sort_order").notNull().default(100),
  version: integer().notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique("entries_kind_slug_unique").on(table.kind, table.slug),
  uniqueIndex("entries_shared_section_slug_unique").on(sql`(case
    when ${table.kind} in ('note', 'paper') then 'knowledge'
    when ${table.kind} in ('experience', 'education') then 'about'
    else null end)`, table.slug),
  index("entries_public_order").on(table.status, table.kind, table.sortOrder, table.contentDate),
  check("entries_slug_format", sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
]);

export const siteProfile = pgTable("site_profile", {
  id: text().primaryKey(),
  data: jsonb().$type<Profile>().notNull(),
  version: integer().notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

const bytes = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

export const articleMedia = pgTable("article_media", {
  id: uuid().defaultRandom().primaryKey(),
  entryId: uuid("entry_id").notNull().references(() => entries.id, { onDelete: "cascade" }),
  alt: text().notNull(),
  caption: text().notNull().default(""),
  // Legacy inline storage. New rows store their bytes in R2; the backfill moves old rows.
  image: bytes(),
  width: integer().notNull(),
  height: integer().notNull(),
  scene: text(),
  imageKey: text("image_key"),
  imageBytes: integer("image_bytes"),
  sceneKey: text("scene_key"),
  sceneBytes: integer("scene_bytes"),
  sceneContext: text("scene_context").array().notNull().default(sql`'{}'::text[]`),
  // What a figure imported from the workspace was copied from (`asset:<sha256>` or `canvas:<previewKey>`), so re-imports reuse it.
  sourceKey: text("source_key"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("article_media_entry").on(table.entryId, table.createdAt),
  check("article_media_dimensions", sql`${table.width} > 0 AND ${table.height} > 0`),
  check("article_media_image_stored", sql`${table.image} IS NOT NULL OR ${table.imageKey} IS NOT NULL`),
]);

export const r2CleanupQueue = pgTable("r2_cleanup_queue", {
  id: uuid().defaultRandom().primaryKey(),
  objectKey: text("object_key").notNull().unique(),
  deleteAfter: timestamp("delete_after", { withTimezone: true }).notNull().defaultNow(),
  attempts: integer().notNull().default(0),
  lastError: text("last_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("r2_cleanup_queue_due").on(table.deleteAfter),
]);

export const adminAccounts = pgTable("admin_accounts", {
  id: uuid().defaultRandom().primaryKey(),
  singleton: boolean().notNull().default(true),
  name: text().notNull(),
  email: text().notNull(),
  passwordHash: text("password_hash").notNull(),
  sessionVersion: integer("session_version").notNull().default(1),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lastFailedAt: timestamp("last_failed_at", { withTimezone: true }),
}, (table) => [
  unique("admin_accounts_singleton_unique").on(table.singleton),
  check("admin_accounts_singleton_true", sql`${table.singleton}`),
  check("admin_accounts_email_lowercase", sql`${table.email} = lower(${table.email})`),
]);

export const workExperience = pgTable("work_experience", {
  id: uuid().defaultRandom().primaryKey(),
  slug: text().unique().notNull(),
  employer: text().notNull(),
  role: text().notNull(),
  location: text().notNull().default(""),
  period: text().notNull().default(""),
  summary: text().notNull(),
  body: text().notNull().default(""),
  technologies: text().array().notNull().default(sql`'{}'::text[]`),
  links: jsonb().$type<ContentLink[]>().notNull().default([]),
  status: status().notNull().default("draft"),
  sortOrder: integer("sort_order").notNull().default(100),
  version: integer().notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("work_experience_slug_format", sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
]);

export const workspaceItemKind = pgEnum("workspace_item_kind", workspaceItemKinds);
export const workspaceRefType = pgEnum("workspace_ref_type", workspaceRefTypes);

export const workspaceFolders = pgTable("workspace_folders", {
  id: uuid().defaultRandom().primaryKey(),
  parentId: uuid("parent_id"),
  name: text().notNull(),
  sortOrder: integer("sort_order").notNull().default(100),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  foreignKey({ columns: [table.parentId], foreignColumns: [table.id], name: "workspace_folders_parent_fk" }).onDelete("cascade"),
  uniqueIndex("workspace_folders_sibling_name").on(
    sql`coalesce(${table.parentId}, '00000000-0000-0000-0000-000000000000'::uuid)`, sql`lower(${table.name})`,
  ).where(sql`${table.archivedAt} is null`),
  check("workspace_folders_not_own_parent", sql`${table.parentId} is distinct from ${table.id}`),
]);

export const workspaceItems = pgTable("workspace_items", {
  id: uuid().defaultRandom().primaryKey(),
  // Restrict: purging a folder must delete its items explicitly so their R2 keys are queued.
  folderId: uuid("folder_id").references(() => workspaceFolders.id, { onDelete: "restrict" }),
  kind: workspaceItemKind().notNull(),
  title: text().notNull(),
  contentKey: text("content_key"),
  previewKey: text("preview_key"),
  fileName: text("file_name"),
  mimeType: text("mime_type"),
  byteSize: integer("byte_size").notNull().default(0),
  tags: text().array().notNull().default(sql`'{}'::text[]`),
  searchText: text("search_text").notNull().default(""),
  pinned: boolean().notNull().default(false),
  publishedEntryId: uuid("published_entry_id").references(() => entries.id, { onDelete: "set null" }),
  sortOrder: integer("sort_order").notNull().default(100),
  version: integer().notNull().default(1),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("workspace_items_folder").on(table.folderId, table.sortOrder),
  index("workspace_items_recent").on(table.updatedAt),
  index("workspace_items_search").using("gin", sql`to_tsvector('simple', ${table.title} || ' ' || ${table.searchText})`),
  index("workspace_items_tags").using("gin", table.tags),
]);

export const workspaceItemRefs = pgTable("workspace_item_refs", {
  id: uuid().defaultRandom().primaryKey(),
  sourceItemId: uuid("source_item_id").notNull().references(() => workspaceItems.id, { onDelete: "cascade" }),
  targetItemId: uuid("target_item_id").notNull().references(() => workspaceItems.id, { onDelete: "cascade" }),
  targetBlockId: text("target_block_id"),
  refType: workspaceRefType("ref_type").notNull(),
}, (table) => [
  unique("workspace_item_refs_unique").on(table.sourceItemId, table.targetItemId, table.targetBlockId, table.refType).nullsNotDistinct(),
  index("workspace_item_refs_target").on(table.targetItemId),
]);

/** Images in workspace/assets/<sha256> whose bytes the server has hashed and checked. Shared by canvases and notes. */
export const workspaceAssets = pgTable("workspace_assets", {
  sha256: text().primaryKey(),
  byteSize: integer("byte_size").notNull(),
  mimeType: text("mime_type").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("workspace_assets_sha256_format", sql`${table.sha256} ~ '^[0-9a-f]{64}$'`),
]);
