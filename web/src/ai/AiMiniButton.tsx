import { Button as ShadcnButton } from "@/components/ui/button";
import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * AI 面板里的小胶囊按钮：4 个文件里 13 处都是同一串
 * <button type="button" className="ai-mini-pill-btn" …>。
 * 只统一外壳（类名、type、禁用态语义），样式仍由 ai.css 的 .ai-mini-pill-btn 决定。
 * tone 只影响文字色：danger=朱砂（取消/删除）、accent=金色（追问问答等业务强调）。
 */
export interface AiMiniButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  tone?: "default" | "danger" | "accent";
  /** 占满整行（composer 的「预览共享事实」用）。 */
  block?: boolean;
  /** 需要 1px 描边的强调态。 */
  outlined?: boolean;
}

const toneColor: Record<NonNullable<AiMiniButtonProps["tone"]>, string | undefined> = {
  default: undefined,
  danger: "var(--xy-danger)",
  accent: "var(--xy-gold)",
};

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
  const color = toneColor[tone];
  return (
    <ShadcnButton unstyled
      {...props}
      type={type}
      className={className ? `ai-mini-pill-btn ${className}` : "ai-mini-pill-btn"}
      style={{
        ...(color ? { color } : null),
        ...(tone === "accent" ? { fontWeight: 600 } : null),
        ...(block ? { width: "100%", padding: "6px 0" } : null),
        ...(outlined ? { border: "1px solid var(--xy-border-strong)" } : null),
        ...style,
      }}
    >
      {children}
    </ShadcnButton>
  );
}

export default AiMiniButton;
