import React, { useState } from "react";
import {
  BaZiResultStudio,
  type BaZiResultStudioProps,
} from "./BaZiResultStudio";
import {
  loadSavedBaZiOpt,
  type BaZiOpt,
} from "../../renderers/baziSettings/baziSettingsConstants";

export interface BaZiResultSectionProps {
  techniqueResult?: import('../../techniques/protocol').TechniqueResult;
  baziResult: any;
  columns: any;
  chartName: string;
  chartParams: any;
  baziChartStyle: "fine" | "simple" | "ancient";
  setBaziChartStyle: (style: "fine" | "simple" | "ancient") => void;
  baziOpt?: BaZiOpt;
  setBaziOpt?: React.Dispatch<React.SetStateAction<BaZiOpt>> | ((opt: BaZiOpt) => void);
  showMobileSettingsDrawer?: boolean;
  setShowMobileSettingsDrawer?: (show: boolean) => void;
  onRecalculate?: (updatedParams?: any, updatedName?: string) => void;
  sidebarExtra?: React.ReactNode;
  onChooseLocation?: () => void;
  detailsHeader?: React.ReactNode;
}

export function BaZiResultSection({
  baziResult,
  techniqueResult,
  columns,
  chartName,
  chartParams,
  baziChartStyle,
  setBaziChartStyle,
  baziOpt: propBaziOpt,
  setBaziOpt: propSetBaziOpt,
  showMobileSettingsDrawer: propShowDrawer,
  setShowMobileSettingsDrawer: propSetShowDrawer,
  onRecalculate,
  sidebarExtra,
  onChooseLocation,
  detailsHeader,
}: BaZiResultSectionProps) {
  const [internalBaziOpt, setInternalBaziOpt] = useState<BaZiOpt>(() =>
    loadSavedBaZiOpt()
  );
  const [internalShowDrawer, setInternalShowDrawer] = useState<boolean>(false);

  const baziOpt = propBaziOpt ?? internalBaziOpt;
  const setBaziOpt = propSetBaziOpt ?? setInternalBaziOpt;
  const showMobileSettingsDrawer = propShowDrawer ?? internalShowDrawer;
  const setShowMobileSettingsDrawer =
    propSetShowDrawer ?? setInternalShowDrawer;

  return (
    <BaZiResultStudio
      baziResult={baziResult}
      techniqueResult={techniqueResult}
      columns={columns}
      chartName={chartName}
      chartParams={chartParams}
      baziChartStyle={baziChartStyle}
      setBaziChartStyle={setBaziChartStyle}
      baziOpt={baziOpt}
      setBaziOpt={setBaziOpt}
      showMobileSettingsDrawer={showMobileSettingsDrawer}
      setShowMobileSettingsDrawer={setShowMobileSettingsDrawer}
      onRecalculate={onRecalculate}
      sidebarExtra={sidebarExtra}
      onChooseLocation={onChooseLocation}
      detailsHeader={detailsHeader}
    />
  );
}

export { BaZiResultStudio };
export type { BaZiResultStudioProps };
