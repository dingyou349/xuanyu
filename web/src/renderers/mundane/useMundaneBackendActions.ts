import { useCallback, useEffect, useRef, type MutableRefObject } from "react";
import type { ElectionGeo } from "../../platform/election/electionNative";
import {
  BARBAULT_SETS,
  INGRESSES,
  ServerRoot,
  chartParamsForAnalysis,
  computeNavanayaka,
  fetchMundaneEvents,
  fetchPreciseJieqiSeed,
  mundaneFactsOf,
  nativeRequest,
  yearLabel,
  ymd,
} from "../../platform/mundane/index";
import {
  BE_HINT,
  asRecord,
  unwrapResult,
  useBackendTask,
  type MundaneBarbaultResult,
  type MundaneCapital,
  type MundaneChartResult,
  type MundaneEclipseDetail,
  type MundaneFacts,
  type MundaneGeo,
  type MundaneGreatConjRow,
  type MundaneIngressItem,
  type MundaneNavanayakaData,
  type MundanePatternsResult,
  type MundaneRectificationRow,
  type MundaneScanRow,
  type MundaneSeasonalSeed,
  type MundaneSecondaryResult,
  type MundaneSolarReturnRow,
} from "./mundaneTypes";

export interface UseMundaneBackendActionsArgs {
  referenceLayout: boolean;
  type: string;
  activeTab: string;
  yearNow: number;
  value: MundaneChartResult | null;
  facts: MundaneFacts | null;
  geo: MundaneGeo;
  needsGeo: boolean;
  zoneUse: string;
  lat: number | undefined;
  lon: number | undefined;
  solunarTypeKey: string;
  rectYears: number[];
  eventDate: string;
  eventTime: string;
  eventZone: string;
  eventLat: string;
  eventLon: string;
  eventBusy: boolean;
  houseSystem: number;
  zodiacal: number;
  ayanamsa: string;
  tradition: number;
  overridesKey: string;
  eventSequence: MutableRefObject<number>;
  tropicalBackup: MutableRefObject<{ hsys: number; ayanamsa: string; tradition: number } | null>;
  currentEventMatchesInput: () => boolean;
  loadEventMoment: (moment: string, nextGeo?: ElectionGeo, existingToken?: number, syncInput?: boolean) => Promise<boolean>;
  setSelectedMoment: (value: string) => void;
  setRelocCity: (value: string) => void;
  setEventBusy: (value: boolean) => void;
  setEventError: (value: string) => void;
  setIngressMoment: (value: string) => void;
  setZodiacal: (value: number) => void;
  setAyanamsa: (value: string) => void;
  setHouseSystem: (value: number) => void;
  setTradition: (value: number) => void;
}

export function useMundaneBackendActions(args: UseMundaneBackendActionsArgs) {
  const {
    referenceLayout, type, activeTab, yearNow, value, facts, geo, needsGeo, zoneUse, lat, lon,
    solunarTypeKey, rectYears, eventDate, eventTime, eventZone, eventLat, eventLon, eventBusy,
    houseSystem, zodiacal, ayanamsa, tradition, overridesKey, eventSequence, tropicalBackup,
    currentEventMatchesInput, loadEventMoment, setSelectedMoment, setRelocCity, setEventBusy,
    setEventError, setIngressMoment, setZodiacal, setAyanamsa, setHouseSystem, setTradition,
  } = args;

  const scan = useBackendTask<MundaneScanRow[]>();
  const seasonal = useBackendTask<MundaneSeasonalSeed>();
  const eclipseDetail = useBackendTask<MundaneEclipseDetail>();
  const greatConj = useBackendTask<MundaneGreatConjRow[]>();
  const barbault = useBackendTask<MundaneBarbaultResult>();
  const ingressRoot = useBackendTask<{ moment: string }>();
  const navanayaka = useBackendTask<MundaneNavanayakaData>();
  const solarReturn = useBackendTask<MundaneSolarReturnRow>();
  const secondary = useBackendTask<MundaneSecondaryResult>();
  const relocated = useBackendTask<MundaneFacts>();
  const rectification = useBackendTask<MundaneRectificationRow[]>();
  const patterns = useBackendTask<MundanePatternsResult>();
  const patternsChartRef = useRef<MundaneChartResult | null>(null);
  const patternsKeyRef = useRef<string>("");

  const resetPatternsForChart = useCallback(() => {
    patternsChartRef.current = null;
    patterns.invalidate();
  }, [patterns.invalidate]);

  const invalidateAllTasks = useCallback(() => {
    scan.invalidate(); seasonal.invalidate(); eclipseDetail.invalidate(); ingressRoot.invalidate();
    greatConj.invalidate(); barbault.invalidate(); navanayaka.invalidate(); solarReturn.invalidate();
    secondary.invalidate(); relocated.invalidate(); rectification.invalidate(); patterns.invalidate();
    patternsChartRef.current = null;
  }, [
    scan.invalidate, seasonal.invalidate, eclipseDetail.invalidate, ingressRoot.invalidate,
    greatConj.invalidate, barbault.invalidate, navanayaka.invalidate, solarReturn.invalidate,
    secondary.invalidate, relocated.invalidate, rectification.invalidate, patterns.invalidate,
  ]);

  useEffect(() => {
    if (referenceLayout) { patternsChartRef.current = null; patterns.invalidate(); }
  }, [referenceLayout, value, patterns.invalidate]);

  useEffect(() => {
    rectification.invalidate();
    relocated.invalidate();
    setRelocCity("");
  }, [type, value, eventDate, eventTime, eventZone, eventLat, eventLon, houseSystem, zodiacal, ayanamsa, rectYears, rectification.invalidate, relocated.invalidate, setRelocCity]);

  const previousType = useRef(type);
  useEffect(() => {
    if (previousType.current !== type) {
      previousType.current = type; setSelectedMoment(""); eclipseDetail.invalidate();
    }
  }, [type, eclipseDetail.invalidate, setSelectedMoment]);

  useEffect(() => {
    scan.invalidate(); seasonal.invalidate();
  }, [type, yearNow, geo.zone, geo.lat, geo.lon, overridesKey, scan.invalidate, seasonal.invalidate]);

  // 保留旧版面板的自动分析；参考布局由用户在判读页主动触发。
  useEffect(() => {
    if (referenceLayout || activeTab !== "judge" || !value) return;
    const params = chartParamsForAnalysis(value, { zone: zoneUse, lat: lat ?? undefined, lon: lon ?? undefined });
    if (!params) return;
    const key = JSON.stringify(params);
    if (patternsKeyRef.current === key) return;
    patternsKeyRef.current = key;
    void patterns.run(async () => {
      const res = await nativeRequest(`${ServerRoot}/astroextra/analysis`, { body: JSON.stringify(params) });
      const r = asRecord(unwrapResult(res));
      if (!r || !Array.isArray(r.patterns)) throw new Error(BE_HINT);
      return r as MundanePatternsResult;
    });
  }, [referenceLayout, activeTab, value, zoneUse, lat, lon, patterns.run]);

  const runScan = useCallback(() => {
    const kind = (type === "solecl" || type === "lunecl") ? "eclipses" : "lunations";
    void scan.run(async () => {
      const res = await fetchMundaneEvents({
        startDate: ymd(yearNow, 1, 1), endDate: ymd(yearNow, 12, 31), zone: geo.zone,
        lat: geo.lat, lon: geo.lon, gpsLat: geo.gpsLat, gpsLon: geo.gpsLon, kinds: [kind],
      }) as { err?: unknown; lunations?: MundaneScanRow[]; eclipses?: MundaneScanRow[] };
      if (res.err) throw new Error(BE_HINT);
      if (type === "newmoon") return (res.lunations || []).filter(l => l.phase === "New Moon");
      if (type === "fullmoon") return (res.lunations || []).filter(l => l.phase === "Full Moon");
      if (type === "solecl") return (res.eclipses || []).filter(e => e.kind === "solar");
      return (res.eclipses || []).filter(e => e.kind === "lunar");
    });
  }, [scan, type, yearNow, geo]);

  const selectScanRow = useCallback((row: MundaneScanRow) => {
    const moment = String(row.localTime || "");
    if (referenceLayout) {
      setSelectedMoment("");
      void loadEventMoment(moment, geo as ElectionGeo, undefined, true).then(ok => { if (ok) setSelectedMoment(moment); });
    } else setSelectedMoment(moment);
    if (type === "solecl" || type === "lunecl") {
      void eclipseDetail.run(async () => {
        const [date, time] = moment.split(/[ T]/);
        const res = await nativeRequest("/astroextra/eclipsedetail", {
          body: JSON.stringify({ date, time: time || "00:00:00", zone: geo.zone, eclipseKind: row.kind }),
        });
        const result = asRecord(unwrapResult(res)) as MundaneEclipseDetail | null;
        if (!result || result.err || result.durationHours == null) throw new Error(BE_HINT);
        return result;
      });
    }
  }, [referenceLayout, setSelectedMoment, loadEventMoment, geo, type, eclipseDetail]);

  const runSeasonal = useCallback(() => {
    void seasonal.run(async () => {
      const seed = await fetchPreciseJieqiSeed({ year: yearNow, zone: geo.zone, jieqis: (INGRESSES as MundaneIngressItem[]).map(i => i.term) });
      if (!seed) throw new Error(BE_HINT);
      return seed as MundaneSeasonalSeed;
    });
  }, [seasonal, yearNow, geo.zone]);

  const runGreatConj = useCallback(() => {
    void greatConj.run(async () => {
      const res = await nativeRequest("/astroextra/greatconj", { body: JSON.stringify({ startYear: 1600, endYear: 2100 }) });
      const unwrapped = unwrapResult(res);
      const r = asRecord(unwrapped);
      const list = (Array.isArray(r?.conjunctions) ? r.conjunctions : (Array.isArray(unwrapped) ? unwrapped : [])) as MundaneGreatConjRow[];
      if (!list.length) throw new Error(BE_HINT);
      return list;
    });
  }, [greatConj]);

  const runBarbault = useCallback(() => {
    void barbault.run(async () => {
      const res = await nativeRequest("/astroextra/barbault", {
        body: JSON.stringify({ startYear: 1900, endYear: 2050, stepMonths: 3, planets: BARBAULT_SETS[0].planets }),
      });
      const r = asRecord(unwrapResult(res));
      if (!r || !Array.isArray(r.points) || !r.points.length) throw new Error(BE_HINT);
      return r as MundaneBarbaultResult;
    });
  }, [barbault]);

  const runIngressRoot = useCallback((eventKey: string, kind: "solunar" | "vedic") => {
    const token = referenceLayout ? ++eventSequence.current : 0;
    if (referenceLayout) { patternsChartRef.current = null; patterns.invalidate(); setEventBusy(true); setEventError(""); setIngressMoment(""); }
    void ingressRoot.run(async () => {
      try {
        if (needsGeo) throw new Error("暂无数据：入境排盘需要输入经纬度");
        const mod = await import("../../platform/mundane/index");
        const fields = { zone: geo.zone, lat: geo.lat, lon: geo.lon, gpsLat: geo.gpsLat, gpsLon: geo.gpsLon };
        const r = (kind === "solunar"
          ? await mod.solveSiderealIngress(solunarTypeKey, yearNow, fields)
          : await mod.solveVedicSolarIngress(eventKey || "ingress_0", yearNow, fields)) as { moment?: string } | null;
        if (!r || !r.moment) throw new Error(BE_HINT);
        if (referenceLayout && token === eventSequence.current) {
          const nextAyanamsa = kind === "solunar" ? "fagan_bradley" : "lahiri";
          const nextHouse = kind === "solunar" ? 10 : 0;
          const nextGeo = { ...geo, zodiacal: 1, siderealAyanamsa: nextAyanamsa, hsys: nextHouse, tradition: 0 } as ElectionGeo;
          if (!await loadEventMoment(r.moment, nextGeo, token, true)) {
            if (token === eventSequence.current) throw new Error("入境时刻起盘失败。");
            return { moment: r.moment };
          }
          if (zodiacal === 0) tropicalBackup.current = { hsys: houseSystem, ayanamsa, tradition };
          setZodiacal(1); setAyanamsa(nextAyanamsa); setHouseSystem(nextHouse); setTradition(0);
        }
        return { moment: r.moment };
      } finally {
        if (referenceLayout && token === eventSequence.current) setEventBusy(false);
      }
    });
  }, [ingressRoot, needsGeo, geo, solunarTypeKey, yearNow, referenceLayout, loadEventMoment, zodiacal, houseSystem, ayanamsa, tradition, patterns.invalidate, eventSequence, tropicalBackup, setEventBusy, setEventError, setIngressMoment, setZodiacal, setAyanamsa, setHouseSystem, setTradition]);

  const runNavanayaka = useCallback(() => {
    void navanayaka.run(async () => {
      if (needsGeo) throw new Error("暂无数据：推算年之九主需要输入经纬度");
      const nv = await computeNavanayaka(yearNow, {
        zone: geo.zone, lat: geo.lat, lon: geo.lon, gpsLat: geo.gpsLat, gpsLon: geo.gpsLon,
      }) as MundaneNavanayakaData | null;
      if (!nv) throw new Error(BE_HINT);
      return nv;
    });
  }, [navanayaka, needsGeo, geo, yearNow]);

  const runSolarReturn = useCallback((target: number) => {
    void solarReturn.run(async () => {
      if (!value) throw new Error("暂无数据：计算太阳返照需先完成起盘");
      const res = await nativeRequest("/astroextra/returns", {
        body: JSON.stringify({ ...(value.params || {}), startYear: target, count: 1 }),
      });
      const r = asRecord(unwrapResult(res));
      const rows = Array.isArray(r?.rows) ? r.rows : [];
      const row = asRecord(rows[0]) as MundaneSolarReturnRow | null;
      if (!row) throw new Error(BE_HINT);
      return row;
    });
  }, [solarReturn, value]);

  const runSecondary = useCallback((target: number) => {
    void secondary.run(async () => {
      if (!value) throw new Error("暂无数据：计算次限推运需先完成起盘");
      const res = await nativeRequest("/astroextra/progressions", {
        body: JSON.stringify({ ...(value.params || {}), targetDate: `${target}-01-01`, aspects: [0, 90, 180], orb: 1.5 }),
      });
      const r = asRecord(unwrapResult(res));
      const methods = Array.isArray(r?.methods) ? (r.methods as MundaneSecondaryResult[]) : [];
      const sec = methods.find(m => m.method === "secondary") || null;
      if (!sec) throw new Error(BE_HINT);
      return sec;
    });
  }, [secondary, value]);

  const runPatterns = () => {
    patternsChartRef.current = value;
    void patterns.run(async () => {
      if (!currentEventMatchesInput()) throw new Error("请先按当前时间和地点起盘。");
      const params = chartParamsForAnalysis(value, { zone: zoneUse, lat: geo.lat ?? undefined, lon: geo.lon ?? undefined });
      if (!params) throw new Error("本盘起盘参数不全。");
      const res = await nativeRequest(`${ServerRoot}/astroextra/analysis`, { body: JSON.stringify(params) });
      const result = asRecord(unwrapResult(res));
      if (!result || !Array.isArray(result.patterns)) throw new Error(BE_HINT);
      return result as MundanePatternsResult;
    });
  };

  const visiblePatterns = referenceLayout && (patternsChartRef.current !== value || eventBusy) ? null : patterns.data;

  const runRectification = () => {
    void rectification.run(async isCurrent => {
      if (!currentEventMatchesInput()) throw new Error("请先按当前时间和地点起盘，再检验事件年。");
      if (!rectYears.length) throw new Error("请选择 1–8 个事件年份。");
      const asc = Number(facts?.meta?.ascLon), mc = Number(facts?.meta?.mcLon);
      if (facts?.meta?.ascLon == null || facts?.meta?.mcLon == null || !Number.isFinite(asc) || !Number.isFinite(mc)) throw new Error("本盘四轴数据不全。");
      const params = chartParamsForAnalysis(value, { zone: zoneUse, lat: geo.lat ?? undefined, lon: geo.lon ?? undefined });
      if (!params) throw new Error("本盘起盘参数不全。");
      const axes = [{ cn: "上升", lon: asc }, { cn: "天顶", lon: mc }, { cn: "下降", lon: asc + 180 }, { cn: "天底", lon: mc + 180 }];
      const distance = (a: number, b: number) => { const d = ((a - b) % 360 + 360) % 360; return Math.min(d, 360 - d); };
      const rows: MundaneRectificationRow[] = [];
      for (const event of rectYears) {
        if (!isCurrent()) throw new Error("检验已取消。");
        const response = await nativeRequest("/astroextra/returns", { body: JSON.stringify({ ...params, startYear: event, count: 1 }) });
        if (!isCurrent()) throw new Error("检验已取消。");
        const result = asRecord(unwrapResult(response));
        const firstRow = Array.isArray(result?.rows) ? asRecord(result.rows[0]) : null;
        const solarAsc = asRecord(firstRow?.solarAsc);
        const returnAscLon = solarAsc?.lon;
        if (typeof returnAscLon !== "number" || !Number.isFinite(returnAscLon)) throw new Error(`${yearLabel(event)} 返照上升数据不全。`);
        rows.push({ year: event, asc: returnAscLon, hits: axes.filter(axis => distance(returnAscLon, axis.lon) <= 3).map(axis => axis.cn) });
      }
      return rows;
    });
  };

  const runRelocation = useCallback((city: MundaneCapital) => {
    setRelocCity(city.cn);
    void relocated.run(async () => {
      if (!currentEventMatchesInput()) throw new Error("请先按当前时间和地点起盘，再重定位。");
      const params = chartParamsForAnalysis(value, { zone: zoneUse, lat: geo.lat ?? undefined, lon: geo.lon ?? undefined });
      if (!params) throw new Error("本盘起盘参数不全。");
      const res = await nativeRequest("/astroextra/relocation", {
        body: JSON.stringify({ ...params, relocLat: city.lat, relocLon: city.lon }),
      });
      const r = asRecord(unwrapResult(res));
      const rc = r && r.chart ? r.chart : null;
      if (!rc) throw new Error(BE_HINT);
      const computed = mundaneFactsOf(rc) as MundaneFacts | null;
      if (computed?.meta?.ascLon == null || computed?.meta?.mcLon == null) throw new Error("重定位四轴数据不全。");
      return computed;
    });
  }, [relocated, value, zoneUse, geo.lat, geo.lon, setRelocCity, currentEventMatchesInput]);

  return {
    scan, seasonal, eclipseDetail, greatConj, barbault, ingressRoot, navanayaka,
    solarReturn, secondary, relocated, rectification, patterns, visiblePatterns,
    resetPatternsForChart, invalidateAllTasks,
    runScan, selectScanRow, runSeasonal, runGreatConj, runBarbault, runIngressRoot,
    runNavanayaka, runSolarReturn, runSecondary, runPatterns, runRectification, runRelocation,
  };
}
