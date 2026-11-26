import { useId } from "react";
import { FieldRow } from "@/components/shared/FieldLayout";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

/**
 * AI 工作区页签（历史 / 资料 / 模版 / 模型与接口 / 进阶）里反复出现的三件套：
 * 一张 `ai-workspace-card` 面板 = 标题行（h2 + 右侧动作）+ 一行说明 + 内容。
 * 本文件只收「标题 + 说明 + 动作」这层壳，内容样式仍由各面板自己决定。
 */
export interface AiWorkspaceCardProps {
  title: string;
  /** 标题行右侧的动作（配置接口 / 刷新模型…）。 */
  actions?: ReactNode;
  /** 一行说明，落在标题与内容之间。 */
  description?: ReactNode;
  /** 无障碍用的区块名；省略时用 title。 */
  ariaLabel?: string;
  children: ReactNode;
}

export function AiWorkspaceCard({ title, actions, description, ariaLabel, children }: AiWorkspaceCardProps) {
  return (
    <SharedCard as="section" size="sm" className={`${INFO_CARD} ai-workspace-card`} aria-label={ariaLabel ?? title}>
      <SharedSectionHeader title={title} titleAs="h2" className="ai-workspace-panel-head" action={actions} />
      {description ? <p className="ai-settings-description">{description}</p> : null}
      {children}
    </SharedCard>
  );
}

/**
 * 工作区页签里的搜索框：label 包 span + input 的结构在模版、资料、历史三页都手写过。
 */
export interface AiWorkspaceSearchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "type"> {
  label: string;
  /** 外层 label 的附加类名（如 ai-template-search 用来加宽）。 */
  className?: string;
}

export function AiWorkspaceSearch({ label, className, ...rest }: AiWorkspaceSearchProps) {
  const generatedId = useId();
  const id = rest.id ?? `ai-search-${generatedId}`;
  return (
    <FieldRow label={label} htmlFor={id} className={className ? `ai-workspace-field ${className}` : "ai-workspace-field"}>
      <ShadcnInput type="search" className="ai-workspace-input" aria-label={label} {...rest} id={id} />
    </FieldRow>
  );
}

/**
 * 工作区页签里的小动作按钮（配置接口 / 刷新模型 / 停用组合指令）。
 */
export type AiWorkspaceButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

export function AiWorkspaceButton({ type = "button", ...rest }: AiWorkspaceButtonProps) {
  return <ShadcnButton unstyled type={type} className="ai-workspace-btn" {...rest} />;
}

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

export default AiWorkspaceCard;
