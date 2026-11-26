import type { ReactNode } from "react";
import { cn } from "../../design/cn";
import { TEXT_DESC, TEXT_TITLE } from "./text";

/**
 * 区块标题块：「主标题 + 可选说明 + 可选右侧操作」。
 *
 * 适用场景：卡片页眉、区块头、列表分组头——凡是「左边一段标题文案、右边一个
 * 动作控件」的横条。此前 XQCard 的页眉与 XQSection 的 `.xy-section-head`
 * 是两套手写实现（截断、对齐、间距各不相同），统一由这里产出结构。
 *
 * 只负责结构与文案层级；外壳的分隔线 / 外边距由调用方通过 className 决定
 * （卡片页眉要下边框、区块头要上外边距，二者不能共用同一套外框）。
 *
 * titleAs / descriptionAs 是给语义和既有 CSS 让路的：`.xy-section-head h2::before`
 * 会给标题画朱砂短横、`.xy-section-head p` 会给说明定字号，DOM 元素名不能改。
 */
export interface SectionHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  /** 标题是否单行截断（卡片页眉需要，页面级区块头通常不需要）。 */
  truncateTitle?: boolean;
  /** 标题元素：区块头用 h2（配合 .xy-section-head 的朱砂短横），卡片页眉用 div。 */
  titleAs?: "div" | "h2" | "h3" | "h4" | "h5";
  /** 说明元素：区块头用 p 以命中 .xy-section-head p 的字号规则。 */
  descriptionAs?: "div" | "p";
  className?: string;
  titleClassName?: string;
  titleId?: string;
  descriptionClassName?: string;
}

export function SectionHeader({
  title,
  description,
  action,
  truncateTitle = false,
  titleAs = "div",
  descriptionAs = "div",
  className = "",
  titleClassName,
  titleId,
  descriptionClassName,
}: SectionHeaderProps) {
  const TitleTag = titleAs;
  const DescTag = descriptionAs;
  return (
    <div data-slot="section-header" className={cn("flex items-start justify-between gap-3", className)}>
      <div className="min-w-0 flex-1">
        <TitleTag id={titleId} className={cn(TEXT_TITLE, truncateTitle && "truncate", titleClassName)}>{title}</TitleTag>
        {description ? <DescTag className={cn(TEXT_DESC, "mt-0.5", descriptionClassName)}>{description}</DescTag> : null}
      </div>
      {action ? <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}
