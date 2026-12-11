import { WorkspaceHome } from "@/components/workspace/workspace-home";
import { requireAdmin } from "@/lib/admin";

export default async function NotesPage() {
  await requireAdmin();
  return <WorkspaceHome />;
}
