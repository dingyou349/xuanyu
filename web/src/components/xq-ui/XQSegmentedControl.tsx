/**
 * 承载原语：`ui/radio-group`（shadcn RadioGroup / RadioGroupItem，底层 @base-ui/react/radio-group），
 * 分段项使用 `variant="segment"` 并 `render={<button type="button" />}`（Base UI 组合写法，
 * 不是 Radix 的 asChild）。
 *
 * 视觉来自规范类 `.xy-segmented`（styles/v2/components.css）。键盘行为由 Base UI
 * 的 radiogroup 承担，不再自写方向键循环。
 */
import type { ReactNode } from "react";
import { cn } from "../../design/cn";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";
import { activeState } from "../shared/stateClass";

export interface XQSegmentedOption<T extends string | number> {
  value: T;
  label: ReactNode;
  ariaLabel?: string;
  icon?: ReactNode;
  badge?: ReactNode;
  disabled?: boolean;
}

export interface XQSegmentedControlProps<T extends string | number> {
  value: T;
  options: XQSegmentedOption<T>[];
  onChange: (value: T) => void;
  /** 无障碍标签（旧名 label 与 apple 版 ariaLabel 都接受）。 */
  label?: string;
  ariaLabel?: string;
  size?: "md" | "sm";
  className?: string;
}

/** 分段选择器。承载原语：`ui/radio-group`（segment 变体）。 */
export function XQSegmentedControl<T extends string | number>({
  value,
  options,
  onChange,
  label,
  ariaLabel,
  size = "md",
  className = "",
}: XQSegmentedControlProps<T>) {
  return (
    <RadioGroup
      className={cn("xy-segmented", className)}
      aria-label={ariaLabel || label}
      value={value}
      onValueChange={(next) => onChange(next as T)}
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <RadioGroupItem
            key={String(option.value)}
            variant="segment"
            value={option.value}
            aria-label={option.ariaLabel}
            nativeButton
            render={<button type="button" />}
            disabled={option.disabled}
            className={cn("inline-flex items-center gap-1.5", size === "sm" && "text-xs", activeState(isActive))}
          >
            {option.icon && (
              <span className="opacity-90" aria-hidden="true">
                {option.icon}
              </span>
            )}
            <span>{option.label}</span>
            {option.badge && <span className="ml-0.5 text-[10px] text-xy-text-muted">{option.badge}</span>}
          </RadioGroupItem>
        );
      })}
    </RadioGroup>
  );
}
