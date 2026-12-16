import type { CSSProperties, ReactNode } from "react";

export type SharedControlSize = "small" | "default" | "large";
export type SharedSurfaceTone = "default" | "raised" | "sunken" | "translucent";

export interface SharedBaseProps {
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}
