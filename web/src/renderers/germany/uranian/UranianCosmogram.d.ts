import type { ComponentType } from "react";
import type { UranianReadout, UranianRing } from "../uranianDialModel";

export interface UranianDialComponentProps {
  rings?: UranianRing[];
  points?: ReadonlyArray<unknown>;
  base: number;
  orb: number;
  showTnp?: boolean;
  size?: number;
  onCursorChange?: (rows: UranianReadout[]) => void;
  onSaArc?: (arc: number) => void;
  personal?: Set<string>;
  onlyPersonal?: boolean;
  orbPersonal?: number;
  showAntiscia?: boolean;
  crossPointer?: boolean;
  showHouseFrames?: boolean;
  showSumPoints?: boolean;
  showArcOpenings?: boolean;
  [key: string]: unknown;
}

declare const UranianCosmogram: ComponentType<UranianDialComponentProps>;
export default UranianCosmogram;
