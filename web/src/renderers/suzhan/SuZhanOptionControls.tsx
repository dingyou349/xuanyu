import type { ReactNode } from "react";
import { FieldSelect } from "../../components/shared/index";
import { ASC_RA_OPTIONS, type AscRaMode } from "../../platform/suzhan/ascRaMode";
import type { SuZhanChartOptions, SuZhanOptions } from "../../platform/suzhan/adapters";
import {
  chartShapeName,
  chartTypeName,
  houseStartModeName,
} from "../../platform/suzhan/suzhanCore.js";
import { SU28_GROUPS } from "./suZhanTypes";

interface SuZhanOptionControlsProps {
  options: SuZhanChartOptions;
  ascRaMode: AscRaMode;
  showAscRaMode: boolean;
  onUpdateOptions: (patch: Partial<SuZhanOptions>) => void;
  onUpdateAscRaMode: (mode: AscRaMode) => void;
}

export function SuZhanOptionControls({
  options,
  ascRaMode,
  showAscRaMode,
  onUpdateOptions,
  onUpdateAscRaMode,
}: SuZhanOptionControlsProps): ReactNode {
  return (
    <>
      <FieldSelect
        value={Number(options.szchart)}
        onChange={(value) => onUpdateOptions({ szchart: Number(value) })}
        options={[0, 1, 2, 3, 4, 5, 6, 7].map((value) => ({ value, label: chartTypeName(value) }))}
        ariaLabel="宿盘外盘型"
      />
      <FieldSelect
        value={Number(options.szshape)}
        onChange={(value) => onUpdateOptions({ szshape: Number(value) })}
        options={[0, 1].map((value) => ({ value, label: chartShapeName(value) }))}
        ariaLabel="宿盘盘型"
      />
      <FieldSelect
        value={Number(options.doubingSu28)}
        onChange={(value) => onUpdateOptions({ doubingSu28: Number(value) })}
        groups={SU28_GROUPS}
        ariaLabel="宿度制"
      />
      <FieldSelect
        value={Number(options.houseStartMode)}
        onChange={(value) => onUpdateOptions({ houseStartMode: Number(value) })}
        options={[0, 1].map((value) => ({ value, label: houseStartModeName(value) }))}
        ariaLabel="人事十二宫起盘"
      />
      {showAscRaMode && Number(options.houseStartMode) === 1 && (
        <FieldSelect
          value={ascRaMode}
          onChange={onUpdateAscRaMode}
          options={ASC_RA_OPTIONS}
          ariaLabel="上升取法"
        />
      )}
    </>
  );
}
