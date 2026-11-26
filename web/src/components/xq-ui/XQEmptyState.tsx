import type { ReactNode } from "react";
import { cn } from "../../design/cn";
import { Icon, type IconName } from "../../design/icons";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../ui/empty";

/**
 * 空态占位。承载原语：shadcn Empty；视觉来自 `styles/v2/components.css` 的
 * `.xy-card` + `.xy-tone-default` + `.xy-empty`（含 `.xy-empty-seal` /
 * `.xy-empty h2` / `.xy-empty p` / `.xy-empty-action`）。
 *
 * 外层刻意不换成纯 Tailwind 令牌类：`.xy-empty` 那套内边距与居中规则
 * 是未分层 CSS，会压过工具类，写了也不生效。
 */
export interface XQEmptyStateProps {
  icon?: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function XQEmptyState({ icon = "sparkle", title, description, action, className = "" }: XQEmptyStateProps) {
  return (
    <Empty unstyled className={cn("xy-card xy-tone-default xy-empty", className)}>
      <EmptyHeader unstyled className="flex flex-col items-center gap-[var(--xy-space-3)]">
        <EmptyMedia unstyled className="xy-empty-seal" aria-hidden="true">
          <Icon name={icon} size={26} />
        </EmptyMedia>
        <EmptyTitle><h2>{title}</h2></EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {action && <EmptyContent unstyled className="xy-empty-action">{action}</EmptyContent>}
    </Empty>
  );
}
