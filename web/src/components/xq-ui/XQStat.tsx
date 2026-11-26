import type { ReactNode } from "react";
import { cn } from "../../design/cn";
import { Icon, type IconName } from "../../design/icons";

/**
 * 指标块。承载原语：无（纯展示）——视觉来自 `styles/v2/components.css` 的
 * `.xy-stat`（数值用 display 字体、tabular-nums 对齐）。
 *
 * 结构必须保持 `strong` / `span` / `small` 三个直接子元素：
 * CSS 是按元素名下规则的（`.xy-stat strong` / `.xy-stat span` / `.xy-stat small`）。
 */
export interface XQStatProps {
  value: ReactNode;
  label: string;
  hint?: string;
}

export function XQStat({ value, label, hint }: XQStatProps) {
  return (
    <div className="xy-stat">
      <strong>{value}</strong>
      <span>{label}</span>
      {hint && <small>{hint}</small>}
    </div>
  );
}
