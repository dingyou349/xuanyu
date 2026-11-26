/**
 * 承载原语：`ui/input` 与 `ui/native-select`。
 *
 * 字段外壳（label + 控件 + 错误/提示，且「有错就不显示提示」的优先级）已抽到
 * `shared/FieldLayout` 的 `FieldRow`，与 XQCheckbox / XQSwitch 的说明块同源。
 * `.xy-field*` 类名保留在 DOM 上——styles/v2/components.css 里有它们的完整定义
 * （含焦点环与移动端触控高度），换成纯令牌类会丢样式。
 */
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "../../design/cn";
import { Input } from "../ui/input";
import { NativeSelect } from "../ui/native-select";
import { FieldRow } from "../shared/FieldLayout";

export interface XQFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children?: ReactNode;
}

/** 表单字段（label + input + 错误/提示）。承载原语：`ui/input`。 */
export function XQField({ label, name, error, hint, children, id: suppliedId, className, "aria-describedby": suppliedDescription, "aria-invalid": suppliedInvalid, ...props }: XQFieldProps) {
  const id = suppliedId ?? `xy-field-${name}`;
  const describedBy = [suppliedDescription, error ? `${id}-error` : hint ? `${id}-hint` : undefined].filter(Boolean).join(" ") || undefined;
  return (
    <FieldRow label={label} htmlFor={id} error={error} hint={hint} wrapControl={children != null}>
      {children ?? <Input unstyled id={id} name={name} className={cn("xy-input", className)} aria-invalid={error ? true : suppliedInvalid} aria-describedby={describedBy} {...props} />}
    </FieldRow>
  );
}

export interface XQSelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}

/** 下拉字段。承载原语：shadcn NativeSelect，保留移动端原生选择器。 */
export function XQSelectField({ label, name, error, hint, children, id: suppliedId, className, "aria-describedby": suppliedDescription, "aria-invalid": suppliedInvalid, ...props }: XQSelectFieldProps) {
  const id = suppliedId ?? `xy-field-${name}`;
  const describedBy = [suppliedDescription, error ? `${id}-error` : hint ? `${id}-hint` : undefined].filter(Boolean).join(" ") || undefined;
  return (
    <FieldRow label={label} htmlFor={id} error={error} hint={hint}>
      <NativeSelect unstyled id={id} name={name} className={cn("xy-input", className)} aria-invalid={error ? true : suppliedInvalid} aria-describedby={describedBy} {...props}>
        {children}
      </NativeSelect>
    </FieldRow>
  );
}
