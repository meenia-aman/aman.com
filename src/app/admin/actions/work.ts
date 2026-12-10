"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, type EditorState } from "@/lib/admin";
import { text } from "@/lib/editor-fields";
import { postgresErrorCode } from "@/repositories/postgres-error";
import { workRepository } from "@/repositories/work";
import { fieldErrors, uuidSchema, versionSchema } from "@/validation/common";
import { parseWorkForm } from "@/validation/work";

export async function saveWork(id: string | null, _previous: EditorState, form: FormData): Promise<EditorState> {
  await requireAdmin();
  const result = parseWorkForm(form);
  if (!result.success) return { fields: fieldErrors(result.error) };
  const version = versionSchema.safeParse(text(form, "version"));
  if (id !== null && (!uuidSchema.safeParse(id).success || !version.success)) return { error: "Reload this role before saving." };

  let savedId: string;
  try {
    const saved = id !== null && version.success
      ? await workRepository.update(id, version.data, result.data)
      : await workRepository.create(result.data);
    if (!saved) return { error: "This role changed in another tab. Reload it before saving." };
    savedId = saved.id;
  } catch (error) {
    if (postgresErrorCode(error) === "23505") return { fields: { slug: ["A role already uses this URL slug."] } };
    return { error: "The role could not be saved. Try again." };
  }

  revalidatePath("/", "layout");
  redirect(`/admin/work/${savedId}?saved=1`);
}

export async function removeWork(id: string, version: number, _previous: EditorState, form: FormData): Promise<EditorState> {
  await requireAdmin();
  if (form.get("confirm") !== "on" || !uuidSchema.safeParse(id).success || !versionSchema.safeParse(version).success) {
    return { error: "Confirm the deletion to continue." };
  }
  try {
    if (!(await workRepository.delete(id, version))) return { error: "This role changed in another tab. Reload it before deleting." };
  } catch {
    return { error: "The role could not be deleted. Try again." };
  }

  revalidatePath("/", "layout");
  redirect("/admin/work?deleted=1");
}
