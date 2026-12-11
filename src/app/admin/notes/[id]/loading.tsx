import { ItemSkeleton, LoadingSkeleton } from "@/components/workspace/skeleton";

export default function LoadingItem() {
  return <LoadingSkeleton label="Loading workspace item…"><ItemSkeleton /></LoadingSkeleton>;
}
