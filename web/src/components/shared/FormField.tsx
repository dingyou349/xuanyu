import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "../../design/cn";
import { Input } from "../ui/input";
import { NativeSelect } from "../ui/native-select";
import { FieldRow } from "./FieldLayout";

export interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children?: ReactNode;
}

export function FormField({
  label,
  name,
  error,
  hint,
  children,
  id: suppliedId,
  className,
  "aria-describedby": suppliedDescription,
  "aria-invalid": suppliedInvalid,
  ...props
}: FormFieldProps) {
  const id = suppliedId ?? `xy-field-${name}`;
  const describedBy = [suppliedDescription, error ? `${id}-error` : hint ? `${id}-hint` : undefined].filter(Boolean).join(" ") || undefined;
  return (
    <FieldRow label={label} htmlFor={id} error={error} hint={hint} wrapControl={children != null}>
      {children ?? (
        <Input
          id={id}
          name={name}
          className={cn("xy-input", className)}
          aria-invalid={error ? true : suppliedInvalid}
          aria-describedby={describedBy}
          {...props}
        />
      )}
    </FieldRow>
  );
}

export interface NativeSelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}

export function NativeSelectField({
  label,
  name,
  error,
  hint,
  children,
  id: suppliedId,
  className,
  "aria-describedby": suppliedDescription,
  "aria-invalid": suppliedInvalid,
  ...props
}: NativeSelectFieldProps) {
  const id = suppliedId ?? `xy-field-${name}`;
  const describedBy = [suppliedDescription, error ? `${id}-error` : hint ? `${id}-hint` : undefined].filter(Boolean).join(" ") || undefined;
  return (
    <FieldRow label={label} htmlFor={id} error={error} hint={hint}>
      <NativeSelect
        id={id}
        name={name}
        className={cn("xy-input", className)}
        aria-invalid={error ? true : suppliedInvalid}
        aria-describedby={describedBy}
        {...props}
      >
        {children}
      </NativeSelect>
    </FieldRow>
  );
}
