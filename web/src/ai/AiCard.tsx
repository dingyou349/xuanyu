import { SectionHeader } from "@/components/shared/SectionHeader";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
/**
 * AI 区的统一卡片外壳。
 *
 * 抽取理由：`ai-grouped-card > ai-grouped-card-header > h3.ai-card-title` 这套三件套
 * 在 AiHistoryList / AiPromptComposer / AiTaskOutputView / AiTechniqueSelector / AIPanel
 * 一共写了 5 遍，标题与右侧动作的间距、字号、分隔线全靠各自手写 span 对齐。
 * 这里只收「外壳 + 标题 + 动作位」这一层，卡片内部版式仍交给调用方，
 * 避免为了抽象而抽象。
 */
import type { ReactNode } from "react";

export interface AiCardProps {
  /** 卡片标题，渲染为 h3.ai-card-title。 */
  title: ReactNode;
  /** 标题右侧的动作位（刷新按钮、计数徽标等）。 */
  actions?: ReactNode;
  /** 追加到外层的类名，例如 ai-technique-workspace-card。 */
  className?: string;
  /** 外层 role，用于 task 详情这类需要 region 语义的地方。 */
  role?: string;
  ariaLabel?: string;
  /** 少量调用方需要的外联样式（如 marginTop）。 */
  style?: React.CSSProperties;
  children?: ReactNode;
}

export function AiCard({ title, actions, className, role, ariaLabel, style, children }: AiCardProps) {
  return (
    <SharedCard as="div" size="sm"
      className={`${INFO_CARD} ${className ? `ai-grouped-card ${className}` : "ai-grouped-card"}`}
      role={role}
      aria-label={ariaLabel}
      style={style}
    >
      <SectionHeader title={title} titleAs="h3" titleClassName="ai-card-title" className="ai-grouped-card-header" action={actions} />
      {children}
    </SharedCard>
  );
}

export default AiCard;
