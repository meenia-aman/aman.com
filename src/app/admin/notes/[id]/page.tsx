import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ItemView } from "@/components/workspace/item-view";
import { isAdmin } from "@/auth";
import { requireAdmin } from "@/lib/admin";
import type { ItemJson } from "@/lib/workspace";
import { itemMetadata } from "@/lib/workspace-storage";
import { workspaceRepository } from "@/repositories/workspace";
import { uuidSchema } from "@/validation/common";

async function findItem(id: string) {
  return uuidSchema.safeParse(id).success ? workspaceRepository.findItem(id) : undefined;
}

export async function generateMetadata({ params }: PageProps<"/admin/notes/[id]">): Promise<Metadata> {
  // Metadata can render before the page's redirect, so never read a private title without a session.
  if (!(await isAdmin())) return { title: "Notes" };
  const item = await findItem((await params).id);
  return { title: item?.title ?? "Not found" };
}

export default async function ItemPage({ params }: PageProps<"/admin/notes/[id]">) {
  await requireAdmin();
  const item = await findItem((await params).id);
  if (!item) notFound();
  const initial = JSON.parse(JSON.stringify(itemMetadata(item))) as ItemJson;
  // Keyed so switching items resets editor state.
  return <ItemView key={item.id} initial={initial} />;
}
