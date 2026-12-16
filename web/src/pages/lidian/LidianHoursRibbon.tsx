import { AlmanacHoursRibbon, type AlmanacHourItem } from "../../components/almanac";

export type { AlmanacHourItem };

export interface LidianHoursRibbonProps {
  hoursList: readonly AlmanacHourItem[];
  selectedShichenIdx: number;
  currentShichenIdx: number;
  isViewingToday: boolean;
  onSelectShichen: (idx: number) => void;
}

export function LidianHoursRibbon(props: LidianHoursRibbonProps) {
  return <AlmanacHoursRibbon {...props} className="xy-lidian-hours-section" />;
}
