"use client";

import { useActionState, useState } from "react";
import { saveProfile } from "@/app/admin/actions/profile";
import type { Profile } from "@/lib/content-model";
import { fieldProps, linkText, type ControlEvent } from "@/lib/editor-fields";

export function useProfileEditor(profile: Profile) {
  const [state, action, pending] = useActionState(saveProfile, {});
  const [values, setValues] = useState<Record<string, string>>({
    ...profile, interests: profile.interests.join(", "), links: linkText(profile.links),
  });
  const errors = state.fields;
  const field = (name: string, hint?: boolean) => fieldProps(name, values, errors, update, hint);
  function update(event: ControlEvent) {
    const { name, value } = event.target;
    setValues((old) => ({ ...old, [name]: value }));
  }

  return { state, action, pending, values, errors, field, update };
}
