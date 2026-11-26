/**
 * 承载原语：`ui/button`（shadcn Button，`unstyled` 逃生舱）。
 *
 * 视觉全部来自规范类 `.xy-chip`（styles/v2/components.css），故只借 Button 拿到
 * 统一的按钮语义与 `group/button` 组合，不再叠 Tailwind 颜色类（未分层 CSS 会压掉）。
 */
import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../design/cn";
import { Button } from "../ui/button";
import { activeState } from "../shared/stateClass";

export interface XQChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

/** 可切换标签。承载原语：`ui/button` + `.xy-chip` 规范类。 */
export function XQChip({ active = false, className = "", ...props }: XQChipProps) {
  return (
    <Button
      unstyled
      type="button"
      className={cn("xy-chip", activeState(active), className)}
      aria-pressed={active}
      {...props}
    />
  );
}
