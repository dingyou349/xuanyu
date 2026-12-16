import type { ReactNode } from "react";
import { cn } from "../../design/cn";
import { Icon, type IconName } from "../../design/icons";
import { Button } from "../ui/button";

export interface ListRowProps {
  icon?: IconName;
  title: string;
  subtitle?: string;
  meta?: string;
  trailing?: ReactNode;
  onClick?: () => void;
  className?: string;
}

const ROW_BASE =
  "xy-list-row box-border flex w-full min-h-14 items-center justify-start gap-3 rounded-none border-0 border-b border-xy-border bg-transparent px-4 py-3 text-left font-normal text-xy-text last:border-b-0";

export function ListRow({ icon, title, subtitle, meta, trailing, onClick, className = "" }: ListRowProps) {
  const content = (
    <>
      {icon && (
        <span className="xy-list-icon inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-xy-surface-sunken text-xy-accent" aria-hidden="true">
          <Icon name={icon} size={20} />
        </span>
      )}
      <span className="xy-list-copy flex min-w-0 flex-1 flex-col gap-0.5">
        <strong className="truncate font-semibold text-xy-text">{title}</strong>
        {subtitle && <small className="truncate text-sm text-xy-text-muted">{subtitle}</small>}
      </span>
      {meta && <span className="xy-list-meta shrink-0 text-xs text-xy-text-muted">{meta}</span>}
      {trailing ?? (onClick ? <Icon name="chevron" size={18} className="xy-list-chevron shrink-0 text-xy-text-muted" aria-hidden="true" /> : null)}
    </>
  );

  return onClick ? (
    <Button
      type="button"
      variant="ghost"
      className={cn(ROW_BASE, "h-auto hover:border-xy-border hover:bg-xy-accent-soft focus-visible:-outline-offset-2 active:scale-100", className)}
      onClick={onClick}
    >
      {content}
    </Button>
  ) : (
    <div className={cn(ROW_BASE, className)}>{content}</div>
  );
}
