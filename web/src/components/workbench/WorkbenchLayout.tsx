import type { HTMLAttributes } from "react";
import "./responsive-workbench.css";

export type WorkbenchColumns = "standard" | "with-rail" | "split" | "chart-side" | "chart-side-stacked";

interface WorkbenchLayoutProps extends HTMLAttributes<HTMLDivElement> {
  columns?: WorkbenchColumns;
  /** Fill a bounded desktop frame and let the direct panes own scrolling. */
  desktopFill?: boolean;
}

/** Shared desktop dimensions without adding an extra panel around the slots. */
export function WorkbenchLayout({ columns, desktopFill, className = "", ...props }: WorkbenchLayoutProps) {
  return <div {...props} className={`${className} xy-workbench`} data-workbench-columns={columns}
    data-workbench-height={desktopFill ? "fill" : undefined} data-workbench-surface="studio" />;
}
