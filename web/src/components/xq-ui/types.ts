import type { ReactNode } from "react";

export type XQSize = "small" | "default" | "large";
export type XQTone = "default" | "raised" | "sunken" | "translucent";

export interface XQBaseProps {
  className?: string;
  style?: React.CSSProperties;
  children?: ReactNode;
}
