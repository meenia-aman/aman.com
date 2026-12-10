"use client";

import { useAdminLogin, useChangePassword } from "@/hooks/use-admin-account-forms";
import { maxPasswordLength, newPasswordLength } from "@/lib/account-policy";
import { Button } from "./ui/button";

export function AdminLoginForm() {
  const { state, action, pending, email, setEmail } = useAdminLogin();
  return (
    <form action={action} className="account-form">
      {state.error && <div className="form-error" role="alert">{state.error}</div>}
      <label className="field" htmlFor="login-email">Email
        <input id="login-email" name="email" type="email" autoComplete="username" value={email}
          onChange={(event) => setEmail(event.target.value)} maxLength={254} required />
      </label>
      <label className="field" htmlFor="login-password">Password
        <input id="login-password" name="password" type="password" autoComplete="current-password" maxLength={maxPasswordLength} required />
      </label>
      <Button disabled={pending} type="submit">{pending ? "Signing in…" : "Sign in"}</Button>
    </form>
  );
}

const passwordFields = [
  { name: "currentPassword", label: "Current password", autocomplete: "current-password" },
  { name: "newPassword", label: "New password", autocomplete: "new-password", hint: `Use at least ${newPasswordLength} characters.` },
  { name: "confirmation", label: "Confirm new password", autocomplete: "new-password" },
] as const;

export function ChangePasswordForm() {
  const [state, action, pending] = useChangePassword();
  return (
    <form action={action} className="account-form">
      {state.error && <div className="form-error" role="alert">{state.error}</div>}
      {passwordFields.map((field) => {
        const error = state.fields?.[field.name]?.[0];
        const description = error ? `${field.name}-error` : "hint" in field ? `${field.name}-hint` : undefined;
        return (
          <div className="field" key={field.name}>
            <label htmlFor={field.name}>{field.label}</label>
            <input id={field.name} name={field.name} type="password" autoComplete={field.autocomplete}
              minLength={field.name === "currentPassword" ? undefined : newPasswordLength}
              maxLength={maxPasswordLength} aria-invalid={Boolean(error)} aria-describedby={description} required />
            {"hint" in field && <small id={`${field.name}-hint`}>{field.hint}</small>}
            {error && <small id={`${field.name}-error`} className="field-error" role="alert">{error}</small>}
          </div>
        );
      })}
      <Button disabled={pending} type="submit">{pending ? "Changing password…" : "Change password"}</Button>
    </form>
  );
}
