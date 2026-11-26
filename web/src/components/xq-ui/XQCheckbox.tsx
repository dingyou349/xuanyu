/**
 * 承载原语：`ui/checkbox`（shadcn Checkbox，底层 @base-ui/react/checkbox）。
 *
 * 对外 API 与原实现完全一致：checked / defaultChecked / onChange(checked) /
 * label / subtitle / icon / disabled / tone / id / name / ariaLabel。
 *
 * 「icon + 主文案 + 副文案」的说明块已抽到 `shared/FieldLayout` 的
 * `ControlCaption`，与 XQSwitch 同源；此前两个文件各写一遍，11px 副文案
 * 也在两处各写一次。
 */
import { useId, type ReactNode } from "react";
import { cn } from "../../design/cn";
import { Checkbox } from "../ui/checkbox";
import { Label } from "../ui/label";
import { ControlCaption, hasCaption } from "../shared/FieldLayout";
import { useFormReset } from "./useFormReset";

export interface XQCheckboxProps {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  label?: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  /** 保留属性：旧调用点会传 tone，改为只影响选中态描边色。 */
  tone?: "blue" | "gold" | "cyan" | "purple";
  className?: string;
  id?: string;
  name?: string;
  ariaLabel?: string;
  "aria-label"?: string;
}

export function XQCheckbox({
  checked,
  defaultChecked = false,
  onChange,
  label,
  subtitle,
  icon,
  disabled = false,
  tone,
  className = "",
  id,
  name,
  ariaLabel,
  "aria-label": ariaLabelAlt,
}: XQCheckboxProps) {
  const { checked: isChecked, setChecked, inputRef } = useFormReset(defaultChecked, checked);
  const captionId = useId();
  const a11yLabel = ariaLabel || ariaLabelAlt;
  const hasText = hasCaption(icon, label, subtitle);

  const control = (
    <Checkbox
      id={id}
      name={name}
      inputRef={inputRef}
      checked={checked !== undefined ? checked : isChecked}
      disabled={disabled}
      aria-label={a11yLabel}
      aria-labelledby={!a11yLabel && label ? `${captionId}-label` : undefined}
      aria-describedby={subtitle ? `${captionId}-description` : undefined}
      onCheckedChange={(next) => {
        setChecked(next);
        onChange?.(next);
      }}
      className={cn(tone === "gold" && "data-checked:border-xy-gold data-checked:bg-xy-gold", "shrink-0")}
    />
  );

  if (!hasText) {
    return (
      <div className={cn("inline-flex items-center", disabled && "opacity-50", className)}>
        {control}
      </div>
    );
  }

  return (
    <Label
      htmlFor={id}
      className={cn(
        disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer",
        className
      )}
    >
      {control}
      <ControlCaption icon={icon} label={label} subtitle={subtitle}
        labelId={`${captionId}-label`} subtitleId={`${captionId}-description`} className="min-w-0" />
    </Label>
  );
}
