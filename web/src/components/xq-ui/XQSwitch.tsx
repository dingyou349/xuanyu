/**
 * 承载原语：`ui/switch`（shadcn Switch，底层 @base-ui/react/switch）。
 *
 * 对外 API 与原实现完全一致：checked / defaultChecked / onChange(checked) /
 * label / subtitle / icon / disabled / size("md"|"sm") / tone / id / name / className。
 * 对外的 `size` 仍是 md/sm 两档（旧 API），内部映射到底层原语的 default/sm。
 *
 * 说明块复用 `shared/FieldLayout` 的 `ControlCaption`，与 XQCheckbox 同源。
 */
import { useId, type ReactNode } from "react";
import { cn } from "../../design/cn";
import { Switch } from "../ui/switch";
import { Label } from "../ui/label";
import { ControlCaption, hasCaption } from "../shared/FieldLayout";
import { useFormReset } from "./useFormReset";

export interface XQSwitchProps {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  label?: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  size?: "md" | "sm";
  /** 保留属性：旧调用点会传 tone，视觉上不再分色，仅保留签名兼容。 */
  tone?: "green" | "blue" | "cyan" | "gold";
  id?: string;
  name?: string;
  ariaLabel?: string;
  "aria-label"?: string;
  className?: string;
}

export function XQSwitch({
  checked,
  defaultChecked = false,
  onChange,
  label,
  subtitle,
  icon,
  disabled = false,
  size = "md",
  id,
  name,
  ariaLabel,
  "aria-label": ariaLabelAlt,
  className = "",
}: XQSwitchProps) {
  const { checked: isChecked, setChecked, inputRef } = useFormReset(defaultChecked, checked);
  const captionId = useId();
  const hasText = hasCaption(icon, label, subtitle);
  // 对外的 md/sm 是旧 API；底层原语只认 default/sm，md 即 default。
  const primitiveSize: "default" | "sm" = size === "sm" ? "sm" : "default";
  // 字符串文案提供简洁的可访问名，标签仍可包含其他类型的说明。
  const controlLabel = ariaLabel || ariaLabelAlt || (typeof label === "string" ? label : undefined);

  const control = (
    <Switch
      id={id}
      name={name}
      inputRef={inputRef}
      checked={checked !== undefined ? checked : isChecked}
      disabled={disabled}
      size={primitiveSize}
      aria-label={controlLabel}
      aria-labelledby={!controlLabel && hasText ? captionId : undefined}
      onCheckedChange={(next: boolean) => {
        setChecked(next);
        onChange?.(next);
      }}
      className="shrink-0"
    />
  );

  if (!hasText) {
    // 无文案时保持裸控件；阻止冒泡以免点开关时触发外层可点行的 onClick。
    return (
      <div className={cn("inline-flex items-center", disabled && "opacity-50", className)} onClick={(e) => e.stopPropagation()}>
        {control}
      </div>
    );
  }

  return (
    <Label
      htmlFor={id}
      className={cn(
        "justify-between gap-3",
        disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer",
        className
      )}
    >
      <span id={captionId} className="min-w-0"><ControlCaption icon={icon} label={label} subtitle={subtitle} className="min-w-0" /></span>
      {control}
    </Label>
  );
}
