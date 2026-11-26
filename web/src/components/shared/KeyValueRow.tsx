import { createElement, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/design/cn";

type RowContent = { label: ReactNode; value: ReactNode; layout?: "inline" | "stacked" };
type KeyValueRowProps = RowContent & (
  | (Omit<ComponentProps<"dl">, "children"> & { as?: "dl" })
  | (Omit<ComponentProps<"div">, "children"> & { as: "div" })
);

/** Use a description list, or a pair inside the caller's existing list. Stacked rows give prose the full width. */
export function KeyValueRow({ label, value, layout = "inline", className, as: tag = "dl", ...props }: KeyValueRowProps) {
  const stacked = layout === "stacked";
  return createElement(tag, {
    ...props,
    className: cn("xy-key-value-row m-0 grid px-0 py-(--xy-space-1) text-(length:--xy-text-xs) wrap-anywhere",
      stacked ? "grid-cols-1 gap-1" : "grid-cols-[minmax(75px,.8fr)_minmax(0,1.4fr)] gap-(--xy-space-2)", className),
  }, createElement("dt", { className: stacked ? "font-medium text-xy-text-secondary" : "text-xy-text-muted" }, label),
  createElement("dd", { className: cn("m-0 min-w-0 tabular-nums", stacked ? "text-sm leading-relaxed whitespace-pre-wrap" : "font-semibold") }, value));
}
