import { cn } from "../../utils/format";

export default function Skeleton({ className }) {
  return <div className={cn("animate-pulse rounded-sm bg-parchment/80", className)} />;
}

export function ProductCardSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="aspect-[3/4] w-full" />
      <Skeleton className="h-3 w-1/3" />
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-4 w-1/4" />
    </div>
  );
}
