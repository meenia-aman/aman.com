"use client";

import { Save } from "lucide-react";
import { useProfileEditor } from "@/hooks/use-profile-editor";
import type { Profile } from "@/lib/content-model";
import { Field, FormFeedback } from "./editor-field";
import { MarkdownEditor } from "./markdown-editor";
import { Button } from "./ui/button";

export function ProfileEditor({ siteOrigin, profile, version }: { siteOrigin: string; profile: Profile; version: number }) {
  const { state, action, pending, values, errors, field, update } = useProfileEditor(profile);

  return (
    <form className="editing-form" action={action} aria-busy={pending}>
      <input type="hidden" name="version" value={version} />
      <FormFeedback state={state} />
      <div className="editor-fields">
        <Field name="name" label="Name" error={errors?.name}><input {...field("name")} maxLength={80} required /></Field>
        <Field name="role" label="Role" error={errors?.role}><input {...field("role")} maxLength={100} required /></Field>
        <Field name="location" label="Location" error={errors?.location}><input {...field("location")} maxLength={100} /></Field>
        <Field name="portrait" label="Portrait URL" error={errors?.portrait}><input {...field("portrait")} maxLength={2048} /></Field>
      </div>
      <Field name="intro" label="Homepage introduction" error={errors?.intro}><textarea {...field("intro")} maxLength={320} rows={3} required /></Field>
      <Field name="interests" label="Interests" hint="Separate interests with commas." error={errors?.interests}><input {...field("interests", true)} maxLength={1200} /></Field>
      <MarkdownEditor siteOrigin={siteOrigin} name="bio" value={values.bio} onChange={update} error={errors?.bio} />
      <Field name="links" label="Profiles and contact links" hint="One per line in Label | URL format." error={errors?.links}><textarea {...field("links", true)} rows={6} /></Field>
      <Button type="submit" disabled={pending}><Save aria-hidden />{pending ? "Saving…" : "Save profile"}</Button>
    </form>
  );
}

