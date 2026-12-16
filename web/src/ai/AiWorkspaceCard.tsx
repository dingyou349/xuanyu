import type { ReactNode } from "react";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";

/**
 * 工作区里的「折叠式」小节：`section.ai-workspace-card` + `h3.ai-workspace-folder-heading` + 一行说明。
 * 进阶 / 记忆 / 个人口径 / 外部连接等面板都在手写这三件套，顺便把 aria-label 也统一成语义名。
 */
export interface AiWorkspaceSectionProps {
  title: ReactNode;
  /** 说明文字，落在 ai-workspace-item-meta 里。 */
  hint?: ReactNode;
  /** 无障碍区块名；省略时用 title 的纯文本。 */
  ariaLabel?: string;
  /** a11y：区块名可以是中文标题，但外层 still 需要 role 语义时由调用方补。 */
  className?: string;
  children: ReactNode;
}

export function AiWorkspaceSection({ title, hint, ariaLabel, className, children }: AiWorkspaceSectionProps) {
  const label = ariaLabel ?? (typeof title === "string" ? title : undefined);
  return (
    <SharedCard as="section" size="sm" className={`${INFO_CARD} ${className ? `ai-workspace-card ${className}` : "ai-workspace-card"}`} aria-label={label}>
      <SharedSectionHeader title={<>{title}</>} titleAs="h3" titleClassName="ai-workspace-folder-heading" />
      {hint ? <p className="ai-workspace-item-meta">{hint}</p> : null}
      {children}
    </SharedCard>
  );
}

