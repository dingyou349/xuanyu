import type { ReactNode } from "react";
import type { Chart } from "../types";
import { TarotNativeBoard } from "./tarot/TarotNativeBoard";

/**
 * The single Tarot route. One layout, one control tree and one Rust
 * calculation path for every original 星阙 deck and spread.
 * Browser preview must not substitute a simulated RWS reading.
 */
export function TarotSpreadBoard({chart,onUpdate,onSaveCase}:{
  chart?:Chart;
  onUpdate?:(updated:any)=>void;
  onSaveCase?:()=>void;
}):ReactNode {
  return <TarotNativeBoard chart={chart} onUpdate={onUpdate} onSaveCase={onSaveCase}/>;
}
