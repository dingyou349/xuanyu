import type { ReactNode, Ref } from "react";
import { cn } from "../../design/cn";
import { SectionHeader } from "../shared/SectionHeader";
import type { XQBaseProps } from "./types";

/**
 * 区块标题容器。承载原语：无（纯容器）——视觉来自
 * `styles/v2/components.css` 的 `.xy-section` / `.xy-section-head`，
 * 页眉改用共用 `<SectionHeader>`，与 XQCard 页眉同一套结构。
 *
 * 两个必须保留的约束：
 * 1. `.xy-section` / `.xy-section-head` 类名不能去掉——`.xy-section-head h2::before`
 *    负责标题前那枚朱砂短横，`.xy-section-head p` 负责说明的字号与颜色。
 *    因此 SectionHeader 用 `titleAs="h2"` / `descriptionAs="p"` 保持元素名。
 * 2. `.xy-section-head` 自带 `align-items: flex-end`，故 SectionHeader 的
 *    `items-start` 要在这里让位，改传 `items-end`。
 */
export interface XQSectionProps extends XQBaseProps {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  sectionRef?: Ref<HTMLElement>;
  ariaLabel?: string;
  tabIndex?: number;
}

export function XQSection({ title, description, action, children, className = "", sectionRef, ariaLabel, tabIndex }: XQSectionProps) {
  return (
    <section ref={sectionRef} aria-label={ariaLabel} tabIndex={tabIndex} className={cn("xy-section", className)}>
      <SectionHeader
        title={title}
        description={description}
        action={action}
        titleAs="h2"
        descriptionAs="p"
        className="xy-section-head items-end"
      />
      {children}
    </section>
  );
}
