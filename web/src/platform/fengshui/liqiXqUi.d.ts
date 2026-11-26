import type { CSSProperties, ReactNode } from "react";

type Value = string | number;
type Option = { value: Value; label: ReactNode; disabled?: boolean };
type Change = { target: { value: Value } };

export function XQSelect(props: {
  value?: Value | null;
  options?: Option[];
  children?: ReactNode;
  onChange?: (event: Change) => void;
  style?: CSSProperties;
  className?: string;
  disabled?: boolean;
  size?: string;
  dropdownMatchSelectWidth?: boolean;
  "aria-label"?: string;
}): ReactNode;
export namespace XQSelect {
  function Option(props: { value: Value; children: ReactNode; disabled?: boolean }): ReactNode;
  function OptGroup(props: { label: string; children: ReactNode }): ReactNode;
}

export function XQSegmented(props: {
  value: Value;
  options: Option[];
  onChange?: (event: Change) => void;
  className?: string;
  style?: CSSProperties;
  size?: string;
  ariaLabel?: string;
}): ReactNode;
