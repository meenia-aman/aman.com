"use server";

import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { authReady, signIn, signOut } from "@/auth";
import { requireAdmin, type EditorState } from "@/lib/admin";
import { authenticateAdmin } from "@/lib/admin-account";
import { text } from "@/lib/editor-fields";
import { hashPassword } from "@/lib/password";
import { adminAccountRepository } from "@/repositories/admin-accounts";
import { passwordForm, signInCredentials } from "@/validation/account";
import { fieldErrors } from "@/validation/common";

export async function login(_previous: EditorState, form: FormData): Promise<EditorState> {
  if (!authReady()) return { error: "Sign-in is unavailable." };
  const parsed = signInCredentials.safeParse({ email: text(form, "email"), password: text(form, "password") });
  if (!parsed.success) return { error: "Enter a valid email address and password." };
  try {
    await signIn("credentials", { ...parsed.data, redirectTo: "/admin" });
  } catch (error) {
    if (!(error instanceof AuthError)) throw error;
    return { error: error.type === "CredentialsSignin"
      ? "Sign-in failed. Check your email and password. After several attempts, wait a minute and try again."
      : "Sign-in is unavailable. Try again shortly." };
  }
  return {};
}

export async function logout() {
  await requireAdmin();
  await signOut({ redirectTo: "/" });
}

export async function changePassword(_previous: EditorState, form: FormData): Promise<EditorState> {
  const account = await requireAdmin();
  const parsed = passwordForm.safeParse({
    currentPassword: text(form, "currentPassword"), newPassword: text(form, "newPassword"),
    confirmation: text(form, "confirmation"),
  });
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };

  let updated: boolean;
  try {
    const verified = await authenticateAdmin({ email: account.email, password: parsed.data.currentPassword });
    if (!verified || verified.sessionVersion !== account.sessionVersion) {
      return { error: "Could not verify your current password. After several attempts, wait a minute and try again." };
    }

    updated = await adminAccountRepository.updatePassword(
      account.id, account.sessionVersion, await hashPassword(parsed.data.newPassword),
    );
  } catch {
    return { error: "The password could not be changed. Try again." };
  }

  if (!updated) redirect("/admin/login");
  await signOut({ redirectTo: "/admin/login?changed=1" });
  return {};
}
