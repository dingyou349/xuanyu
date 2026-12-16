import { useId, type ReactNode } from "react";
import { cn } from "../../design/cn";
import { Checkbox } from "../ui/checkbox";
import { Label } from "../ui/label";
import { useFormReset } from "../ui/form-reset";
import { ControlCaption, hasCaption } from "./FieldLayout";

export interface CheckboxFieldProps {
  checked?: boolean;
  defaultChecked?: boolean;
  indeterminate?: boolean;
  onChange?: (checked: boolean) => void;
  label?: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  tone?: "blue" | "gold" | "cyan" | "purple";
  className?: string;
  id?: string;
  name?: string;
  ariaLabel?: string;
  "aria-label"?: string;
}

export function CheckboxField({
  checked,
  defaultChecked = false,
  indeterminate = false,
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
}: CheckboxFieldProps) {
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
      indeterminate={indeterminate}
      disabled={disabled}
      aria-label={a11yLabel}
      aria-labelledby={!a11yLabel && label ? `${captionId}-label` : undefined}
      aria-describedby={subtitle ? `${captionId}-description` : undefined}
      onCheckedChange={(next) => {
        setChecked(next);
        onChange?.(next);
      }}
      className={cn(
        tone === "gold" && "data-checked:border-xy-gold data-checked:bg-xy-gold data-indeterminate:border-xy-gold data-indeterminate:bg-xy-gold",
        "shrink-0",
      )}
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
      className={cn(disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer", className)}
    >
      {control}
      <ControlCaption
        icon={icon}
        label={label}
        subtitle={subtitle}
        labelId={`${captionId}-label`}
        subtitleId={`${captionId}-description`}
        className="min-w-0"
      />
    </Label>
  );
}
