import { cn } from "@/design/cn";
import "./skeleton.css";

export type SkeletonTone = "strong" | "base" | "subtle";

export interface SkeletonProps extends React.ComponentProps<"div"> {
  tone?: SkeletonTone;
}

function Skeleton({ className, tone = "base", ...props }: SkeletonProps) {
  return (
    <div
      data-slot="skeleton"
      data-tone={tone === "base" ? undefined : tone}
      className={cn("rounded-md", className)}
      {...props}
    />
  );
}

export { Skeleton };
