import { useCallback, useEffect, useRef, useState } from "react";
import { archiveRepository } from "../../archive/repository";
import { pairSourceChart } from "../../ai/pairContext";
import { validateSiderealAyanamsa, type CustomAyanamsa } from "../astroSettings/astroCustomAyanamsa";
import { stripDivinationClassical } from "../horary/useDivinationClassical";
import {
  buildElectionSnapshot,
  calculateElectionChartForMoment,
  fetchElectionMundaneSet,
  fetchElectionPdHits,
  fetchElectionReturnSet,
  natalParamsOf,
  normalizeDateText,
  normalizeTimeText,
  resolveElectionParams,
  runElectionScan,
} from "../../platform/election";
import type { ElectionGeo, MundaneSetResult, PdHit, ReturnSetResult } from "../../platform/election/electionNative";
import {
  asRecord,
  coordinateValue,
  electionResultOf,
  type ElectionChartResult,
  type ElectionJudgment,
  type ElectionScanState,
  type SelectedNatalChart,
} from "./electionTypes";

export function useElectionNatalPicker(chartRec: Record<string, unknown> | null, geo: ElectionGeo) {
  const [natalPickerOpen, setNatalPickerOpen] = useState(false);
  const [natalOptions, setNatalOptions] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedNatal, setSelectedNatal] = useState<SelectedNatalChart | null>(null);
  const [natalLoading, setNatalLoading] = useState(false);
  const [natalError, setNatalError] = useState("");
  const natalSequence = useRef(0);

  useEffect(() => () => { natalSequence.current += 1; }, []);

  const openNatalPicker = async () => {
    setNatalPickerOpen(true); setNatalError("");
    try {
      const rows = await archiveRepository.listLocal({ recordType: "chart" });
      setNatalOptions(rows.filter(row => row.recordType === "chart" && row.chart).map(row => ({ id: row.id, name: row.name || "未命名" })));
    } catch (reason) { setNatalError(reason instanceof Error ? reason.message : String(reason)); }
  };

  const selectNatal = async (id: string) => {
    const token = ++natalSequence.current;
    setNatalLoading(true); setNatalError("");
    try {
      let source: Record<string, unknown> | null = chartRec;
      if (id !== "current") {
        const record = await archiveRepository.getLocal(id);
        if (!record || record.recordType !== "chart" || !record.chart) throw new Error("找不到完整命盘");
        source = asRecord(pairSourceChart({ ...record.chart, name: record.name }));
      }
      const natalInput = natalParamsOf(electionResultOf(source), asRecord(source?.params) || {});
      if (!natalInput) throw new Error("命盘缺少出生时间、时区或经纬度");
      const natalGeo: ElectionGeo = {
        ...geo, zone: String(natalInput.zone), lat: natalInput.lat, lon: natalInput.lon,
        gpsLat: natalInput.gpsLat ?? natalInput.lat, gpsLon: natalInput.gpsLon ?? natalInput.lon,
      };
      const natalChartResult = await calculateElectionChartForMoment(natalInput.date, natalInput.time, natalGeo, "择日·本命盘") as ElectionChartResult;
      if (token !== natalSequence.current) return;
      setSelectedNatal({
        name: typeof source?.name === "string" && source.name ? source.name : "本命",
        result: natalChartResult,
        params: natalInput as unknown as Record<string, unknown>,
      });
      setNatalPickerOpen(false);
    } catch (reason) { if (token === natalSequence.current) setNatalError(reason instanceof Error ? reason.message : String(reason)); }
    finally { if (token === natalSequence.current) setNatalLoading(false); }
  };

  const clearNatal = () => { natalSequence.current++; setSelectedNatal(null); };
  const closeNatalPicker = () => { natalSequence.current++; setNatalLoading(false); setNatalPickerOpen(false); };

  return {
    natalPickerOpen, natalOptions, selectedNatal, natalLoading, natalError,
    openNatalPicker, selectNatal, clearNatal, closeNatalPicker,
  };
}

export interface UseElectionIntegrationsArgs {
  referenceLayout: boolean;
  natalResult: ElectionChartResult | null;
  natalParams: Record<string, unknown> | null;
  activeMoment: string;
  effectiveMoment: string | null;
  hasGeo: boolean;
  geo: ElectionGeo;
  westSchool: string;
  calibre: Record<string, unknown>;
  topicId: string;
  opts: Record<string, unknown>;
  setElecDate: (value: string) => void;
  setElecTime: (value: string) => void;
  loadChartAtMoment: (targetMoment: string, overrideGeo?: ElectionGeo) => Promise<void>;
}

export function useElectionIntegrations(args: UseElectionIntegrationsArgs) {
  const {
    referenceLayout, natalResult, natalParams, activeMoment, effectiveMoment,
    hasGeo, geo, westSchool, calibre, topicId, opts, setElecDate, setElecTime, loadChartAtMoment,
  } = args;

  const [returns, setReturns] = useState<ReturnSetResult | null>(null);
  const [returnsBusy, setReturnsBusy] = useState(false);
  const [returnsError, setReturnsError] = useState("");
  const [pdHits, setPdHits] = useState<PdHit[] | null>(null);
  const [pdBusy, setPdBusy] = useState(false);
  const [pdError, setPdError] = useState("");
  const [mundaneData, setMundaneData] = useState<MundaneSetResult | null>(null);
  const [mundaneBusy, setMundaneBusy] = useState(false);
  const [mundaneError, setMundaneError] = useState("");
  const [scanState, setScanState] = useState<ElectionScanState>({ busy: false, mode: "hours", done: 0, total: 0, result: null, error: "" });
  const scanCancelRef = useRef(false);
  const scanSequence = useRef(0);
  const reqSeq = useRef({ returns: 0, pd: 0, mundane: 0 });

  const fetchReturnsNow = useCallback(async () => {
    setReturnsError("");
    if (!natalResult) { setReturnsError("请先选择要合参的本命盘。"); return; }
    if (!natalParams) { setReturnsError("暂无数据：本命缺完整出生日期/时刻/时区/经纬度。"); return; }
    if (!activeMoment) { setReturnsError("暂无数据：缺择日时刻。"); return; }
    if (!hasGeo) { setReturnsError("暂无数据：缺择日时区/经纬度。"); return; }
    const token = ++reqSeq.current.returns;
    setReturnsBusy(true);
    try {
      const rs = await fetchElectionReturnSet(natalResult, activeMoment, geo);
      if (token === reqSeq.current.returns) setReturns(rs);
    } catch (reason) {
      if (token === reqSeq.current.returns) { setReturns(null); setReturnsError(reason instanceof Error ? reason.message : String(reason)); }
    } finally { if (token === reqSeq.current.returns) setReturnsBusy(false); }
  }, [natalResult, natalParams, activeMoment, hasGeo, geo]);

  const fetchPdNow = useCallback(async () => {
    setPdError("");
    if (!natalParams) { setPdError("暂无数据：本命缺完整出生日期/时刻/时区/经纬度。"); return; }
    if (!activeMoment) { setPdError("暂无数据：缺择日日期。"); return; }
    const token = ++reqSeq.current.pd;
    setPdBusy(true);
    try {
      const eff = resolveElectionParams(westSchool, {}, Object.keys(calibre).length ? calibre : null);
      let pdParams: Record<string, unknown> = natalParams;
      if (referenceLayout) {
        const { userAyanT0: _oldT0, userAyanDeg: _oldDeg, ...birthParams } = natalParams;
        const custom = validateSiderealAyanamsa(geo.zodiacal, geo.siderealAyanamsa, geo.userAyanT0, geo.userAyanDeg);
        pdParams = { ...birthParams, hsys: geo.hsys, zodiacal: geo.zodiacal, siderealAyanamsa: geo.siderealAyanamsa, ...custom };
      }
      const hits = await fetchElectionPdHits(pdParams as Parameters<typeof fetchElectionPdHits>[0], activeMoment.slice(0, 10), { pdTimeKey: eff.pdTimeKey });
      if (token === reqSeq.current.pd) setPdHits(hits);
    } catch (reason) {
      if (token === reqSeq.current.pd) { setPdHits(null); setPdError(reason instanceof Error ? reason.message : String(reason)); }
    } finally { if (token === reqSeq.current.pd) setPdBusy(false); }
  }, [natalParams, activeMoment, westSchool, calibre, referenceLayout, geo]);

  const fetchMundaneNow = useCallback(async () => {
    setMundaneError("");
    if (!activeMoment) { setMundaneError("暂无数据：先设择日日期/时刻。"); return; }
    if (!hasGeo) { setMundaneError("暂无数据：时势合参需要时区/经纬度。"); return; }
    const token = ++reqSeq.current.mundane;
    setMundaneBusy(true);
    try {
      const data = await fetchElectionMundaneSet(activeMoment.slice(0, 10), geo);
      if (token === reqSeq.current.mundane) setMundaneData(data);
    } catch (reason) {
      if (token === reqSeq.current.mundane) { setMundaneData(null); setMundaneError(reason instanceof Error ? reason.message : String(reason)); }
    } finally { if (token === reqSeq.current.mundane) setMundaneBusy(false); }
  }, [activeMoment, hasGeo, geo]);

  const runScanNow = useCallback(async (mode: "hours" | "days") => {
    if (!effectiveMoment) { setScanState(prev => ({ ...prev, error: "暂无数据：先设择日日期/时刻。", result: null })); return; }
    if (!hasGeo) { setScanState(prev => ({ ...prev, error: "暂无数据：择优扫描需要时区/经纬度。", result: null })); return; }
    const token = ++scanSequence.current;
    scanCancelRef.current = false;
    setScanState({ busy: true, mode, done: 0, total: 0, result: null, error: "" });
    try {
      const scanResult = await runElectionScan({
        mode, baseMoment: effectiveMoment, geo, topicId, runOpts: opts, concurrency: 3,
        isCancelled: () => scanCancelRef.current || token !== scanSequence.current,
        onProgress: ({ done, total }) => { if (token === scanSequence.current) setScanState(prev => ({ ...prev, done, total })); },
      });
      if (token === scanSequence.current) setScanState(prev => ({ ...prev, busy: false, result: scanResult, done: scanResult.done, total: scanResult.total }));
    } catch (reason) {
      if (token === scanSequence.current) setScanState(prev => ({ ...prev, busy: false, error: reason instanceof Error ? reason.message : String(reason) }));
    }
  }, [effectiveMoment, hasGeo, geo, topicId, opts]);

  const applyScanCandidate = useCallback((momentStr: string) => {
    const [datePart, timePart] = String(momentStr || "").trim().split(/[ T]/);
    setElecDate(normalizeDateText(datePart));
    setElecTime(normalizeTimeText(timePart));
    void loadChartAtMoment(momentStr);
  }, [setElecDate, setElecTime, loadChartAtMoment]);

  const integrationKey = JSON.stringify([natalResult ? natalParams : null, activeMoment, effectiveMoment, geo, westSchool]);
  const selectedPdTimeKey = resolveElectionParams(westSchool, {}, calibre).pdTimeKey;
  useEffect(() => {
    reqSeq.current.returns += 1; reqSeq.current.pd += 1; reqSeq.current.mundane += 1;
    setReturns(null); setReturnsError(""); setReturnsBusy(false);
    setPdHits(null); setPdError(""); setPdBusy(false);
    setMundaneData(null); setMundaneError(""); setMundaneBusy(false);
  }, [integrationKey]);
  const scanKey = JSON.stringify([effectiveMoment, geo, topicId, opts]);
  useEffect(() => {
    scanSequence.current += 1; scanCancelRef.current = true;
    setScanState(prev => ({ ...prev, busy: false, done: 0, total: 0, result: null, error: "" }));
  }, [scanKey]);
  useEffect(() => { reqSeq.current.pd += 1; setPdHits(null); setPdError(""); setPdBusy(false); }, [selectedPdTimeKey]);
  useEffect(() => () => {
    scanSequence.current += 1; scanCancelRef.current = true;
    reqSeq.current.returns += 1; reqSeq.current.pd += 1; reqSeq.current.mundane += 1;
  }, []);

  return {
    returns, returnsBusy, returnsError, fetchReturnsNow,
    pdHits, pdBusy, pdError, fetchPdNow,
    mundaneData, mundaneBusy, mundaneError, fetchMundaneNow,
    scanState, runScanNow, cancelScan: () => { scanCancelRef.current = true; }, applyScanCandidate,
  };
}

export interface SaveElectionCaseArgs {
  result: ElectionChartResult;
  judgment: ElectionJudgment;
  caseName: string;
  caseNotes: string;
  effectiveDate: string;
  effectiveTime: string;
  effectiveZone: string;
  effectiveLat: string;
  effectiveLon: string;
  houseSystem: number;
  zodiacal: number;
  ayanamsa: string;
  customAyanamsa: CustomAyanamsa | null;
  cityName: string;
  classicalCaseValues: Record<string, unknown>;
  topicId: string;
  westSchool: string;
  calibre: Record<string, unknown>;
  tradeSide: string;
  talismanStar: string;
  surgeryPart: string;
  surgeryPartOpposite: boolean;
  crisisDate: string;
  returns: ReturnSetResult | null;
  pdHits: PdHit[] | null;
}

export async function saveElectionCaseRecord(args: SaveElectionCaseArgs): Promise<void> {
  const name = args.caseName.trim();
  if (!name || [...name].length > 80) throw new Error("事件名称须为 1 至 80 个字符。");
  const latitude = coordinateValue(args.effectiveLat, "lat");
  const longitude = coordinateValue(args.effectiveLon, "lon");
  if (latitude === null || longitude === null) throw new Error("地点经纬度无效。");
  const baseParams = stripDivinationClassical(args.result.params);
  const siderealAyanamsa = args.zodiacal ? args.ayanamsa : "";
  const eventChart = {
    kind: "germany" as const,
    name,
    coreVersion: "election-v1",
    calculatedAt: new Date().toISOString(),
    params: {
      ...baseParams, ...args.classicalCaseValues,
      date: args.effectiveDate, time: args.effectiveTime, zone: args.effectiveZone,
      latitude, longitude, hsys: args.houseSystem, zodiacal: args.zodiacal, siderealAyanamsa,
      ...(args.zodiacal === 1 && args.ayanamsa === "user" && args.customAyanamsa ? args.customAyanamsa : {}),
      gender: "unknown", ...(args.cityName ? { cityName: args.cityName } : {}),
    },
    result: {
      ...args.result,
      params: {
        ...baseParams, ...args.classicalCaseValues,
        date: args.effectiveDate, time: args.effectiveTime, zone: args.effectiveZone,
        latitude, longitude, hsys: args.houseSystem, zodiacal: args.zodiacal, siderealAyanamsa,
      },
    },
  };
  const snapshot = buildElectionSnapshot(args.judgment, { returnSet: args.returns, pdHits: args.pdHits }) || "";
  await archiveRepository.saveLocal(eventChart, {
    recordType: "case",
    name,
    notes: args.caseNotes,
    settings: {
      schema: "divination-election-v1",
      module: "election",
      extra: {
        topicId: args.topicId, westSchool: args.westSchool, electionParams: args.calibre,
        tradeSide: args.tradeSide, talismanStar: args.talismanStar, surgeryPart: args.surgeryPart,
        surgeryPartOpposite: args.surgeryPartOpposite, crisisDate: args.crisisDate,
      },
      aiSnapshot: snapshot,
    },
  });
}
