/**
 * 承载原语：`ui/button`（shadcn Button，`unstyled` 逃生舱）+ 规范类 `.xy-chip`。
 *
 * 语义是「可切换的筛选条件」，不是普通按钮，所以保留 `role="checkbox"` +
 * `aria-checked`（旧版既有行为，调用点与测试依赖）。色点用令牌类，
 * 不写死色值。
 */
import type { ReactNode } from "react";
import { cn } from "../../design/cn";
import { Button } from "../ui/button";
import { activeState } from "../shared/stateClass";

export interface XQFilterPillProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  icon?: ReactNode;
  dot?: boolean;
  /** 保留旧 apple 版的色调参数（当前统一走 --xy-accent，不取具体值）。 */
  colorTone?: "gold" | "red" | "purple" | "cyan" | "green" | "blue";
  disabled?: boolean;
  className?: string;
  title?: string;
}

/** 可切换的筛选胶囊。承载原语：`ui/button` + `.xy-chip` 规范类。 */
export function XQFilterPill({
  checked,
  onChange,
  label,
  icon,
  dot = true,
  disabled = false,
  className = "",
  title,
}: XQFilterPillProps) {
  return (
    <Button
      unstyled
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      title={title}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      className={cn("xy-chip", activeState(checked), disabled && "opacity-50", className)}
    >
      {icon && (
        <span className="text-[13px] opacity-90" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{label}</span>
      {dot && (
        <span
          aria-hidden="true"
          className={cn("h-1.5 w-1.5 rounded-full", checked ? "bg-xy-accent" : "bg-xy-text-muted")}
        />
      )}
    </Button>
  );
}
