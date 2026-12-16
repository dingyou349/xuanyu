import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff } from "lucide-react";
import { forwardRef, useState, type ComponentProps } from "react";

export interface PasswordInputProps extends Omit<ComponentProps<typeof Input>, "type"> {
  label: string;
  showPassword?: boolean;
  onToggleShowPassword?: () => void;
  hideToggle?: boolean;
}

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  { label, showPassword, onToggleShowPassword, hideToggle = false, disabled, ...inputProps },
  ref,
) {
  const [localShow, setLocalShow] = useState(false);
  const visible = showPassword ?? localShow;
  const toggle = onToggleShowPassword ?? (() => setLocalShow((value) => !value));

  if (hideToggle) {
    return (
      <Label className="grid gap-1.5">
        {label}
        <Input ref={ref} type={visible ? "text" : "password"} disabled={disabled} {...inputProps} />
      </Label>
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
      <Label className="grid gap-1.5">
        {label}
        <Input ref={ref} type={visible ? "text" : "password"} disabled={disabled} {...inputProps} />
      </Label>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={visible ? "隐藏密码" : "显示密码"}
        aria-pressed={visible}
        onClick={toggle}
        disabled={disabled}
      >
        {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
      </Button>
    </div>
  );
});
