import type { ComponentProps } from "react";
import { cn } from "@/design/cn";
import "./workbench-canvas.css";

/** A chart surface. The square plot fits both axes when a desktop workbench supplies a bounded pane. */
export function WorkbenchCanvas({ fit = "flow", className, children, ...props }: ComponentProps<"section"> & {
  fit?: "flow" | "square";
}) {
  return (
    <section {...props} data-workbench-canvas={fit} className={cn("xy-chart-side-stage", className)}>
      {fit === "square" ? <div className="xy-workbench-square">{children}</div> : children}
    </section>
  );
}
