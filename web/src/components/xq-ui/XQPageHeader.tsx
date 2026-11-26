import { Button } from "@/components/ui/button";
import { Icon } from "@/design/icons";
import type { ReactNode } from "react";
import { cn } from "../../design/cn";


/**
 * 页面级头部。承载原语：无（纯容器）——视觉来自 `styles/v2/shell.css` 的
 * `.xy-page-header` / `.xy-page-header-copy` / `.xy-page-header-actions`
 * （含 `h1` 的 `clamp(26px, 4vw, 40px)` 与移动端覆盖）。
 *
 * 元素名不能换：`h1` / `p` / `.xy-eyebrow` 都是 CSS 按元素名或类名下规则的，
 * 且 `pages.css:2616-2625` 有 `.xy-profile .xy-page-header(-actions)` 的页面级覆盖。
 * 返回按钮直接使用共用 Button，保留图标尺寸、无障碍标签和页眉定位。
 */
export interface XQPageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  onBack?: () => void;
  className?: string;
}

export function XQPageHeader({ eyebrow, title, description, actions, onBack, className = "" }: XQPageHeaderProps) {
  return (
    <header className={cn("xy-page-header", className)}>
      {onBack && <Button onClick={onBack} variant="ghost" size="icon" aria-label={"返回"} title={"返回"} type="button"><Icon name={"back"} size={20} /></Button>}
      <div className="xy-page-header-copy">
        {eyebrow && <span className="xy-eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="xy-page-header-actions">{actions}</div>}
    </header>
  );
}
