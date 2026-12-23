import { cn } from "@/shared/lib/cn";

type SkeletonProps = Readonly<{ lines?: number; className?: string }>;

/** Stands in for text that is on its way. Always use it beside a text that says so. */
export const Skeleton = ({ lines = 1, className }: SkeletonProps) => (
  <div aria-hidden="true" className={cn("flex flex-col gap-2", className)}>
    {Array.from({ length: lines }, (_, line) => (
      <div
        key={line}
        className="h-4 animate-skeleton rounded-sm bg-muted last:not-first:w-3/4 motion-reduce:animate-none"
      />
    ))}
  </div>
);
