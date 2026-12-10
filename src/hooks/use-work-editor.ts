"use client";

import { useActionState, useState } from "react";
import { removeWork, saveWork } from "@/app/admin/actions/work";
import type { Work } from "@/lib/content-model";
import { fieldProps, linkText, toSlug, type ControlEvent } from "@/lib/editor-fields";

export function useWorkEditor(work?: Work) {
  const [values, setValues] = useState<Record<string, string>>({
    employer: work?.employer ?? "", role: work?.role ?? "", slug: work?.slug ?? "", period: work?.period ?? "",
    location: work?.location ?? "", technologies: work?.technologies.join(", ") ?? "",
    sortOrder: String(work?.sortOrder ?? 100), status: work?.status ?? "draft",
    summary: work?.summary ?? "", body: work?.body ?? "", links: work ? linkText(work.links) : "",
  });
  const [state, action, saving] = useActionState(saveWork.bind(null, work?.id ?? null), {});
  const [slugEdited, setSlugEdited] = useState(Boolean(work));

  function update(event: ControlEvent) {
    const { name, value } = event.currentTarget;
    if (name === "slug") setSlugEdited(true);
    setValues((old) => ({
      ...old, [name]: value,
      ...(name === "employer" && !slugEdited ? { slug: toSlug(value) } : {}),
    }));
  }

  return { state, action, saving, input: (name: string, hint?: boolean) => fieldProps(name, values, state.fields, update, hint) };
}

export function useDeleteWork(work: Work) {
  return useActionState(removeWork.bind(null, work.id, work.version), {});
}
