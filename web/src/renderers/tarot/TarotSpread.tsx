import "@/styles/modules/metaphysics/metaphysics-tarot.css";
import type { ReactNode } from "react";
import type { Chart } from "../../types";
import { TarotNativeBoard } from "./TarotNativeBoard";

/**
 * The single Tarot route. One layout, one control tree and one Rust
 * calculation path for every original 星阙 deck and spread.
 * Browser preview must not substitute a simulated RWS reading.
 */
export function TarotSpreadBoard({chart,defaultRitualOnFreshEntry,onUpdate,onSaveCase}:{
  chart?:Chart;
  defaultRitualOnFreshEntry?:boolean;
  onUpdate?:(updated:Record<string, unknown> | null)=>void;
  onSaveCase?:()=>void;
}):ReactNode {
  return <TarotNativeBoard chart={chart} defaultRitualOnFreshEntry={defaultRitualOnFreshEntry} onUpdate={onUpdate} onSaveCase={onSaveCase}/>;
}
