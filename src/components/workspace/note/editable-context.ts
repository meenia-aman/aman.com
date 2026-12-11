"use client";

import type { Editor } from "@tiptap/core";
import { createContext, useContext } from "react";

/** Overrides `editor.isEditable` inside React node views so toggling preview re-renders them without emitting editor updates. */
export const NoteEditableContext = createContext<boolean | undefined>(undefined);

export function useNoteEditable(editor: Editor) {
  const editable = useContext(NoteEditableContext);
  return editable ?? editor.isEditable;
}
