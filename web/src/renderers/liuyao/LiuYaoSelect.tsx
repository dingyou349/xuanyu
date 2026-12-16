import { Children, isValidElement, type ReactNode } from "react";
import { FieldSelect } from "../../components/shared/FieldSelect";

type OptionProps = { value: string | number; children: ReactNode; disabled?: boolean };

/** Keep the existing option lists while rendering the shared Base UI select. */
export function LiuYaoSelect({ children, value, onChange, disabled, title, searchable, searchPlaceholder, "aria-label": ariaLabel }: {
  children: ReactNode;
  value: string | number;
  onChange?: (value: string) => void;
  disabled?: boolean;
  title?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  "aria-label": string;
}) {
  const options = Children.toArray(children).flatMap(child => {
    if (!isValidElement<OptionProps>(child) || child.type !== "option") return [];
    const { value: optionValue, children: label, disabled: optionDisabled } = child.props;
    return [{ value: String(optionValue), label: Children.toArray(label).join(""), disabled: optionDisabled }];
  });
  return <FieldSelect ariaLabel={ariaLabel} value={String(value)} options={options}
    disabled={disabled} title={title} onChange={onChange} searchable={searchable} searchPlaceholder={searchPlaceholder} />;
}
