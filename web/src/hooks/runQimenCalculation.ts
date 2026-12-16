import type { MutableRefObject } from "react";
import type { Chart } from "../types";
import type { ComputeQimenParams, QimenCalendarSource } from "../platform/qimen/qimenFormat";
import { techniqueCalculationErrorMessage } from "../utils/techniqueCalculationError";

export interface RunQimenCalculationArgs {
  epoch: number;
  calculateEpoch: MutableRefObject<number>;
  qimenParams: ComputeQimenParams;
  effName: string;
  targetKind: string;
  targetLabel: string;
  cacheKey: string;
  requestProfileKey: string;
  setCachedTechniqueChart: (key: string, chart: Chart, profileKey: string) => void;
  publishResult: (chart: Chart) => void;
  setFormError: (message: string) => void;
  setNotice: (notice: string) => void;
  setCalculating: (calculating: boolean) => void;
}

export function runQimenCalculation({
  epoch,
  calculateEpoch,
  qimenParams,
  effName,
  targetKind,
  targetLabel,
  cacheKey,
  requestProfileKey,
  setCachedTechniqueChart,
  publishResult,
  setFormError,
  setNotice,
  setCalculating,
}: RunQimenCalculationArgs): void {
  let calendar: QimenCalendarSource | undefined;
  void (async () => {
    const [
      { resolveQimenRoute, buildLocalQimenChart },
      { calculateQimenWorkspace, computeQimenFull, resolveQimenCalendar },
    ] = await Promise.all([
      import("../platform/qimen/route"),
      import("../platform/qimen/qimenWorkspace"),
    ]);
    if (epoch !== calculateEpoch.current) return;
    const decision = resolveQimenRoute(qimenParams);
    const localChart = () =>
      buildLocalQimenChart(qimenParams, {
        computeQimenFull: (params) => computeQimenFull(params, calendar),
      }) as unknown as Chart;

    try {
      const resolved = await resolveQimenCalendar(qimenParams);
      if (epoch !== calculateEpoch.current) return;
      calendar = resolved;
      const data = decision.needsLocalEngine
        ? localChart()
        : await calculateQimenWorkspace(effName, qimenParams, resolved);
      if (data && epoch === calculateEpoch.current) {
        setCachedTechniqueChart(cacheKey, data, requestProfileKey);
        publishResult(data);
      }
    } catch (error) {
      if (epoch !== calculateEpoch.current) return;
      const message = techniqueCalculationErrorMessage(error, targetKind, targetLabel);
      if (calendar && decision.needsLocalEngine) {
        setFormError(message);
        setNotice(message);
        return;
      }
      try {
        const offlineChart = localChart();
        const note = calendar
          ? "在线排盘暂不可用，已切换为离线排盘"
          : "历法服务暂不可用，已切换为离线排盘";
        setNotice(`${message}（${note}）`);
        publishResult(offlineChart);
      } catch (localError) {
        const fullMessage = `${message} ${techniqueCalculationErrorMessage(localError, targetKind, targetLabel)}`;
        setFormError(fullMessage);
        setNotice(fullMessage);
      }
    } finally {
      if (epoch === calculateEpoch.current) setCalculating(false);
    }
  })().catch((error) => {
    if (epoch !== calculateEpoch.current) return;
    const message = techniqueCalculationErrorMessage(error, targetKind, targetLabel);
    setFormError(message);
    setNotice(message);
    setCalculating(false);
  });
}
