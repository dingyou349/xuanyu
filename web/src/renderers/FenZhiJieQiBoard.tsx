import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { TechniqueQuickFunctions } from "@/components/result/TechniqueQuickFunctions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { InspectorTabStrip } from "@/components/workbench/InspectorTabStrip";
import { ResponsiveWorkbench } from "@/components/workbench/ResponsiveWorkbench";
import { XQSelect } from "@/components/xq-ui";
import { useCompactViewport } from "../pages/home/useCompactViewport";
import { RESPONSIVE_QUERIES } from "../design/breakpoints";
import type { Chart } from "../types";
import { registerAiSnapshot } from "../ai/snapshotRegistry";
import { buildJieqiBoardSnapshot } from "../ai/original/misc/jieqiSnapshot";
import { saveJieqiSnapshot, saveJieqiYearSnapshot } from "../ai/original/misc/save";
import { invalidateTechniqueSnapshot } from "../ai/techniqueSnapshots";
import { JIEQI_TITLE_TO_SUBKEY } from "../ai/original/misc/keys";
import { loadJieqiYear, SOLAR_TERMS_24 } from "../platform/jieqiYear";
import { createNativeTableCache } from "../platform/nativeTableCache";
import { liuyaoCoordinate } from "../platform/coordinateDegrees";
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from "../platform/yizhangjing/dayBoundary.js";
import { GLOBAL_SETTINGS_EVENT } from "../shell/globalSettings";
import { AstroInfoDeck } from "./AstroInfoDeck";
import { SpaceChart, type SpaceWorkbenchSlots } from "../SpaceChart";
import { SuZhanPanel } from "./SuZhanPanel";
import type { SuZhanBirth, SuZhanChartOptions } from "../platform/suzhan/fieldsAdapter";
import { JieQiOriginalFourColumnsPanel } from "./JieQiOriginalFourColumnsPanel";
import { useRelativeWheelSettings } from "./relative/useRelativeWheelSettings";
import { ReferenceSingleWheel } from "./relative/ReferenceSingleWheel";
import { useDivinationClassical } from "./horary/useDivinationClassical";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "./astroSettings/astroOriginalSettingsOptions";
import { ayanamsaParamOf, canonicalAyanamsa, isSiderealZodiacal, userAyanParamsFrom, validateSiderealAyanamsa } from "./astroSettings/astroCustomAyanamsa";
import { FENZHI_YEAR_LIMIT, FenZhiSettings, type FenZhiPlace, type FenZhiChartOptions } from "./fenzhi/FenZhiSettings";
import { EQUINOX_SOLSTICE_TERMS, FenZhiTermCards } from "./fenzhi/FenZhiTermCards";
import type { SolarTermItem } from "./fenZhiEngine";
import "./fenzhi/fenzhi-workbench.css";

const OVERVIEW = "二十四节气";
const CHART_VIEWS = ["星盘", "宿盘", "3D盘"] as const;
const VIEWS = [OVERVIEW, ...CHART_VIEWS] as const;
type View = typeof VIEWS[number];
type SourceParams = Chart["params"] & Record<string, unknown>;
const EMPTY_ROWS: SolarTermItem[] = [];
const DEFAULT_PLACE = { latitude: 26 + 4 / 60, longitude: 119 + 19 / 60, zone: "+08:00", name: "福州" };
const requestKey = (input: unknown) => JSON.stringify(input);
const createSeasonCache = () => createNativeTableCache<Record<string, unknown>, any>("jieqi/season-real-swiss", requestKey, value => {
  const result = value as { nativeSwiss?: boolean; result?: { chart?: unknown }; completeOriginalJieqiAvailable?: boolean } | null;
  if (!result?.nativeSwiss || !result.result?.chart || result.completeOriginalJieqiAvailable === true) throw Error("分至星盘回包不完整");
  return result;
});
const createSeasonSpaceCache = () => createNativeTableCache<Record<string, unknown>, Record<string, unknown>>("chart3d", requestKey, value => {
  const scene = value as Record<string, unknown> | null;
  if (scene?.center !== "geo" || !Array.isArray(scene.bodies) || !scene.bodies.length || !Number.isFinite(scene.jd)) {
    throw Error("原生 chart3d 未返回真实地心天体坐标");
  }
  return scene;
});
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error);
const readDayRules = () => ({ after23NewDay: defaultAfter23NewDay(), lateZiHourUseNextDay: defaultLateZiHourUseNextDay() });

function sourcePlace(params?: Chart["params"]): FenZhiPlace {
  const latitude = liuyaoCoordinate(params?.latitude ?? params?.lat, "latitude");
  const longitude = liuyaoCoordinate(params?.longitude ?? params?.lon, "longitude");
  if (latitude === undefined || longitude === undefined || !params?.zone) return DEFAULT_PLACE;
  return { latitude, longitude, zone: String(params.zone), name: String(params.cityName ?? params.place ?? "") };
}

function sourceChartOptions(params?: SourceParams): FenZhiChartOptions {
  const hsys = String(params?.hsys ?? "");
  const house = ASTRO_FULL_HOUSE_SYSTEMS.find(option => String(option.value) === hsys || option.label.startsWith(`${hsys} (`) || option.label === hsys);
  const ayanamsa = canonicalAyanamsa(ayanamsaParamOf(params));
  const custom = userAyanParamsFrom(key => params?.[key] ?? params?.options?.[key]);
  return { hsys: house?.value ?? 1, zodiacal: isSiderealZodiacal(params?.zodiacal) ? 1 : 0,
    siderealAyanamsa: ASTRO_SIDEREAL_AYANAMSA_OPTIONS.some(option => option.value === ayanamsa) ? ayanamsa : "lahiri",
    userAyanT0: String(custom.userAyanT0 ?? ""), userAyanDeg: String(custom.userAyanDeg ?? "") };
}

export function FenZhiJieQiBoard({ result, source }: { result?: unknown; source?: Chart["params"] }) {
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const tabsId = useId();
  const currentYear = new Date().getFullYear();
  const sourceYear = Number(String(source?.date ?? "").match(/^-?\d+(?=[/-])/u)?.[0]) || currentYear;
  const seed = useMemo(() => ({ year: sourceYear, place: sourcePlace(source) }), [sourceYear, source?.date, source?.time, source?.latitude, source?.lat,
    source?.longitude, source?.lon, source?.zone, source?.cityName, source?.place]);
  const sourceParams = source as SourceParams | undefined;
  const incomingOptions = useMemo(() => sourceChartOptions(sourceParams), [sourceParams]);
  const [appliedSource, setAppliedSource] = useState(seed);
  const [appliedOptions, setAppliedOptions] = useState(incomingOptions);
  const [ad, setAd] = useState<"AD" | "BC">(seed.year < 0 ? "BC" : "AD");
  const [year, setYear] = useState(Math.abs(seed.year));
  const [yearDraft, setYearDraft] = useState(String(year));
  const [place, setPlace] = useState(seed.place);
  const [chartOptions, setChartOptions] = useState(incomingOptions);
  const [dayRules, setDayRules] = useState(readDayRules);
  useEffect(() => {
    const update = () => setDayRules(readDayRules());
    window.addEventListener(GLOBAL_SETTINGS_EVENT, update);
    window.addEventListener("storage", update);
    return () => { window.removeEventListener(GLOBAL_SETTINGS_EVENT, update); window.removeEventListener("storage", update); };
  }, []);
  // A different source moment or place reseeds the workspace; display-only changes keep the selected year and location.
  if (appliedSource !== seed) {
    setAppliedSource(seed);
    setAd(seed.year < 0 ? "BC" : "AD");
    setYear(Math.abs(seed.year));
    setYearDraft(String(Math.abs(seed.year)));
    setPlace(seed.place);
  }
  if (requestKey(appliedOptions) !== requestKey(incomingOptions)) {
    setAppliedOptions(incomingOptions);
    setChartOptions(incomingOptions);
  }
  const yearValue = (era: "AD" | "BC" = ad) => {
    const value = Number(yearDraft);
    return /^\d+$/.test(yearDraft) && Number.isInteger(value) && value >= 1 && value <= FENZHI_YEAR_LIMIT[era]
      ? value : Math.min(year, FENZHI_YEAR_LIMIT[era]);
  };
  const applyYear = (value: number) => {
    setAd(value < 0 ? "BC" : "AD"); setYear(Math.abs(value)); setYearDraft(String(Math.abs(value)));
  };
  const commitYear = (era: "AD" | "BC" = ad) => applyYear((era === "BC" ? -1 : 1) * yearValue(era));
  const signedYear = (ad === "BC" ? -1 : 1) * year;
  const shiftYear = (direction: -1 | 1) => {
    const next = (ad === "BC" ? -1 : 1) * yearValue() + direction || direction;
    if (next >= -FENZHI_YEAR_LIMIT.BC && next <= FENZHI_YEAR_LIMIT.AD) applyYear(next);
  };
  const returnToCurrentYear = () => applyYear(currentYear);
  const [view, setView] = useState<View>(OVERVIEW);
  const [selectedTerm, setSelectedTerm] = useState("春分");
  const [viewOpen, setViewOpen] = useState(false);
  const seasonKey = view === OVERVIEW ? null : selectedTerm;
  const activeTab = seasonKey ? `${seasonKey}${view}` : OVERVIEW;
  const selectTerm = (term: string) => { setSelectedTerm(term); if (view === OVERVIEW) setView("星盘"); };
  const [yearRetry, setYearRetry] = useState(0);
  const yearKey = requestKey([signedYear, place.latitude, place.longitude, place.zone, yearRetry]);
  const [terms, setTerms] = useState<{ key: string; rows?: SolarTermItem[]; error?: string }>();
  const termsList = terms?.key === yearKey ? terms.rows ?? EMPTY_ROWS : EMPTY_ROWS;
  const termNames = termsList.length ? termsList.map(term => term.jieqi) : SOLAR_TERMS_24;
  const yearError = terms?.key === yearKey ? terms.error : undefined;
  const yearLoading = terms?.key !== yearKey;
  useEffect(() => {
    let active = true;
    void loadJieqiYear(signedYear, place).then(({ result: rows }) => {
      if (active) setTerms({ key: yearKey, rows });
    }).catch(error => { if (active) setTerms({ key: yearKey, error: errorText(error) }); });
    return () => { active = false; };
  }, [yearKey]);

  const wheelSettings = useRelativeWheelSettings();
  const { values: classical, backendOverrides } = useDivinationClassical(source);
  const { hsys, zodiacal } = chartOptions;
  const sidereal = zodiacal === 1;
  const opts = source?.options ?? {};
  const [mansionOptions, setMansionOptions] = useState<Partial<SuZhanChartOptions>>({});
  const doubingSu28 = mansionOptions.doubingSu28 ?? Number(sourceParams?.doubingSu28 ?? opts.doubingSu28 ?? 0);
  let ayanError = "";
  let custom = null;
  try { custom = validateSiderealAyanamsa(zodiacal, chartOptions.siderealAyanamsa, chartOptions.userAyanT0, chartOptions.userAyanDeg); }
  catch (error) { ayanError = errorText(error); }
  const seasonParams = seasonKey && !ayanError ? { ...backendOverrides, ...dayRules,
    term: seasonKey, year: signedYear, latitude: place.latitude, longitude: place.longitude, zone: place.zone,
    hsys, zodiacal, ...(sidereal ? { siderealAyanamsa: chartOptions.siderealAyanamsa, ...custom } : {}),
    orbs: sourceParams?.orbs ?? opts.orbs, orbScale: sourceParams?.orbScale ?? opts.orbScale,
    doubingSu28,
    include3d: false,
  } : null;
  const seasonRequestKey = seasonParams ? requestKey(seasonParams) : "";
  const [seasonRetry, setSeasonRetry] = useState(0);
  const [seasonCharts] = useState(createSeasonCache);
  const seasonKeyWithRetry = requestKey([seasonRequestKey, seasonRetry]);
  const [season, setSeason] = useState<{ key: string; chart?: any; error?: string }>();
  const seasonalChart = (season?.key === seasonKeyWithRetry ? season.chart : undefined)
    ?? (seasonParams ? seasonCharts.get(seasonParams)?.result : undefined);
  const seasonError = ayanError || (season?.key === seasonKeyWithRetry ? season.error : undefined);
  const seasonLoading = Boolean(seasonParams && !seasonalChart && !seasonError);
  useEffect(() => {
    if (!seasonParams) return;
    let active = true;
    void seasonCharts.load(seasonParams).then(({ result: chart }) => {
      if (active) setSeason({ key: seasonKeyWithRetry, chart });
    }).catch(error => { if (active) setSeason({ key: seasonKeyWithRetry, error: errorText(error) }); });
    return () => { active = false; };
  }, [seasonKeyWithRetry]);

  const [mansionSnapshot, setMansionSnapshot] = useState<{ key: string; text: string | null }>();
  const readMansionSnapshot = useCallback((text: string | null) => {
    setMansionSnapshot(previous => previous?.key === seasonRequestKey && previous.text === text ? previous : { key: seasonRequestKey, text });
  }, [seasonRequestKey]);
  const changeMansionOptions = (next: Record<string, unknown>) => setMansionOptions({
    szchart: Number(next.szchart), szshape: Number(next.szshape), doubingSu28: Number(next.doubingSu28),
    houseStartMode: Number(next.houseStartMode), ascRaMode: next.ascRaMode === "classic" ? "classic" : "improved",
  });

  const suzhanBirth = useMemo<SuZhanBirth | null>(() => {
    const p = seasonalChart?.params;
    if (!p?.date || !p?.time || p.longitude === undefined || p.latitude === undefined) return null;
    return { date: p.date, time: p.time, zone: p.zone, lon: Number(p.longitude), lat: Number(p.latitude) };
  }, [seasonalChart]);

  // Older local services can bundle bodies without observer geometry. Reuse
  // the bundled scene while requesting any missing metadata for its moment.
  const seasonResult = seasonalChart?.result;
  const seasonTime = seasonalChart?.params;
  const legacyScene = Array.isArray(seasonResult?.bodies) && seasonResult.bodies.length > 0;
  const needsScene = !legacyScene || !Number.isFinite(seasonResult.eps);
  const sceneParams = view === "3D盘" && needsScene && seasonTime?.date && seasonTime?.time && seasonTime?.zone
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
    void sceneCache.load(sceneParams).then(() => {
      if (active) setSceneReply({ key: sceneKey });
    }).catch(error => {
      if (active) setSceneReply({ key: sceneKey, error: errorText(error) });
    });
    return () => { active = false; };
  }, [sceneKey]);

  const chartJD = seasonResult?.chart?.date?.jd;
  const mismatchedScene = Boolean(fetchedScene && Number.isFinite(chartJD) && Math.abs(Number(fetchedScene.jd) - chartJD) > 1e-6);
  const spaceChart3D = useMemo(() => {
    if (fetchedScene && !mismatchedScene) return fetchedScene;
    if (!legacyScene) return null;
    return { center: "geo", bodies: seasonResult.bodies, orbits: seasonResult.orbits,
      jd: seasonResult.chart?.date?.jd ?? seasonalChart.sourceJD, eps: seasonResult.eps, nodes: seasonResult.nodes,
      source: "native-swiss-ephemeris" };
  }, [legacyScene, fetchedScene, mismatchedScene, seasonResult, seasonalChart?.sourceJD]);
  const sceneError = sceneReply?.key === sceneKey ? sceneReply.error : undefined;


  // Only results for the current request participate in exports while a new calculation is pending.
  useEffect(() => {
    invalidateTechniqueSnapshot("jieqi");
    invalidateTechniqueSnapshot("jieqi_current");
    Object.values(JIEQI_TITLE_TO_SUBKEY).forEach(key => invalidateTechniqueSnapshot(key));
  }, [yearKey, seasonRequestKey]);
  useEffect(() => { invalidateTechniqueSnapshot("jieqi_current"); }, [seasonRequestKey, activeTab]);

  const spaceReady = view === "3D盘" && Boolean(spaceChart3D);
  const mansionText = view === "宿盘" && mansionSnapshot?.key === seasonRequestKey ? mansionSnapshot?.text : null;
  useEffect(() => {
    if (view === "宿盘" && !mansionText) invalidateTechniqueSnapshot("jieqi_current");
  }, [view, mansionText]);

  // Export only the result that belongs to the active chart presentation.
  useEffect(() => {
    try {
      const title = seasonKey;
      const p: any = seasonalChart?.params || {};
      const chartBody = seasonalChart?.result?.chart || seasonalChart?.chart || null;
      const charts: Record<string, any> = {};
      if (title && chartBody) {
        charts[title] = {
          ...seasonalChart.result, chart: chartBody,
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
        currentTab: title && (view === "星盘" || spaceReady) ? (view === "星盘" ? title : `3D盘${title}`)
          : title && mansionText ? `宿盘${title}` : undefined,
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
      if (yearText && (termsList || []).length === 24) {
        saveJieqiYearSnapshot(yearText, { tab: activeTab, year, builder: "buildJieQiSnapshotText" });
      }
      if (currentText && title && chartBody) {
        saveJieqiSnapshot(title, currentText, { tab: activeTab, year, builder: "buildJieQiCurrentSnapshotText" });
      }
    } catch {
      /* 快照失败不阻断盘面 */
    }
  }, [activeTab, seasonalChart, termsList, year, signedYear, seasonKey, place.zone, place.longitude, place.latitude, view, mansionText, spaceReady]);

  // AI 快照：仅在原生 Swiss 真实返回 24 节气后才注册；四季盘未算成写「未取数」。
  useEffect(() => {
    if (!Array.isArray(termsList) || termsList.length !== 24) return;
    const txt = (v: any): string => (v === null || v === undefined || v === "" ? "未取数" : `${v}`);
    const seasonObjects = seasonalChart?.result?.chart?.objects;
    const seasonHouses = seasonalChart?.result?.chart?.houses;
    const lines = [
      `分至年：${year}；纪元：${ad}；时刻制：UTC${place.zone}（原生星历历表实算）`,
      "二十四节气（交节时刻、太阳黄经、四柱和纳音）：",
      ...termsList.map((t) => {
        const lonText = Number.isFinite(Number(t.solarLongitude)) ? `${Number(t.solarLongitude)}°` : "未取数";
        return `· ${t.jieqi}：${txt(t.time)}（太阳黄经 ${lonText}）；四柱 ${t.yearGanZhi} ${t.monthGanZhi} ${t.dayGanZhi} ${t.hourGanZhi}；纳音 ${t.yearNaYin} ${t.monthNaYin} ${t.dayNaYin} ${t.hourNaYin}`;
      }),
      seasonalChart
        ? `四季盘：${seasonKey || "未取数"}盘；黄道 ${txt(seasonalChart?.params?.zodiacal)}；分宫 ${txt(seasonalChart?.params?.hsys)}`
        : seasonKey ? "四季盘：未取数（当前节气盘尚未算成）" : "四季盘：未取数（未选择分至页签）",
      ...(Array.isArray(seasonObjects)
        ? seasonObjects.map((o: any) => {
            const lon = Number(o?.lon ?? o?.longitude);
            return `· 星曜 ${txt(o?.name || o?.id)}：黄经 ${Number.isFinite(lon) ? `${lon.toFixed(2)}°` : "未取数"}`;
          })
        : []),
      ...(Array.isArray(seasonHouses)
        ? seasonHouses.map((h: any) => {
            const lon = Number(h?.lon ?? h?.longitude);
            return `· 宫位 ${txt(h?.id || h?.name)}：起始黄经 ${Number.isFinite(lon) ? `${lon.toFixed(2)}°` : "未取数"}`;
          })
        : []),
    ];
    return registerAiSnapshot("fenzhi.jieqi", () => ({
      id: "fenzhi.jieqi",
      title: "分至与二十四节气（原生真实星历实算）",
      text: lines.join(String.fromCharCode(10)),
    }));
  }, [termsList, seasonalChart, seasonKey, year, ad, place.zone]);

  const settings = <FenZhiSettings era={ad} draft={yearDraft} currentYear={currentYear} place={place} options={chartOptions}
    onEraChange={commitYear} onDraftChange={setYearDraft} onCommitYear={() => commitYear()} onThisYear={returnToCurrentYear}
    onPlaceChange={setPlace} onOptionsChange={patch => setChartOptions(previous => ({ ...previous, ...patch }))} />;
  const navigation = <InspectorSection title="节气与盘面" className="fenzhi-tabs-sidebar">
    <div className="grid grid-cols-4 gap-1" aria-label="二分二至" role="group">
      {EQUINOX_SOLSTICE_TERMS.map(term => <Button key={term} type="button" size="field" variant="outline"
        aria-pressed={seasonKey === term} onClick={() => selectTerm(term)}>{term}</Button>)}
    </div>
    <XQSelect label="选择节气" value={selectedTerm} onChange={selectTerm}
      options={termNames.map(term => ({ value: term, label: term }))} />
    <InspectorTabStrip value={view} onValueChange={setView} aria-label="分至与天象盘导航"
      items={VIEWS.map((value, index) => ({ value, label: value === OVERVIEW ? "总览" : value,
        id: `${tabsId}-${index}`, controlsId: phone ? undefined : `${tabsId}-panel` }))} />
    {phone && <Button type="button" size="sm" onClick={() => setViewOpen(false)}>查看盘面</Button>}
  </InspectorSection>;
  const inspector = (space?: SpaceWorkbenchSlots) => <aside className="fenzhi-inspector grid min-w-0 content-start gap-2" aria-label="分至视图与资料" hidden={space?.immersive}>
    {navigation}
    {view === "星盘" && seasonalChart && <AstroInfoDeck chartData={seasonalChart} settings={wheelSettings}
      persistNatalSnapshot={false} referenceTabsOnly hideEgyptTab />}
    {space?.inspector}
  </aside>;
  const content = view === OVERVIEW ? <>
    <ResultFeedback loading={yearLoading} loadingText="正在计算二十四节气、四柱及纳音…" error={yearError}
      action={yearError && <Button type="button" size="sm" variant="outline" onClick={() => setYearRetry(value => value + 1)}>重试年表</Button>} />
    <FenZhiTermCards rows={termsList} onOpen={selectTerm} />
    <JieQiOriginalFourColumnsPanel sourceItem={result} />
  </> : <>
    <ResultFeedback loading={seasonLoading} loadingText="正在计算交节星盘…" error={seasonError}
      action={seasonError && !ayanError && <Button type="button" size="sm" variant="outline" onClick={() => setSeasonRetry(value => value + 1)}>重试排盘</Button>} />
    {view === "星盘" && seasonalChart && <Card variant="default" className="p-0">
      <ReferenceSingleWheel chartData={seasonalChart} settings={wheelSettings} interactive wheelSettings={{ values: classical }} />
    </Card>}
    {view === "宿盘" && !seasonLoading && !seasonError && <SuZhanPanel birth={suzhanBirth}
      initialOptions={{ ...mansionOptions, doubingSu28, hsys, zodiacal, siderealAyanamsa: chartOptions.siderealAyanamsa, ...custom,
        after23NewDay: dayRules.after23NewDay, lateZiHourUseNextDay: dayRules.lateZiHourUseNextDay }}
      onWorkspaceOptionsChange={changeMansionOptions} onEmbeddedSnapshotChange={readMansionSnapshot} />}
    {view === "3D盘" && seasonalChart && <ResultFeedback
      loading={Boolean(sceneParams && !sceneError && !mismatchedScene)} loadingText="正在计算三维天体和轨道…"
      error={sceneError ? `原生 chart3d 失败（${sceneError}）` : mismatchedScene ? "三维天球与交节命盘的计算时刻不一致。" : !sceneParams ? "交节命盘缺少三维计算所需的时间或时区。" : undefined}
      action={sceneParams && <Button type="button" size="sm" variant="outline" onClick={() => {
        if (mismatchedScene) sceneCache.clear();
        setSceneRetry(value => value + 1);
      }}>重试三维盘</Button>} />}
  </>;
  const selectedRow = termsList.find(term => term.jieqi === seasonKey);
  const stamp = seasonalChart?.params?.date && seasonalChart?.params?.time
    ? `${seasonalChart.params.date} ${seasonalChart.params.time}` : selectedRow?.time;
  const yearTable = <Button type="button" size="sm" variant="outline" onClick={() => setView(OVERVIEW)}><ArrowLeft aria-hidden="true" />年表</Button>;
  const stage = (space?: SpaceWorkbenchSlots) => <section className={`fenzhi-stage-layout grid min-w-0 gap-2.5${space ? " fenzhi-space-stage" : " content-start"}`} role={phone ? undefined : "tabpanel"}
    id={phone ? undefined : `${tabsId}-panel`} aria-labelledby={phone ? undefined : `${tabsId}-${VIEWS.indexOf(view)}`}>
    {space ? space.stage : <><header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-xy-border pb-2">
      <div className="min-w-0">
        <h3 className="m-0 font-display text-lg font-semibold leading-tight sm:text-xl">{view === OVERVIEW ? `${ad === "BC" ? "公元前 " : ""}${year} 年 · ${OVERVIEW}` : activeTab}</h3>
        <p className="m-0 mt-1 text-xs tabular-nums text-xy-text-secondary">
          {view === OVERVIEW ? "真实星历交节时刻 · 四柱与纳音" : stamp}{" · "}UTC{place.zone}
        </p>
      </div>
      {view !== OVERVIEW && yearTable}
      <div className="fenzhi-mobile-heading hidden items-center gap-1 max-md:flex">
        <Button type="button" size="icon-sm" variant="outline" aria-label="上一年" onClick={() => shiftYear(-1)}><ChevronLeft aria-hidden="true" /></Button>
        <Button type="button" size="icon-sm" variant="outline" aria-label="下一年" onClick={() => shiftYear(1)}><ChevronRight aria-hidden="true" /></Button>
      </div>
    </header>
    {content}</>}
  </section>;

  const workbench = (space?: SpaceWorkbenchSlots) => <ResponsiveWorkbench desktopColumns="split" title="分至"
    className={`fenzhi-workbench${space ? " space-chart" : ""}${space?.immersive ? " is-immersive" : ""}`} preserveStage
    beforeSettings={!phone && !space?.immersive ? settings : null} settings={phone ? settings : null} stage={stage(space)}
    details={inspector(space)} detailsLabel={view === "3D盘" ? "视图与资料" : "视图"}
    detailsOpen={viewOpen} onDetailsOpenChange={setViewOpen} showMobileActions={!space?.immersive} />;

  return <section className="horosa-fenzhi-super-container flex min-h-0 min-w-0 flex-col gap-2">
    {!phone && <TechniqueQuickFunctions kind="fenzhi" label="分至节气" hasResult={view === OVERVIEW ? termsList.length > 0 : Boolean(seasonalChart)} actions={[
      { label: OVERVIEW, onClick: () => setView(OVERVIEW), active: view === OVERVIEW },
      { label: "上一年", onClick: () => shiftYear(-1) },
      { label: "回今年", onClick: returnToCurrentYear },
      { label: "下一年", onClick: () => shiftYear(1) },
      ...CHART_VIEWS.map(item => ({ label: item, active: view === item, disabled: view === OVERVIEW, onClick: () => setView(item) })),
    ]} />}
    {spaceReady && spaceChart3D ? <SpaceChart result={spaceChart3D} params={{ ...seasonalChart.params, cityName: place.name }}
      details={{ status: "ready", result: seasonResult }} heading={activeTab} caption={stamp ? `${stamp} · UTC${place.zone}` : undefined}
      headerAction={yearTable} renderWorkbench={workbench} /> : workbench()}
  </section>;
}
