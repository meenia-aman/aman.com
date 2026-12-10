"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireAdmin, type EditorState } from "@/lib/admin";
import { mediaReferences } from "@/lib/article-media";
import { text } from "@/lib/editor-fields";
import { entryRepository } from "@/repositories/entries";
import { postgresErrorCode } from "@/repositories/postgres-error";
import { drainObjectDeletesQuietly } from "@/repositories/storage-cleanup";
import { fieldErrors, uuidSchema, versionSchema } from "@/validation/common";
import { parseEntryForm } from "@/validation/entry";

export async function saveEntry(id: string | null, _previous: EditorState, form: FormData): Promise<EditorState> {
  await requireAdmin();
  const parsed = parseEntryForm(form);
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  if (parsed.data.kind === "experience") return { error: "Manage work experience in the Work dashboard." };
  if (id !== null && !uuidSchema.safeParse(id).success) return { error: "Entry not found." };
  const version = versionSchema.safeParse(text(form, "version"));
  if (id !== null && !version.success) return { error: "Reload the entry before editing." };

  const { body, coverMediaId } = parsed.data;
  const references = [...new Set([...mediaReferences(body), ...(coverMediaId ? [coverMediaId] : [])])];
  if (id === null && references.length) return { fields: { body: ["Save the draft before adding its media."] } };

  let savedId: string;
  try {
    const target = id !== null && version.success
      ? await entryRepository.update(id, version.data, parsed.data, references)
      : await entryRepository.create(parsed.data);
    if (target === "missing-media") return { error: "A figure or cover is missing or belongs to a different entry. Choose it again from Article media." };
    if (!target) return { error: "This entry changed in another tab. Reload the page before saving again." };
    savedId = target.id;
  } catch (error) {
    if (postgresErrorCode(error) === "23505") return { fields: { slug: ["This URL is already in use in the selected section."] } };
    console.error("Entry save failed.", postgresErrorCode(error));
    return { error: "The entry could not be saved. Try again." };
  }

  revalidatePath("/", "layout");
  redirect(`/admin/entries/${savedId}?saved=1`);
}

export async function deleteEntry(id: string, version: number, _previous: EditorState, form: FormData): Promise<EditorState> {
  await requireAdmin();
  if (form.get("confirm") !== "on") return { error: "Confirm deletion before continuing." };
  if (!uuidSchema.safeParse(id).success || !versionSchema.safeParse(version).success) return { error: "Entry not found." };

  let article: boolean;
  try {
    const removed = await entryRepository.delete(id, version);
    if (!removed) return { error: "This entry changed in another tab. Reload the page before deleting." };
    article = removed.kind === "article";
    after(drainObjectDeletesQuietly);
  } catch (error) {
    console.error("Entry delete failed.", postgresErrorCode(error));
    return { error: "The entry could not be deleted. Try again." };
  }

  revalidatePath("/", "layout");
  redirect(article ? "/admin/blog?deleted=1" : "/admin?deleted=1");
}
