import { useCallback, useEffect, useMemo, useState } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { buildJieqiBoardSnapshot } from "../../ai/original/misc/jieqiSnapshot";
import { saveJieqiSnapshot, saveJieqiYearSnapshot } from "../../ai/original/misc/save";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { JIEQI_TITLE_TO_SUBKEY } from "../../ai/original/misc/keys";
import { loadJieqiYear, SOLAR_TERMS_24 } from "../../platform/jieqiYear";
import type { SuZhanBirth, SuZhanChartOptions } from "../../platform/suzhan/fieldsAdapter";
import { validateSiderealAyanamsa } from "../astroSettings/astroCustomAyanamsa";
import type { FenZhiChartOptions, FenZhiPlace } from "./FenZhiSettings";
import type { SolarTermItem } from "./fenZhiEngine";
import {
  EMPTY_ROWS,
  OVERVIEW,
  createSeasonCache,
  createSeasonSpaceCache,
  errorText,
  requestKey,
  type FenZhiSeasonParams,
  type FenZhiSeasonalChart,
  type FenZhiView,
  type SourceParams,
} from "./fenzhiTypes";

export interface UseFenZhiDataArgs {
  ad: "AD" | "BC";
  year: number;
  signedYear: number;
  place: FenZhiPlace;
  view: FenZhiView;
  selectedTerm: string;
  chartOptions: FenZhiChartOptions;
  dayRules: { after23NewDay: boolean; lateZiHourUseNextDay: boolean };
  backendOverrides: Record<string, unknown>;
  sourceParams?: SourceParams;
}

export function useFenZhiData({
  ad,
  year,
  signedYear,
  place,
  view,
  selectedTerm,
  chartOptions,
  dayRules,
  backendOverrides,
  sourceParams,
}: UseFenZhiDataArgs) {
  const seasonKey = view === OVERVIEW ? null : selectedTerm;
  const activeTab = seasonKey ? `${seasonKey}${view}` : OVERVIEW;

  const [yearRetry, setYearRetry] = useState(0);
  const yearKey = requestKey([signedYear, place.latitude, place.longitude, place.zone, yearRetry]);
  const [terms, setTerms] = useState<{ key: string; rows?: SolarTermItem[]; error?: string }>();
  const termsList = terms?.key === yearKey ? terms.rows ?? EMPTY_ROWS : EMPTY_ROWS;
  const termNames = termsList.length ? termsList.map((term) => term.jieqi) : SOLAR_TERMS_24;
  const yearError = terms?.key === yearKey ? terms.error : undefined;
  const yearLoading = terms?.key !== yearKey;

  useEffect(() => {
    let active = true;
    void loadJieqiYear(signedYear, place)
      .then(({ result: rows }) => {
        if (active) setTerms({ key: yearKey, rows });
      })
      .catch((error) => {
        if (active) setTerms({ key: yearKey, error: errorText(error) });
      });
    return () => {
      active = false;
    };
  }, [yearKey]);

  const { hsys, zodiacal } = chartOptions;
  const sidereal = zodiacal === 1;
  const opts = sourceParams?.options ?? {};
  const [mansionOptions, setMansionOptions] = useState<Partial<SuZhanChartOptions>>({});
  const doubingSu28 = mansionOptions.doubingSu28 ?? Number(sourceParams?.doubingSu28 ?? opts.doubingSu28 ?? 0);

  let ayanError = "";
  let customAyan: Record<string, unknown> | null = null;
  try {
    customAyan = validateSiderealAyanamsa(zodiacal, chartOptions.siderealAyanamsa, chartOptions.userAyanT0, chartOptions.userAyanDeg);
  } catch (error) {
    ayanError = errorText(error);
  }

  const seasonParams = seasonKey && !ayanError
    ? {
        ...backendOverrides,
        ...dayRules,
        term: seasonKey,
        year: signedYear,
        latitude: place.latitude,
        longitude: place.longitude,
        zone: place.zone,
        hsys,
        zodiacal,
        ...(sidereal ? { siderealAyanamsa: chartOptions.siderealAyanamsa, ...customAyan } : {}),
        orbs: sourceParams?.orbs ?? opts.orbs,
        orbScale: sourceParams?.orbScale ?? opts.orbScale,
        doubingSu28,
        include3d: false,
      }
    : null;
  const seasonRequestKey = seasonParams ? requestKey(seasonParams) : "";
  const [seasonRetry, setSeasonRetry] = useState(0);
  const [seasonCharts] = useState(createSeasonCache);
  const seasonKeyWithRetry = requestKey([seasonRequestKey, seasonRetry]);
  const [season, setSeason] = useState<{ key: string; chart?: FenZhiSeasonalChart; error?: string }>();
  const seasonalChart =
    (season?.key === seasonKeyWithRetry ? season.chart : undefined) ??
    (seasonParams ? seasonCharts.get(seasonParams)?.result : undefined);
  const seasonError = ayanError || (season?.key === seasonKeyWithRetry ? season.error : undefined);
  const seasonLoading = Boolean(seasonParams && !seasonalChart && !seasonError);

  useEffect(() => {
    if (!seasonParams) return;
    let active = true;
    void seasonCharts
      .load(seasonParams)
      .then(({ result: chart }) => {
        if (active) setSeason({ key: seasonKeyWithRetry, chart });
      })
      .catch((error) => {
        if (active) setSeason({ key: seasonKeyWithRetry, error: errorText(error) });
      });
    return () => {
      active = false;
    };
  }, [seasonKeyWithRetry]);

  const [mansionSnapshot, setMansionSnapshot] = useState<{ key: string; text: string | null }>();
  const readMansionSnapshot = useCallback(
    (text: string | null) => {
      setMansionSnapshot((previous) =>
        previous?.key === seasonRequestKey && previous.text === text ? previous : { key: seasonRequestKey, text },
      );
    },
    [seasonRequestKey],
  );
  const changeMansionOptions = useCallback((next: Record<string, unknown>) => {
    setMansionOptions({
      szchart: Number(next.szchart),
      szshape: Number(next.szshape),
      doubingSu28: Number(next.doubingSu28),
      houseStartMode: Number(next.houseStartMode),
      ascRaMode: next.ascRaMode === "classic" ? "classic" : "improved",
    });
  }, []);

  const suzhanBirth = useMemo<SuZhanBirth | null>(() => {
    const p = seasonalChart?.params;
    if (!p?.date || !p?.time || p.longitude === undefined || p.latitude === undefined) return null;
    return { date: p.date, time: p.time, zone: p.zone ?? "+08:00", lon: Number(p.longitude), lat: Number(p.latitude) };
  }, [seasonalChart]);

  // Older local services can bundle bodies without observer geometry. Reuse
  // the bundled scene while requesting any missing metadata for its moment.
  const seasonResult = seasonalChart?.result;
  const seasonTime = seasonalChart?.params;
  const legacyScene = Array.isArray(seasonResult?.bodies) && seasonResult.bodies.length > 0;
  const needsScene = !legacyScene || !Number.isFinite(seasonResult?.eps);
  const sceneParams =
    view === "3D盘" && needsScene && seasonTime?.date && seasonTime?.time && seasonTime?.zone
      ? { date: seasonTime.date, time: seasonTime.time, zone: seasonTime.zone, ad: seasonTime.ad, options: { center: "geo", orbitSamples: 74 } }
      : null;
  const [sceneCache] = useState(createSeasonSpaceCache);
  const [sceneRetry, setSceneRetry] = useState(0);
  const sceneKey = sceneParams ? requestKey([sceneParams, sceneRetry]) : "";
  const [sceneReply, setSceneReply] = useState<{ key: string; error?: string }>();
  const fetchedScene = sceneParams ? sceneCache.get(sceneParams)?.result : undefined;

  useEffect(() => {
    if (!sceneParams || fetchedScene) return;
    let active = true;
    void sceneCache
      .load(sceneParams)
      .then(() => {
        if (active) setSceneReply({ key: sceneKey });
      })
      .catch((error) => {
        if (active) setSceneReply({ key: sceneKey, error: errorText(error) });
      });
    return () => {
      active = false;
    };
  }, [sceneKey]);

  const chartJD = seasonResult?.chart?.date?.jd;
  const mismatchedScene = Boolean(
    fetchedScene && typeof chartJD === "number" && Number.isFinite(chartJD) && Math.abs(Number(fetchedScene.jd) - chartJD) > 1e-6,
  );
  const spaceChart3D = useMemo<Record<string, unknown> | null>(() => {
    if (fetchedScene && !mismatchedScene) return fetchedScene;
    if (!legacyScene || !seasonResult) return null;
    return {
      center: "geo",
      bodies: seasonResult.bodies,
      orbits: seasonResult.orbits,
      jd: seasonResult.chart?.date?.jd ?? seasonalChart?.sourceJD,
      eps: seasonResult.eps,
      nodes: seasonResult.nodes,
      source: "native-swiss-ephemeris",
    };
  }, [legacyScene, fetchedScene, mismatchedScene, seasonResult, seasonalChart?.sourceJD]);
  const sceneError = sceneReply?.key === sceneKey ? sceneReply.error : undefined;

  // Only results for the current request participate in exports while a new calculation is pending.
  useEffect(() => {
    invalidateTechniqueSnapshot("jieqi");
    invalidateTechniqueSnapshot("jieqi_current");
    Object.values(JIEQI_TITLE_TO_SUBKEY).forEach((key) => invalidateTechniqueSnapshot(key));
  }, [yearKey, seasonRequestKey]);
  useEffect(() => {
    invalidateTechniqueSnapshot("jieqi_current");
  }, [seasonRequestKey, activeTab]);

  const spaceReady = view === "3D盘" && Boolean(spaceChart3D);
  const mansionText = view === "宿盘" && mansionSnapshot?.key === seasonRequestKey ? mansionSnapshot?.text : null;
  useEffect(() => {
    if (view === "宿盘" && !mansionText) invalidateTechniqueSnapshot("jieqi_current");
  }, [view, mansionText]);

  // Export only the result that belongs to the active chart presentation.
  useEffect(() => {
    try {
      const title = seasonKey;
      const p: FenZhiSeasonParams = seasonalChart?.params ?? {};
      const chartBody = seasonalChart?.result?.chart || seasonalChart?.chart || null;
      const charts: Record<string, Record<string, unknown>> = {};
      if (title && chartBody) {
        charts[title] = {
          ...(seasonalChart?.result ?? {}),
          chart: chartBody,
          params: {
            birth: p.date && p.time ? `${p.date} ${p.time}` : "",
            zone: p.zone || "+08:00",
            lon: p.longitude !== undefined ? String(p.longitude) : "",
            lat: p.latitude !== undefined ? String(p.latitude) : "",
          },
        };
      }
      const { yearText, currentText } = buildJieqiBoardSnapshot({
        year: signedYear,
        zone: place.zone,
        lon: String(place.longitude),
        lat: String(place.latitude),
        rows24: termsList,
        charts,
        jieqis: title ? [title] : ["春分", "夏至", "秋分", "冬至"],
        currentTab:
          title && (view === "星盘" || spaceReady)
            ? view === "星盘"
              ? title
              : `3D盘${title}`
            : title && mansionText
              ? `宿盘${title}`
              : undefined,
        deps: {
          fourColumnsOf: (t: SolarTermItem) => ({
            year: { ganzi: t.yearGanZhi },
            month: { ganzi: t.monthGanZhi },
            day: { ganzi: t.dayGanZhi },
            time: { ganzi: t.hourGanZhi },
          }),
          ...(mansionText ? { suSection: () => mansionText } : {}),
        },
      });
      if (yearText && termsList.length === 24) {
        saveJieqiYearSnapshot(yearText, { tab: activeTab, year, builder: "buildJieQiSnapshotText" });
      }
      if (currentText && title && chartBody) {
        saveJieqiSnapshot(title, currentText, { tab: activeTab, year, builder: "buildJieQiCurrentSnapshotText" });
      }
    } catch {
      /* 快照失败不阻断盘面 */
    }
  }, [activeTab, seasonalChart, termsList, year, signedYear, seasonKey, place.zone, place.longitude, place.latitude, view, mansionText, spaceReady]);

  // AI 快照：仅在原生 Swiss 真实返回 24 节气后才注册；四季盘未算成写「暂无数据」。
  useEffect(() => {
    if (!Array.isArray(termsList) || termsList.length !== 24) return;
    const txt = (v: unknown): string => (v === null || v === undefined || v === "" ? "暂无数据" : `${v}`);
    const seasonObjects = seasonalChart?.result?.chart?.objects;
    const seasonHouses = seasonalChart?.result?.chart?.houses;
    const lines = [
      `分至年：${year}；纪元：${ad}；时刻制：UTC${place.zone}`,
      "二十四节气（交节时刻、太阳黄经、四柱和纳音）：",
      ...termsList.map((t) => {
        const lonText = Number.isFinite(Number(t.solarLongitude)) ? `${Number(t.solarLongitude)}°` : "暂无数据";
        return `· ${t.jieqi}：${txt(t.time)}（太阳黄经 ${lonText}）；四柱 ${t.yearGanZhi} ${t.monthGanZhi} ${t.dayGanZhi} ${t.hourGanZhi}；纳音 ${t.yearNaYin} ${t.monthNaYin} ${t.dayNaYin} ${t.hourNaYin}`;
      }),
      seasonalChart
        ? `四季盘：${seasonKey || "暂无数据"}盘；黄道 ${txt(seasonalChart?.params?.zodiacal)}；分宫 ${txt(seasonalChart?.params?.hsys)}`
        : seasonKey
          ? "四季盘：暂无数据（当前节气盘尚未排定）"
          : "四季盘：暂无数据（未选择分至页签）",
      ...(Array.isArray(seasonObjects)
        ? seasonObjects.map((o) => {
            const lon = Number(o?.lon ?? o?.longitude);
            return `· 星曜 ${txt(o?.name || o?.id)}：黄经 ${Number.isFinite(lon) ? `${lon.toFixed(2)}°` : "暂无数据"}`;
          })
        : []),
      ...(Array.isArray(seasonHouses)
        ? seasonHouses.map((h) => {
            const lon = Number(h?.lon ?? h?.longitude);
            return `· 宫位 ${txt(h?.id || h?.name)}：起始黄经 ${Number.isFinite(lon) ? `${lon.toFixed(2)}°` : "暂无数据"}`;
          })
        : []),
    ];
    return registerAiSnapshot("fenzhi.jieqi", () => ({
      id: "fenzhi.jieqi",
      title: "分至与二十四节气",
      text: lines.join(String.fromCharCode(10)),
    }));
  }, [termsList, seasonalChart, seasonKey, year, ad, place.zone]);

  const retryYear = useCallback(() => setYearRetry((value) => value + 1), []);
  const retrySeason = useCallback(() => setSeasonRetry((value) => value + 1), []);
  const retryScene = useCallback(() => {
    if (mismatchedScene) sceneCache.clear();
    setSceneRetry((value) => value + 1);
  }, [mismatchedScene, sceneCache]);

  return {
    activeTab,
    termsList,
    termNames,
    yearError,
    yearLoading,
    retryYear,
    ayanError,
    customAyan,
    mansionOptions,
    doubingSu28,
    changeMansionOptions,
    readMansionSnapshot,
    seasonalChart,
    seasonResult,
    seasonError,
    seasonLoading,
    retrySeason,
    suzhanBirth,
    sceneParams,
    sceneError,
    mismatchedScene,
    spaceChart3D,
    spaceReady,
    retryScene,
  };
}
