import type { ReactNode } from "react";
import { cn } from "../../design/cn";
import { Icon, type IconName } from "../../design/icons";
import { Button } from "../ui/button";

/**
 * 列表行。可点行复用 shadcn Button；视觉全部来自
 * `styles/v2/components.css` 的 `.xy-list-row` 及其 `.xy-list-icon` /
 * `.xy-list-copy` / `.xy-list-meta` 子规则（含 `button.xy-list-row:hover` 与
 * `:focus-visible`）。这些规则是未分层普通 CSS，优先级高于 Tailwind 工具类，
 * 所以这里**不再叠加**字号/颜色工具类，避免写出看似生效、实际被覆盖的死代码。
 *
 * 可点行保留 `<button type="button">` 语义，移动端触控高度由 `.xy-list-row`
 * 的 min-height 保证。
 */
export interface XQListRowProps {
  icon?: IconName;
  title: string;
  subtitle?: string;
  meta?: string;
  trailing?: ReactNode;
  onClick?: () => void;
  className?: string;
}

export function XQListRow({ icon, title, subtitle, meta, trailing, onClick, className = "" }: XQListRowProps) {
  const content = (
    <>
      {icon && (
        <span className="xy-list-icon" aria-hidden="true">
          <Icon name={icon} size={20} />
        </span>
      )}
      <span className="xy-list-copy">
        <strong>{title}</strong>
        {subtitle && <small>{subtitle}</small>}
      </span>
      {meta && <span className="xy-list-meta">{meta}</span>}
      {trailing ?? (onClick ? <Icon name="chevron" size={18} className="xy-list-chevron" aria-hidden="true" /> : null)}
    </>
  );

  return onClick ? (
    <Button unstyled type="button" className={cn("xy-list-row", className)} onClick={onClick}>
      {content}
    </Button>
  ) : (
    <div className={cn("xy-list-row", className)}>{content}</div>
  );
}
