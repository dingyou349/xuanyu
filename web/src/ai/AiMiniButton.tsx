import { Button as ShadcnButton } from "@/components/ui/button";
import { cn } from "@/design/cn";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export interface AiMiniButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  tone?: "default" | "danger" | "accent";
  /** 占满整行（composer 的「预览共享事实」用）。 */
  block?: boolean;
  /** 需要 1px 描边的强调态。 */
  outlined?: boolean;
}

/**
 * AI 面板小胶囊按钮：直接复用 `ui/button` (`variant="pill" | "destructive" | "gold"`)。
 */
export function AiMiniButton({
  children,
  tone = "default",
  block,
  outlined,
  className,
  style,
  type = "button",
  ...props
}: AiMiniButtonProps) {
  const variant = tone === "danger" ? "destructive" : tone === "accent" ? "gold" : "pill";
  return (
    <ShadcnButton
      {...props}
      type={type}
      variant={variant}
      size="xs"
      className={cn(
        "ai-mini-pill-btn rounded-full",
        tone === "accent" && "font-semibold",
        block && "w-full py-1.5",
        outlined && "border-xy-border-strong",
        className
      )}
      style={style}
    >
      {children}
    </ShadcnButton>
  );
}

