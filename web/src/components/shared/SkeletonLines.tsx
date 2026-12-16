import { cn } from "../../design/cn";
import { Skeleton } from "../ui/skeleton";
import type { SharedBaseProps } from "./types";

export interface SkeletonLinesProps extends SharedBaseProps {
  lines?: number;
  label?: string;
}

export function SkeletonLines({ lines = 3, className = "", label }: SkeletonLinesProps) {
  const count = Math.max(1, Math.floor(lines));
  return (
    <div
      className={cn("xy-skeleton", className)}
      data-testid="xy-skeleton"
      aria-busy="true"
      aria-live="polite"
      aria-label={label ?? "加载中"}
    >
      {Array.from({ length: count }, (_, index) => (
        <Skeleton
          key={index}
          tone={index === 0 ? "strong" : "base"}
          className="xy-skeleton-bar"
          aria-hidden="true"
        />
      ))}
    </div>
  );
}
