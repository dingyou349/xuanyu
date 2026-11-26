import { Children, cloneElement, isValidElement, useId, type AriaAttributes, type CSSProperties, type ReactNode } from "react";
import { Input } from "../ui/input";
import { NativeSelect } from "../ui/native-select";
import { Textarea } from "../ui/textarea";
import { cn } from "../../design/cn";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui/field";
import { TEXT_BODY, TEXT_HINT } from "./text";

/**
 * 表单两件套：字段行（label + 控件 + 错误/提示）与控件说明块（icon + 主文案 + 副文案）。
 *
 * 适用场景：
 * - `FieldRow` → XQField / XQSelectField。二者此前各写一遍
 *   「label.xy-field + .xy-field-label + 控件 + .xy-field-error/.xy-field-hint」，
 *   错误与提示的优先级（有错就不显示提示）也在两处各判断一次。
 * - `ControlCaption` → XQCheckbox / XQSwitch。二者此前各写一遍
 *   「[icon] + 12px 主文案 + 11px 副文案」的竖向堆叠。
 *
 * 注意：两者都要把 `.xy-field*` 类名留在 DOM 上——styles/v2/components.css 里有
 * 它们的完整定义，换成纯令牌类会丢焦点环与移动端触控高度。
 */

type FieldRowContent = {
  label: ReactNode;
  /** 关联控件 id；由调用方生成，保证 label 与控件可点关联。 */
  error?: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  density?: "default" | "compact";
  /** Preserve the field container's selector for compound controls. */
  "data-slot"?: string;
  /** 自定义控件保留原有的隐式标签关联。 */
};
export type FieldRowProps = FieldRowContent & (
  | { htmlFor: string; wrapControl?: boolean }
  | { htmlFor?: never; wrapControl: true }
);

export function FieldRow({ label, htmlFor, error, hint, children, className = "", style, density = "default", "data-slot": slot = "field", wrapControl = false }: FieldRowProps) {
  const generatedId = useId();
  const fieldId = htmlFor ?? `field-${generatedId}`;
  const descriptionId = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;
  // Enhance direct known controls only; opaque composite controls retain their explicit association API.
  const content = Children.map(children, child => {
    if (!descriptionId || !isValidElement<AriaAttributes>(child)) return child;
    const known = child.type === Input || child.type === NativeSelect || child.type === Textarea ||
      child.type === "input" || child.type === "select" || child.type === "textarea";
    if (!known) return child;
    const describedBy = [...new Set([...(child.props["aria-describedby"] ?? "").split(/\s+/).filter(Boolean), descriptionId])].join(" ");
    return cloneElement(child, { "aria-describedby": describedBy, "aria-invalid": error ? true : child.props["aria-invalid"] });
  });
  return (
    <Field style={style} className={cn("xy-field", error && "has-error", className)} data-slot={slot} data-field-density={density} data-invalid={error ? true : undefined}>
      {wrapControl ? (
        <FieldLabel className="w-full flex-col items-stretch gap-[6px] select-text">
          <span className="xy-field-label">{label}</span>
          {content}
        </FieldLabel>
      ) : (
        <>
          {label != null && label !== false && <FieldLabel className="xy-field-label" htmlFor={htmlFor}>{label}</FieldLabel>}
          {content}
        </>
      )}
      {error ? (
        <FieldError id={`${fieldId}-error`} className="xy-field-error">{error}</FieldError>
      ) : hint ? (
        <FieldDescription id={`${fieldId}-hint`} className="xy-field-hint">{hint}</FieldDescription>
      ) : null}
    </Field>
  );
}

export interface ControlCaptionProps {
  icon?: ReactNode;
  label?: ReactNode;
  subtitle?: ReactNode;
  labelId?: string;
  subtitleId?: string;
  className?: string;
}

export function ControlCaption({ icon, label, subtitle, labelId, subtitleId, className = "" }: ControlCaptionProps) {
  return (
    <span className={cn("xy-control-caption flex flex-col", className)}>
      <span className="flex items-center gap-1.5">
        {icon}
        {label ? <span id={labelId} className={TEXT_BODY}>{label}</span> : null}
      </span>
      {subtitle ? <span id={subtitleId} className={TEXT_HINT}>{subtitle}</span> : null}
    </span>
  );
}

/** 控件说明块是否有内容——调用方据此决定包不包 <label>。 */
export function hasCaption(icon: ReactNode, label: ReactNode, subtitle: ReactNode): boolean {
  return Boolean(icon || label || subtitle);
}
