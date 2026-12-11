"use client";

import { useTransition } from "react";
import { ListSkeleton, LoadError } from "@/components/workspace/skeleton";

export default function WorkspaceError({ retry }: { retry: () => void }) {
  const [pending, startTransition] = useTransition();
  return pending ? <ListSkeleton label="Reloading workspace…" />
    : <LoadError message="This workspace page could not be loaded." onRetry={() => startTransition(retry)} />;
}
