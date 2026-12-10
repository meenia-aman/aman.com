import type { ReactNode } from "react";
import type { EditorState } from "@/lib/admin";

export function Field({ name, label, error, hint, children }: {
  name: string; label: string; error?: string[]; hint?: string; children: ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      {children}
      {hint && <small id={`${name}-hint`}>{hint}</small>}
      {error && <small id={`${name}-error`} className="field-error" role="alert">{error.join(" ")}</small>}
    </div>
  );
}

export function FormFeedback({ state }: { state: EditorState }) {
  if (state.error) return <p className="form-error" role="alert">{state.error}</p>;
  if (state.fields) return <p className="form-error" role="alert">Review the highlighted fields and save again.</p>;
  return null;
}

