import { cn } from "../../design/cn";
import { Skeleton } from "../ui/skeleton";
import type { XQBaseProps } from "./types";

/**
 * 加载占位。承载原语：shadcn Skeleton，
 * 视觉来自 `styles/v2/components.css` 的 `.xy-skeleton` / `.xy-skeleton-bar`。
 *
 * 保留 `.xy-skeleton*` 类名和已有的减弱动效规则。
 */
export interface XQSkeletonProps extends XQBaseProps {
  lines?: number;
  label?: string;
}

export function XQSkeleton({ lines = 3, className = "", label }: XQSkeletonProps) {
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
        <Skeleton key={index} className="xy-skeleton-bar" aria-hidden="true" />
      ))}
    </div>
  );
}
