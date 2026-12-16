import { useId, type ReactNode } from "react";
import { cn } from "../../design/cn";
import { Switch } from "../ui/switch";
import { Label } from "../ui/label";
import { useFormReset } from "../ui/form-reset";
import { ControlCaption, hasCaption } from "./FieldLayout";

export interface SwitchFieldProps {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  label?: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  size?: "md" | "sm";
  tone?: "green" | "blue" | "cyan" | "gold";
  id?: string;
  name?: string;
  ariaLabel?: string;
  "aria-label"?: string;
  className?: string;
}

export function SwitchField({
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
}: SwitchFieldProps) {
  const { checked: isChecked, setChecked, inputRef } = useFormReset(defaultChecked, checked);
  const captionId = useId();
  const hasText = hasCaption(icon, label, subtitle);
  const primitiveSize: "default" | "sm" = size === "sm" ? "sm" : "default";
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
    return (
      <div
        className={cn("inline-flex items-center", disabled && "opacity-50", className)}
        onClick={(e) => e.stopPropagation()}
      >
        {control}
      </div>
    );
  }

  return (
    <Label
      htmlFor={id}
      className={cn("justify-between gap-3", disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer", className)}
    >
      <span id={captionId} className="min-w-0">
        <ControlCaption icon={icon} label={label} subtitle={subtitle} className="min-w-0" />
      </span>
      {control}
    </Label>
  );
}
