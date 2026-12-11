import { z } from "zod";
import { maxNoteDepth, noteMarkTypes, noteNodeTypes, noteSchemaVersion, type NoteDocument, type NoteNode } from "@/lib/blocks/document";

const attrs = z.record(z.string().max(64), z.unknown()).optional();
const mark = z.object({ type: z.string().min(1).max(40), attrs }).loose();

// Checked level by level so a deeply nested document can't overflow the stack.
const nodeShape = z.object({
  type: z.string().min(1).max(40),
  attrs,
  content: z.array(z.unknown()).max(10_000).optional(),
  text: z.string().max(200_000).optional(),
  marks: z.array(mark).max(20).optional(),
}).loose();

function validNode(value: unknown, depth: number, budget: { nodes: number }): value is NoteNode {
  if (depth > maxNoteDepth || --budget.nodes < 0) return false;
  const parsed = nodeShape.safeParse(value);
  if (!parsed.success || !noteNodeTypes.has(parsed.data.type)) return false;
  if (parsed.data.type === "text" ? !parsed.data.text || parsed.data.content : parsed.data.text !== undefined) return false;
  if (parsed.data.marks?.some((mark) => !noteMarkTypes.has(mark.type))) return false;
  return (parsed.data.content ?? []).every((child) => validNode(child, depth + 1, budget));
}

/**
 * Parses a stored note. Returns undefined for anything that is not a note document. Node and
 * mark types are checked here; the editor also rejects content that breaks nesting rules.
 */
export function parseNoteDocument(text: string): NoteDocument | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  const envelope = z.object({ schemaVersion: z.literal(noteSchemaVersion), doc: z.unknown() }).loose().safeParse(value);
  if (!envelope.success) return undefined;
  const doc = envelope.data.doc as NoteNode;
  if (!validNode(doc, 0, { nodes: 200_000 }) || doc.type !== "doc") return undefined;
  return { schemaVersion: noteSchemaVersion, doc };
}
