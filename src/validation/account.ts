import { z } from "zod";
import { maxPasswordLength, newPasswordLength } from "@/lib/account-policy";

export const adminEmail = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const signInCredentials = z.object({
  email: adminEmail,
  password: z.string().min(1).max(maxPasswordLength),
});

export const bootstrapAdminSchema = z.tuple([z.string().trim().min(1).max(80), adminEmail]);

export const passwordForm = z.object({
  currentPassword: z.string().min(1, "Enter your current password.").max(maxPasswordLength),
  newPassword: z.string().min(newPasswordLength, `Use at least ${newPasswordLength} characters.`).max(maxPasswordLength),
  confirmation: z.string().max(maxPasswordLength),
}).superRefine((values, context) => {
  if (values.confirmation !== values.newPassword) {
    context.addIssue({ code: "custom", path: ["confirmation"], message: "The new passwords must match." });
  }
  if (values.currentPassword === values.newPassword) {
    context.addIssue({ code: "custom", path: ["newPassword"], message: "Choose a different password." });
  }
});
