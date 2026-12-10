"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, type EditorState } from "@/lib/admin";
import { text } from "@/lib/editor-fields";
import { postgresErrorCode } from "@/repositories/postgres-error";
import { profileRepository } from "@/repositories/profiles";
import { fieldErrors, versionSchema } from "@/validation/common";
import { parseProfileForm } from "@/validation/profile";

export async function saveProfile(_previous: EditorState, form: FormData): Promise<EditorState> {
  await requireAdmin();
  const parsed = parseProfileForm(form);
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const version = versionSchema.safeParse(text(form, "version"));
  if (!version.success) return { error: "Reload the profile before editing." };

  try {
    if (!(await profileRepository.update(version.data, parsed.data))) {
      return { error: "The profile changed in another tab. Reload the page before saving again." };
    }
  } catch (error) {
    console.error("Profile save failed.", postgresErrorCode(error));
    return { error: "The profile could not be saved. Try again." };
  }

  revalidatePath("/", "layout");
  redirect("/admin/profile?saved=1");
}
