import { useEffect, useMemo, useState } from "react";
import { fetchFailed, notFetched } from "../degradeCopy";
import {
  buildSuzhanSnapshotForMode,
  normalizeAscRaMode,
  withAscRaMode,
} from "../../platform/suzhan/ascRaMode";
import {
  fetchSuzhanChart,
  su28DataSupport,
  su28MansionFacts,
  suzhanBoardSupport,
  type SuZhanBirth,
  type SuZhanChartBundle,
  type SuZhanChartOptions,
} from "../../platform/suzhan/adapters";
import { buildHouseSuLines } from "../../platform/suzhan/suzhanCore.js";
import {
  displayCoordinate,
  labelOfSu28Mode,
  type SuZhanBoardChart,
} from "./suZhanTypes";

interface UseSuZhanChartDataInput {
  currentBirth: SuZhanBirth | null | undefined;
  options: SuZhanChartOptions;
  revision: number;
  planetDisplay: string[] | null;
  chartDisplayMask: number;
}

export function useSuZhanChartData({
  currentBirth,
  options,
  revision,
  planetDisplay,
  chartDisplayMask,
}: UseSuZhanChartDataInput) {
  const [bundle, setBundle] = useState<(SuZhanChartBundle & { requestKey: string }) | null>(null);
  const [status, setStatus] = useState<string>(() => notFetched("等待起盘时间与地点输入。"));
  const [failureKey, setFailureKey] = useState("");

  const optionsKey = JSON.stringify([
    options.szchart,
    options.szshape,
    options.doubingSu28,
    options.houseStartMode,
    options.hsys,
    options.zodiacal,
    options.siderealAyanamsa,
    options.userAyanT0,
    options.userAyanDeg,
    options.after23NewDay,
    options.lateZiHourUseNextDay,
  ]);
  // 结果必须同时属于当前时地与盘面选项；输入变化的首帧就隐藏旧盘和旧快照。
  const requestKey = JSON.stringify([
    currentBirth?.date,
    currentBirth?.time,
    currentBirth?.zone,
    currentBirth?.lon,
    currentBirth?.lat,
    currentBirth?.gender,
    optionsKey,
    revision,
  ]);
  const synced = Boolean(bundle && bundle.requestKey === requestKey);
  const failed = failureKey === requestKey;
  const support = suzhanBoardSupport(Number(options.szchart), Number(options.szshape), bundle?.boardChart);

  useEffect(() => {
    let active = true;
    setBundle(null);
    setFailureKey("");
    if (!currentBirth || !currentBirth.date || !currentBirth.time) {
      setStatus(notFetched("缺少起盘时刻与地点，暂无法排定宿盘。"));
      return () => { active = false; };
    }
    setStatus("正在计算星历与宿界数据…");
    void fetchSuzhanChart(currentBirth, options)
      .then((result) => {
        if (!active) return;
        setBundle({ ...result, requestKey });
        setStatus(
          `排盘完成：二十八宿 ${result.su28Count} 条宿界、星曜 ${result.objectCount} 个；`
            + `宿法「${labelOfSu28Mode(Number(options.doubingSu28))}」。`,
        );
      })
      .catch((error: unknown) => {
        if (!active) return;
        setFailureKey(requestKey);
        setStatus(fetchFailed(error));
      });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  const dataSupport = bundle ? su28DataSupport(bundle.boardChart, planetDisplay) : { ok: false, reason: "暂无宿界或星曜表数据。" };
  const ready = Boolean(synced && bundle && dataSupport.ok);
  const timeBranch = bundle?.nongli?.bazi?.time?.branch?.cell;
  const houseReady = Boolean(
    ready && (Number(options.houseStartMode) === 1
      || (typeof timeBranch === "string" && timeBranch.length === 1 && "子丑寅卯辰巳午未申酉戌亥".includes(timeBranch))),
  );
  // 盘面另需所选盘型的星座分区，以及盘心所需的真实农历四柱块。
  const boardOk = Boolean(ready && bundle?.drawingNongli && support.ok);
  const boardNote = !synced || !bundle || boardOk ? ""
    : !dataSupport.ok ? notFetched(dataSupport.reason || "宿界或星曜数据暂未就绪。")
    : !support.ok ? notFetched(support.reason || "盘型结构暂未就绪。")
    : notFetched(`盘心所需的农历与四柱暂未就绪（${bundle.nongliError || "未知原因"}）。`);

  const ascRaMode = normalizeAscRaMode(options.ascRaMode);
  const selectedChart = useMemo<SuZhanBoardChart | null>(
    () => (bundle
      ? (withAscRaMode(bundle.boardChart, Number(options.houseStartMode) === 1 ? ascRaMode : "improved") as SuZhanBoardChart | null)
      : null),
    [bundle, options.houseStartMode, ascRaMode],
  );
  const chartRoot = useMemo(
    () => (ready && selectedChart ? { chart: selectedChart, nongli: selectedChart.nongli } : null),
    [ready, selectedChart],
  );
  const drawingChart = useMemo(
    () => (bundle?.drawingNongli && selectedChart ? { ...selectedChart, nongli: bundle.drawingNongli } : null),
    [bundle, selectedChart],
  );
  // The drawing has limited label space; the request and snapshot retain their full coordinates.
  const drawingFields = useMemo(
    () => (bundle ? {
      ...bundle.fields,
      lon: { ...bundle.fields.lon, value: displayCoordinate(bundle.fields.lon.value) },
      lat: { ...bundle.fields.lat, value: displayCoordinate(bundle.fields.lat.value) },
    } : null),
    [bundle],
  );
  const mansionFacts = useMemo(
    () => (ready && bundle ? su28MansionFacts(selectedChart, planetDisplay, chartDisplayMask) : []),
    [ready, bundle, selectedChart, planetDisplay, chartDisplayMask],
  );
  const snapshotText = useMemo(() => {
    if (!houseReady || !bundle || !chartRoot) return "";
    try {
      return buildSuzhanSnapshotForMode(bundle.boardChart, bundle.boardChart?.nongli, bundle.fields, planetDisplay, ascRaMode);
    } catch (error) {
      return `快照生成失败：${error instanceof Error ? error.message : String(error)}`;
    }
  }, [houseReady, bundle, chartRoot, planetDisplay, ascRaMode]);
  const houseSuLines = useMemo(() => {
    if (!houseReady || !bundle || !chartRoot) return [] as string[];
    try {
      return (buildHouseSuLines(chartRoot, selectedChart, planetDisplay, bundle.fields) || []) as string[];
    } catch {
      return [] as string[];
    }
  }, [houseReady, bundle, chartRoot, selectedChart, planetDisplay]);

  const visibleStatus = synced || failed ? status : currentBirth ? "推算中…" : notFetched("缺少起盘时刻与地点。");

  return {
    bundle,
    requestKey,
    synced,
    failed,
    ready,
    boardOk,
    boardNote,
    ascRaMode,
    selectedChart,
    drawingChart,
    drawingFields,
    mansionFacts,
    snapshotText,
    houseSuLines,
    visibleStatus,
  };
}
