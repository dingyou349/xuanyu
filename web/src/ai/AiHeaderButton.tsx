import { Button as ShadcnButton } from "@/components/ui/button";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export interface AiHeaderButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 主次。secondary 用于「设置 / 当前案例」这类有状态的入口，ghost 用于纯动作。 */
  tone?: "secondary" | "ghost";
  /** 图标 + 文字的按钮用图标；纯图标按钮请同时给 aria-label。 */
  icon?: ReactNode;
  /** 纯图标按钮：只有图标时不再渲染 span 包裹。 */
  iconOnly?: boolean;
}

/** 统一问策页头和操作面板的文字按钮。 */
export function AiHeaderButton({ tone = "ghost", icon, iconOnly, className, children, type = "button", ...rest }: AiHeaderButtonProps) {
  const base = `xy-btn xy-btn-${tone} xy-btn-sm`;
  return (
    <ShadcnButton unstyled type={type} className={className ? `${base} ${className}` : base} {...rest}>
      {icon}
      {iconOnly ? null : <span>{children}</span>}
    </ShadcnButton>
  );
}

export default AiHeaderButton;
