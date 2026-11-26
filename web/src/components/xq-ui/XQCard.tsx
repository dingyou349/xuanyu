import type { ReactNode } from "react";
import { cn } from "../../design/cn";
import { SectionHeader } from "../shared/SectionHeader";
import { DIVIDER_B, PANEL_SHELL, SURFACE_TONES } from "../shared/surfaces";
import { Card, CardContent, CardHeader } from "../ui/card";
import type { XQBaseProps, XQTone } from "./types";

/**
 * 卡片容器。承载原语：shadcn Card；样式来自 `styles/v2/components.css` 的
 * `.xy-card` 及其 `.xy-tone-*`，页眉结构改用共用 `<SectionHeader>`，
 * 与 XQSection / XQPageHeader 共用同一套「标题 + 右侧操作」布局。
 *
 * 保留 `.xy-card` / `.xy-tone-*` 类名是必须的：`styles/v2/glass-hover.css:14`
 * （`:is(.xy-card:not(.xy-tone-accent, .xy-tone-muted), …):hover`）与
 * `styles/v2/glassyui.css:19` 都以它们为选择器。
 */
export interface XQCardProps extends XQBaseProps {
  tone?: "default" | "accent" | "muted";
  title?: ReactNode;
  extra?: ReactNode;
  compact?: boolean;
  hoverable?: boolean;
}

export function XQCard({
  tone = "default",
  title,
  extra,
  compact = false,
  hoverable = false,
  className = "",
  children,
  ...rest
}: XQCardProps) {
  const hasHeader = Boolean(title || extra);
  return (
    <Card
      unstyled
      variant="solid-glass"
      className={cn("xy-card", `xy-tone-${tone}`, hoverable && "hover:border-xy-border-strong", className)}
      {...rest}
    >
      {hasHeader ? (
        <CardHeader unstyled className={cn(DIVIDER_B, compact ? "px-3 py-2" : "px-4 py-3")}>
          <SectionHeader title={title} action={extra} truncateTitle className="items-center" />
        </CardHeader>
      ) : null}
      <CardContent unstyled className={cn(compact ? "p-3 text-xs" : "p-4 text-xs")}>{children}</CardContent>
    </Card>
  );
}

export interface XQPanelProps extends XQBaseProps {
  tone?: XQTone;
}

/** 通用面板，复用 Card 原语和 `shared/surfaces.ts` 的外壳令牌。 */
export function XQPanel({ tone = "default", className = "", children, ...rest }: XQPanelProps) {
  return (
    <Card
      unstyled
      variant="solid-glass"
      data-xq-tone={tone}
      className={cn("xq-panel", PANEL_SHELL, SURFACE_TONES[tone], className)}
      {...rest}
    >
      {children}
    </Card>
  );
}
