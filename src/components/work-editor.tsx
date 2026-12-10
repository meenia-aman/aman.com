"use client";

import { Save, Trash2 } from "lucide-react";
import { useDeleteWork, useWorkEditor } from "@/hooks/use-work-editor";
import { statuses, type Work } from "@/lib/content-model";
import { Button } from "./ui/button";

const fields = [
  { name: "employer", label: "Company", max: 120, required: true },
  { name: "role", label: "Role", max: 100, required: true },
  { name: "slug", label: "URL slug", max: 96, required: true },
  { name: "period", label: "Dates", max: 80, placeholder: "Aug 2024 – Present" },
  { name: "location", label: "Location", max: 100 },
  { name: "technologies", label: "Technologies", placeholder: "PostgreSQL, TypeScript" },
] as const;

export function WorkEditor({ work }: { work?: Work }) {
  const { state, action, saving, input } = useWorkEditor(work);

  function error(name: string) {
    const message = state.fields?.[name]?.[0];
    return message && <small className="field-error" id={`${name}-error`} role="alert">{message}</small>;
  }
  return (
    <form className="editing-form" action={action} aria-busy={saving}>
      {work && <input type="hidden" name="version" value={work.version} />}
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <div className="editor-fields">
        {fields.map((field) => (
          <div className="field" key={field.name}>
            <label htmlFor={field.name}>{field.label}</label>
            <input {...input(field.name)} maxLength={"max" in field ? field.max : 1200}
              required={"required" in field && field.required} placeholder={"placeholder" in field ? field.placeholder : undefined} />
            {error(field.name)}
          </div>
        ))}
        <div className="field"><label htmlFor="status">Publication status</label>
          <select {...input("status")}>{statuses.map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select>{error("status")}
        </div>
        <div className="field"><label htmlFor="sortOrder">Display order</label><input {...input("sortOrder")} type="number" min={0} max={9999} required />{error("sortOrder")}</div>
      </div>
      <div className="field"><label htmlFor="summary">Summary</label><textarea {...input("summary")} rows={2} maxLength={320} required />{error("summary")}</div>
      <div className="field"><label htmlFor="body">Responsibilities and outcomes</label>
        <textarea {...input("body", true)} rows={8} maxLength={40000} placeholder="- Built or improved a specific feature" />
        <small id="body-hint">Use Markdown bullets. The first four appear on the Work overview.</small>
        {error("body")}
      </div>
      <div className="field"><label htmlFor="links">Links</label><textarea {...input("links")} rows={3} placeholder="Company | https://example.com" />{error("links")}</div>
      <Button type="submit" disabled={saving}><Save aria-hidden />{saving ? "Saving…" : "Save role"}</Button>
    </form>
  );
}

export function DeleteWork({ work }: { work: Work }) {
  const [state, action, removing] = useDeleteWork(work);
  return (
    <details className="delete-panel">
      <summary>Delete role</summary>
      <form action={action}>
        {state.error && <p className="form-error" role="alert">{state.error}</p>}
        <label className="check-field"><input name="confirm" type="checkbox" required /> Permanently delete this role.</label>
        <Button type="submit" variant="outline" disabled={removing}><Trash2 aria-hidden />{removing ? "Deleting…" : "Delete role"}</Button>
      </form>
    </details>
  );
}
