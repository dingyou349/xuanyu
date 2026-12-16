import { Button as ShadcnButton } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { fetchFailed } from "../degradeCopy";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import {
  BABYLON_PARAM_SPEC,
  BABYLON_SCHEMES,
  SCHEME_ORDER,
  buildBabylonSnapshotText,
  buildHoroscope,
  chartToLons,
  computeNaKur,
  digestBabylonEphemeris,
  fetchBabylonEphemeris,
  schemeAffectsTab,
  schemeKeyLabel,
  schemeOf,
  schemeVaryingKeysElsewhere,
  schemeVaryingKeysForTab,
} from "../../platform/babylon";
import { isTauri, calculateChartNative } from "../../platform/tauriBridge";
import { localServiceRequest } from "../../api";
import { babylonPageSettingsStore, resolveBabylonOptions } from "../../platform/babylon/babylonPageSettings";
import { babylonMountParams, babylonSettingsFingerprint } from "../../platform/babylon/mountSnapshot";
import { useDivinationClassical } from "../horary/useDivinationClassical";
import { buildBabylonSkyRequest, babylonSkyRequestKey, type BabylonSkyRequest } from "../../platform/babylon/babylonSkyData";
import { loadBabylonSky } from "../../platform/babylon/babylonSkyStore";
import { buildBabylonSkySection } from "../../platform/babylon/babylonSkyText";
import { BabylonSkyView } from "./BabylonSkyCards";
import { useCalculationVisible, useNativeTable } from "../shared/useNativeTable";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { FieldSelect } from "../../components/shared/FieldSelect";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { TechniqueTabList } from "../../components/workbench/TechniqueTabList";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { buildBabylonPlainModel } from "../auxiliary/auxPlainInsights";
import { AuxiliaryPlainDeck } from "../auxiliary/AuxiliaryPlainDeck";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import {
  BABYLON_TABS,
  BABYLON_TAB_KEY,
  asRecord,
  babylonJdnOf,
  babylonResultOf,
  loadBabylonTab,
  noteStyle,
  paneStyle,
  type BabylonChartEnvelope,
  type BabylonEphemDigest,
  type BabylonHoroscopeData,
  type BabylonPanelProps,
  type BabylonParamSpecItem,
  type BabylonResolvedOptions,
  type BabylonSchemeInfo,
} from "./babylonTypes";
import { BabylonDetailsTarget } from "./BabylonSharedParts";
import { HoroscopeTab } from "./BabylonHoroscopeTab";
import { EphemerisTab } from "./BabylonEphemerisTab";
import { MelothesiaTab, MicrozodiacTab, MulApinTab } from "./BabylonAstronTabs";
import { AlmanacTab, EaeTab, HemerologyTab } from "./BabylonOmenTabs";
import "./babylon-reference-layout.css";

export { babylonJdnOf, babylonResultOf };
export type { BabylonPanelProps };

interface LocalBabylonSettings {
  schemeId: string;
  overrides: Record<string, string>;
}

interface SchemeElsewhereItem {
  label: string;
  tabs: string[];
}

export function BabylonPanel({ chart, sourceChart, dateStr, timeStr, zone, lon, lat, referenceLayout = false, active = true }: BabylonPanelProps) {
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const parentVisible = useContext(TechniqueVisibility);
  const calculationVisible = useCalculationVisible(active);
  const [settingsTarget] = useState<HTMLElement | null>(() => typeof document === "undefined" ? null : document.createElement("div"));
  const [detailsTarget] = useState<HTMLElement | null>(() => typeof document === "undefined" ? null : document.createElement("div"));
  const [tab, setTab] = useState<string>(() => loadBabylonTab(referenceLayout));
  const selectTab = (key: string) => {
    setTab(key);
    if (referenceLayout) { try { sessionStorage.setItem(BABYLON_TAB_KEY, key); } catch { /* Storage may be unavailable. */ } }
  };
  const savedKey = useSyncExternalStore(babylonPageSettingsStore.subscribe, babylonPageSettingsStore.serialized, babylonPageSettingsStore.serialized);
  const [localSettings, setLocalSettings] = useState<LocalBabylonSettings>({ schemeId: "swissA10", overrides: {} });
  const settings = useMemo<LocalBabylonSettings>(() => referenceLayout ? (JSON.parse(savedKey) as LocalBabylonSettings) : localSettings, [referenceLayout, savedKey, localSettings]);
  const { schemeId, overrides } = settings;
  const [fetched, setFetched] = useState<BabylonChartEnvelope | null>(null);
  const [fetchedKey, setFetchedKey] = useState("");
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const requestSequence = useRef(0);
  const chartRec = asRecord(chart);
  const chartParams = asRecord(chartRec?.params);
  const source = chartParams || asRecord(asRecord(chartRec?.result)?.params) || {};
  const inputDate = dateStr || (typeof chartParams?.date === "string" ? chartParams.date : undefined);
  const classical = useDivinationClassical(source);

  const inheritedKey = JSON.stringify({
    ...Object.fromEntries([
      "ad", "hsys", "gpsLat", "gpsLon", "strongRecption", "simpleAsp", "virtualPointReceiveAsp", "termsVariant",
      "leoBoundFirst", "geminiBoundEmended", "triplicity", "sectBuffer", "lotReversal", "houseCuspAdvance", "voidClassical",
    ].filter(key => source[key] !== undefined && source[key] !== null).map(key => [key, source[key]])),
    ...classical.backendOverrides,
  });
  const inputKey = JSON.stringify([inputDate, timeStr || source.time, zone || source.zone, lon ?? source.lon ?? source.longitude, lat ?? source.lat ?? source.latitude, inheritedKey]);
  const inputKeyRef = useRef(inputKey);
  inputKeyRef.current = inputKey;
  const physicalParams: Record<string, unknown> = {
    ...source, ...(JSON.parse(inheritedKey) as Record<string, unknown>),
    date: inputDate || source.date, time: timeStr || source.time, zone: zone || source.zone,
    lat: lat ?? source.lat ?? source.latitude, lon: lon ?? source.lon ?? source.longitude,
  };
  let skyRequest: BabylonSkyRequest | null = null;
  let skyProblem = "";
  try { skyRequest = buildBabylonSkyRequest(physicalParams); } catch (e) { skyProblem = e instanceof Error ? e.message : String(e); }
  const skyKey = skyRequest ? babylonSkyRequestKey(skyRequest) : "";
  const sky = useNativeTable(skyKey, calculationVisible, force => loadBabylonSky(skyRequest!, force));
  const fromProp = useMemo(() => babylonResultOf(chart), [chart]);
  const fromFetched = useMemo(() => babylonResultOf(fetched), [fetched]);
  const resolved = fromFetched.result && fetchedKey === inputKey ? fromFetched : referenceLayout && inputDate
    ? { result: null, sidereal: false, reason: "暂无数据：恒星黄道盘尚未生成" } : fromProp;

  const fetchSiderealChart = useCallback(async () => {
    const seq = ++requestSequence.current;
    const current = () => seq === requestSequence.current && inputKeyRef.current === inputKey;
    setError(""); setFetched(null);
    let params: Record<string, unknown>;
    try { params = { ...babylonMountParams(physicalParams), name: "巴比伦" }; }
    catch (e) { setBusy(false); setError(`暂无数据：${e instanceof Error ? e.message : String(e)}`); return; }
    setBusy(true);
    try {
      const r: unknown = isTauri()
        ? await (async () => {
            const data = await calculateChartNative<Record<string, unknown>>({ kind: "astrology", name: "巴比伦", params });
            return data && data.result ? data.result : data;
          })()
        : (await localServiceRequest<{ response?: { Result?: unknown } }>("/pc/operations", "POST", {
            version: 1, operation: "astro.chart",
            params: { ...params, lat: String(params.lat), lon: String(params.lon) },
          }))?.response?.Result;
      if (!current()) return;
      const checked = babylonResultOf(r);
      if (!checked.result) { setError("排盘暂未完成：未返回星体位置数据。"); return; }
      if (!checked.sidereal) { setError(`排盘返回口径不符：${checked.reason}`); return; }
      setFetched(checked.result); setFetchedKey(inputKey);
    } catch (e) {
      if (current()) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (current()) setBusy(false);
    }
  }, [inputDate, timeStr, zone, lon, lat, inheritedKey, inputKey]);

  useEffect(() => {
    if (calculationVisible && referenceLayout && inputDate) void fetchSiderealChart();
    return () => { requestSequence.current += 1; };
  }, [calculationVisible, referenceLayout, inputDate, fetchSiderealChart]);

  const changeScheme = (nextSchemeId: string) => {
    const next = { schemeId: nextSchemeId, overrides: {} };
    setLocalSettings(next);
    if (referenceLayout) babylonPageSettingsStore.save(next);
  };
  const changeOverride = (key: string, value: string) => {
    setLocalSettings((old) => ({ ...old, overrides: { ...old.overrides, [key]: value } }));
    if (referenceLayout) babylonPageSettingsStore.save({ overrides: { ...babylonPageSettingsStore.read().overrides, [key]: value } });
  };

  const result = resolved.result;
  const sidereal = resolved.sidereal;
  const lons = useMemo<Record<string, number>>(() => (result && sidereal ? (chartToLons(result) as Record<string, number>) : {}), [result, sidereal]);
  const jdn = useMemo(() => babylonJdnOf(result, inputDate, source.ad), [result, inputDate, source.ad]);
  const opts = useMemo<BabylonResolvedOptions>(() => resolveBabylonOptions({ schemeId, overrides }) as unknown as BabylonResolvedOptions, [schemeId, overrides]);
  const bab = useMemo<BabylonHoroscopeData | null>(() => (jdn === null ? null : (buildHoroscope(lons, jdn, opts) as BabylonHoroscopeData)), [lons, jdn, opts]);

  const [ephemDigest, setEphemDigest] = useState<BabylonEphemDigest | null>(null);
  const [ephemNote, setEphemNote] = useState<string>("");
  useEffect(() => {
    let mounted = true;
    setEphemDigest(null);
    setEphemNote("");
    if (!calculationVisible || jdn === null || !sidereal) {
      setEphemNote("暂无数据：缺少出生历日或非恒星黄道盘");
      return () => { mounted = false; };
    }
    const params = asRecord(result?.params) || {};
    const fields = {
      zone: { value: zone || params.zone || "+08:00" },
      lat: { value: lat !== undefined && lat !== null ? lat : (params.lat || params.latitude || "") },
      lon: { value: lon !== undefined && lon !== null ? lon : (params.lon || params.longitude || "") },
    };
    (async () => {
      try {
        const ephem = await fetchBabylonEphemeris(fields, jdn);
        if (!mounted) return;
        if (!ephem) { setEphemNote(fetchFailed("历象数据暂不可用（历日越界或服务无响应）")); return; }
        let digest = digestBabylonEphemeris(ephem, jdn) as BabylonEphemDigest;
        digest = (await computeNaKur(fields, digest)) as BabylonEphemDigest;
        if (!mounted) return;
        setEphemDigest(digest);
      } catch (e) {
        if (!mounted) return;
        setEphemNote(fetchFailed(e));
      }
    })();
    return () => { mounted = false; };
  }, [calculationVisible, jdn, sidereal, zone, lon, lat, result]);

  useEffect(() => {
    if (!bab || !calculationVisible || !sky.result || (referenceLayout && (!sidereal || lons.sun === undefined))) {
      invalidateTechniqueSnapshot("babylon");
      return undefined;
    }
    const signature = sourceSignature(sourceChart || chart || { kind: "babylon", params: physicalParams });
    const meta = { tab, scheme: schemeId, builder: "buildBabylonSnapshotText", sourceSignature: signature, babylonParams: physicalParams, babylonSettingsFingerprint: babylonSettingsFingerprint(physicalParams) };
    const moduleText = [buildBabylonSnapshotText(bab, { ...opts, lons, ephemDigest: ephemDigest || undefined }), !ephemDigest ? "实算历象（朔望/邻近食/NA·KUR）：暂无数据。" : "", ...buildBabylonSkySection(sky.result.result)].filter(Boolean).join("\n");
    if (moduleText) saveMiscSnapshot("babylon", moduleText, meta);
    return registerAiSnapshot("babylon.chart", () => {
      if (!moduleText) return null;
      const lines = [moduleText, "", "[口径]", resolved.reason];
      if (!sidereal) lines.push("提示：本盘非恒星黄道（毕宿锚）口径，七曜位置暂未计入。");
      if (!ephemDigest) lines.push("实算历象（朔望/邻近食/NA·KUR）：暂无数据。");
      return { id: "babylon.chart", title: "巴比伦占星（恒星黄道·毕宿锚）", text: lines.join("\n"), sourceSignature: signature };
    });
  }, [bab, opts, lons, resolved.reason, sidereal, ephemDigest, ephemNote, tab, schemeId, calculationVisible, referenceLayout, sky.result, skyKey, chart, sourceChart]);

  const skyCards = (section: "mulapin" | "almanac") => (
    <div className="native-table-panel">
      {skyProblem && <p className="native-table-note">天象表：{skyProblem}</p>}
      {sky.loading && <p role="status">正在计算天象表…</p>}
      {sky.error && <section className="native-table-card"><p role="alert">{sky.error}</p><ShadcnButton variant="outline" onClick={sky.retry}>重试天象表</ShadcnButton></section>}
      {sky.result && <BabylonSkyView sky={sky.result.result} section={section} />}
    </div>
  );

  const sc = schemeOf(schemeId) as BabylonSchemeInfo;
  const schemeLive = schemeAffectsTab(tab);
  const schemeHere = schemeVaryingKeysForTab(tab) as string[];
  const schemeElsewhere = schemeVaryingKeysElsewhere(tab) as SchemeElsewhereItem[];
  const schemeMap = BABYLON_SCHEMES as Record<string, BabylonSchemeInfo>;
  const paramSpecs = BABYLON_PARAM_SPEC as BabylonParamSpecItem[];

  const schemeContents = (
    <section data-workbench-settings="" className={referenceLayout ? "babylon-scheme-panel" : undefined} style={referenceLayout ? { ...paneStyle, padding: 10, gap: 6, borderRadius: 8 } : paneStyle} aria-label="巴比伦盘基">
      {!referenceLayout && (
        <>
          <h2 style={{ margin: 0, fontSize: 17 }}>巴比伦占星（美索不达米亚天象体系）</h2>
          <p style={noteStyle}>宫座=恒星黄道 · 毕宿锚；星盘无宫位、无相位、无上升点。</p>
        </>
      )}
      <div style={{ fontSize: 12, display: "grid", gap: 4 }}>
        <span className="babylon-scheme-title">派系</span>
        <FieldSelect ariaLabel="巴比伦派系" value={schemeId} onChange={changeScheme}
          selectClassName={referenceLayout ? "min-h-8 px-2 py-1" : undefined}
          options={(SCHEME_ORDER as string[]).map((id) => ({ value: id, label: schemeMap[id].cn }))} />
      </div>
      {!schemeLive ? <div style={referenceLayout ? { ...noteStyle, fontSize: 11, lineHeight: 1.5 } : noteStyle}>本页不受派系影响（三档只在「位置源 / 分至规范」上有差异，本页两项都不读）；切派系是为别的页签准备的。</div>
        : schemeElsewhere.length ? <div style={referenceLayout ? { ...noteStyle, fontSize: 11, lineHeight: 1.5 } : noteStyle}>本页只受「{schemeHere.map((k) => schemeKeyLabel(k)).join(" / ")}」影响；
          {schemeElsewhere.map((x) => `「${x.label}」只在${x.tabs.map((t) => `「${t}」`).join("、")}页生效`).join("；")}——本页行星位置恒取现代实位。</div> : null}
      {paramSpecs.filter((p) => p.key !== "ephemerisSource" && p.appliesTo.includes(tab)).map((p) => (
        <div key={p.key} style={referenceLayout ? { display: "flex", alignItems: "center", gap: 8, fontSize: 12 } : { display: "grid", gap: 4, fontSize: 12 }}>
          <span style={referenceLayout ? { flex: "0 0 62px" } : undefined}>{p.label}</span>
          <div style={referenceLayout ? { flex: 1, minWidth: 0 } : undefined}>
            <FieldSelect ariaLabel={p.label} value={String(opts[p.key])} onChange={value => changeOverride(p.key, value)}
              selectClassName={referenceLayout ? "min-h-8 px-2 py-1" : undefined}
              options={p.options.map((o) => ({ value: String(o.value), label: o.label }))} />
          </div>
        </div>
      ))}
      <div className={referenceLayout ? "babylon-caveat" : undefined} style={referenceLayout ? { ...noteStyle, fontSize: 11, lineHeight: 1.55 } : noteStyle}>{sc.desc}</div>
      {(!referenceLayout || busy || !result || !sidereal) && (
        <div style={{ fontSize: 12.5 }} role="status" aria-label="巴比伦口径状态">
          {busy ? "正在计算恒星黄道盘…" : result ? (sidereal ? "✓ 口径：恒星黄道 · 毕宿锚" : "○ 口径不符：位置类读数暂无数据") : "暂无数据：尚无星盘。"}
        </div>
      )}
      {error ? <p role="alert" style={{ ...noteStyle, color: "var(--xy-danger)" }}>{error}</p> : null}
      {(!referenceLayout || error) && (
        <ShadcnButton unstyled type="button" disabled={busy} onClick={() => { void fetchSiderealChart(); }}>
          {busy ? "排盘中…" : fromProp.result ? "重新排盘（恒星黄道·毕宿锚）" : "按输入排盘（恒星黄道·毕宿锚）"}
        </ShadcnButton>
      )}
    </section>
  );
  const schemePanel = referenceLayout && phone && settingsTarget ? createPortal(schemeContents, settingsTarget) : schemeContents;
  const tabBar = referenceLayout
    ? <TechniqueTabList value={tab} items={BABYLON_TABS.map(([value, label]) => ({ value, label }))} label="巴比伦文类子页签" className="babylon-reference-nav" />
    : <TabsList unstyled variant="line" fill activateOnFocus aria-label="巴比伦文类子页签">
      {BABYLON_TABS.map(([k, label]) => <TabsTrigger unstyled key={k} value={k} className={tab === k ? "is-active" : undefined}>{label}</TabsTrigger>)}
    </TabsList>;
  const product = tab === "horoscope" ? <HoroscopeTab bab={bab} sidereal={sidereal} opts={opts} notes={resolved.reason} ephemDigest={ephemDigest} ephemNote={ephemNote} referenceLayout={referenceLayout} schemePanel={schemePanel} />
    : tab === "ephemeris" ? <EphemerisTab lons={sidereal ? lons : {}} opts={opts} sidereal={sidereal} referenceLayout={referenceLayout} schemePanel={schemePanel} />
    : tab === "mulapin" ? <MulApinTab referenceLayout={referenceLayout} schemePanel={schemePanel} skyCards={skyCards("mulapin")} />
    : tab === "microzodiac" ? <MicrozodiacTab lons={sidereal ? lons : {}} opts={opts} sidereal={sidereal} referenceLayout={referenceLayout} schemePanel={schemePanel} />
    : tab === "melothesia" ? <MelothesiaTab lons={sidereal ? lons : {}} sidereal={sidereal} referenceLayout={referenceLayout} schemePanel={schemePanel} />
    : tab === "eae" ? <EaeTab bab={bab} referenceLayout={referenceLayout} schemePanel={schemePanel} />
    : tab === "almanac" ? <AlmanacTab bab={bab} referenceLayout={referenceLayout} schemePanel={schemePanel} skyCards={skyCards("almanac")} />
    : <HemerologyTab bab={bab} referenceLayout={referenceLayout} schemePanel={schemePanel} />;
  const stage = <WorkbenchCanvas className="babylon-reference-canvas">{product}</WorkbenchCanvas>;

  const activeTabLabel = BABYLON_TABS.find(([k]) => k === tab)?.[1] || tab;
  const babPlainModel = buildBabylonPlainModel({
    schemeLabel: sc?.cn || schemeId, tabLabel: activeTabLabel, siderealOk: Boolean(sidereal), planetCount: Object.keys(lons || {}).length,
  });

  const mainNode = (
    <Tabs unstyled render={<main />} value={tab} onValueChange={value => selectTab(String(value))} className={referenceLayout ? "xuanyu-babylon-panel babylon-reference" : "xuanyu-babylon-panel"} aria-label="巴比伦占星面板"
      style={referenceLayout ? undefined : { padding: 14, display: "grid", gap: 14, alignContent: "start" }}>
      {!referenceLayout && schemePanel}
      {tabBar}
      {BABYLON_TABS.filter(([key]) => key !== tab).map(([key]) => <TabsContent unstyled key={key} value={key} keepMounted />)}
      <TabsContent unstyled key="active" value={tab} className={referenceLayout ? "babylon-reference-page" : undefined} style={{ minWidth: 0 }}>
        {referenceLayout ? (
          <TechniqueVisibility.Provider value={parentVisible && active}>
            <BabylonDetailsTarget.Provider value={phone ? detailsTarget : null}>
              <ResponsiveWorkbench title="巴比伦" className="babylon-mobile-workbench" overlayClassName="babylon-mobile-overlay" desktopFill
                showDetails={tab !== "horoscope" || Boolean(bab)} stage={stage} desktopContent={stage}
                settings={<div ref={node => { if (node && settingsTarget && settingsTarget.parentNode !== node) node.appendChild(settingsTarget); }} />}
                details={<div ref={node => { if (node && detailsTarget && detailsTarget.parentNode !== node) node.appendChild(detailsTarget); }} />} />
            </BabylonDetailsTarget.Provider>
          </TechniqueVisibility.Provider>
        ) : product}
      </TabsContent>
    </Tabs>
  );

  if (!referenceLayout) return mainNode;
  return (
    <DualPersonaStudioFrame
      studio="auxiliary"
      title="巴比伦占星"
      guideSummary={babPlainModel.guideLine}
      guideTone={babPlainModel.tone}
      commandCenter={<span className="text-xs text-xy-text-secondary">{sc?.cn || schemeId} · {activeTabLabel}</span>}
      getSummaryText={bab ? () => buildBabylonSnapshotText({ bab, lons, opts, scheme: sc, sidereal, ephemDigest }) : undefined}
      aiPrompt={babPlainModel.aiPrompts[0]?.prompt}
      testId="aux-babylon-studio"
      plainDeck={({ setViewMode }) => (
        <AuxiliaryPlainDeck model={babPlainModel} onSwitchToPro={() => setViewMode("pro")} testId="aux-babylon-plain-deck" />
      )}
    >
      {mainNode}
    </DualPersonaStudioFrame>
  );
}
