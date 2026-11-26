import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { CivilPlaceField } from "@/components/time/CivilTimeControls";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Field, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Input as ShadcnInput } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React, { useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { invokeAstroPredictiveNative } from "../../direction/astroPredictiveNativeRpc";
import { buildVerifiedAstroRadix } from "../astroOriginalRadixParams";
import { AstroWheel } from "../AstroWheel";
import { AstroInfoDeck } from "../AstroInfoDeck";
import type { AstroInfoDeckTab } from "../deck/astroDeckConstants";
import { useRelativeWheelSettings, toggleRelativeAspectLines } from "../relative/useRelativeWheelSettings";
import { CityPickerModal } from "../../components/CityPickerModal";
import { XQSelect } from "../../components/xq-ui";
import { convertLatToStr, convertLonToStr } from "../../platform/horary/astroHelper.js";
import * as AstroText from "../astroClassical/astroText.js";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { loadRelocationChart } from "../../ai/relocationMountComputation";
import { appendRelocationExtras } from "../../ai/relocationExtras";
import { relocationExtrasFingerprint, subscribeRelocationSettings } from "../../ai/relocationSettings";
import { TECHNIQUE_SNAPSHOT_PREPARE_EVENT, type TechniqueSnapshotPreparation } from "../../ai/prepareTechniqueSnapshot";
import { saveDerivedAstroSnapshot } from "../../ai/original/astro/derivedAstroSnapshot";
import { buildTransformedSnapshotLines } from "../../ai/original/astro/derivedAstroSpecialty";
import { sourceSignature } from "../../ai/sourceIdentity";
import { DRACONIC_HOUSE_LABELS, readDraconicHouseMode, saveDraconicHouseMode, type DraconicHouseMode } from "../../direction/draconicHouseSettings";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { InspectorSection } from "../../components/workbench/InspectorSection";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { LabTable } from "./LabControls";
import "./auxiliary-labs.css";

type Method = "harmonic" | "draconic" | "relocation";
type Point = { id: string; natalLon?: number; lon?: number; sign?: string; signlon?: number };
type Result = { chart?: any; harmonic?: number; nodeLon?: number; positions?: Point[];
  conjunctions?: Array<{ a: string; b: string; orb: number }> };
const ANGLES = ["Asc", "MC", "Desc", "IC"];
const QUICK_HARMONICS = ["1", "3", "5", "7", "9", "12"];
const number = (v: unknown, digits = 2) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v).toFixed(digits) : "—";
const text = AstroText as any;
function symbol(id: string) {
  const name = text.AstroTxtMsg?.[id] || text.AstroMsgCN?.[id] || id;
  const glyph = text.AstroMsg?.[id];
  return glyph ? <span role="img" aria-label={text.AstroMsgCN?.[id] || name} title={name} className="aux-lab-glyph">{glyph}</span> : name;
}
function degree(row?: Point) {
  if (!row) return "—";
  const sign = text.AstroTxtMsg?.[row.sign || ""] || text.AstroMsg?.[row.sign || ""] || row.sign || "—";
  const lon = row.signlon ?? (typeof row.lon === "number" ? ((row.lon % 30) + 30) % 30 : undefined);
  return `${sign} ${number(lon)}°`;
}
function coordinate(value: unknown, axis: "lat" | "lon"): number | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(raw);
  let result: number;
  if (match) {
    const direction = match[2].toLowerCase();
    if (!(axis === "lat" ? "ns" : "ew").includes(direction) || Number(match[3]) >= 60 || Number(match[4] || 0) >= 60) return null;
    result = (Number(match[1]) + Number(match[3]) / 60 + Number(match[4] || 0) / 3600) * ("sw".includes(direction) ? -1 : 1);
  } else result = Number(raw);
  return Number.isFinite(result) && Math.abs(result) <= (axis === "lat" ? 90 : 180) ? result : null;
}
function formatCoordinate(value: number | null, axis: "lat" | "lon") {
  if (value === null) return "—";
  const totalSeconds = Math.round(Math.abs(Number(value.toFixed(4))) * 3600);
  const degrees = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const direction = axis === "lat" ? (value < 0 ? "S" : "N") : (value < 0 ? "W" : "E");
  return `${degrees}°${minutes}′${seconds}″${direction}`;
}
function clampHarmonic(value: string) {
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isFinite(parsed) ? Math.min(360, Math.max(1, parsed)) : 9;
}
function SmallTable({ title, columns, rows }: { title: string; columns: string[]; rows: React.ReactNode[][] }) {
  return <LabTable title={title} headers={columns} fitToPane>
    {rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}
  </LabTable>;
}

/** Independent workbenches use the reference endpoints and their real chart results. */
export function AuxiliaryDerivedLabs({ method, chart, chartParams, sourceChart, active = true, desktopFill = false }: {
  method: Method; chart: any; chartParams: Record<string, unknown>; sourceChart: any; active?: boolean; desktopFill?: boolean;
}) {
  const parentVisible = useContext(TechniqueVisibility);
  const harmonicInputId = useId();
  const radix = useMemo(() => buildVerifiedAstroRadix(chart, chartParams), [chart, chartParams]);
  const [harmonic, setHarmonic] = useState("9");
  const [houseMode, setHouseMode] = useState<DraconicHouseMode>(readDraconicHouseMode);
  const [place, setPlace] = useState<{ lat: number; lon: number; name: string } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [reload, setReload] = useState(0);
  const [extrasReload, setExtrasReload] = useState(0);
  const [, refreshExtrasSettings] = useState(0);
  const [inspectorTab, setInspectorTab] = useState<AstroInfoDeckTab>("info");
  const settings = useRelativeWheelSettings();
  const birthLat = coordinate(radix.params.lat, "lat");
  const birthLon = coordinate(radix.params.lon, "lon");
  // The reference rounds the map coordinate to four decimals and submits degrees/minutes.
  const targetLat = place?.lat ?? birthLat;
  const targetLon = place?.lon ?? birthLon;
  const relocLat = targetLat === null ? null : convertLatToStr(Number(targetLat.toFixed(4)));
  const relocLon = targetLon === null ? null : convertLonToStr(Number(targetLon.toFixed(4)));
  const h = clampHarmonic(harmonic);
  const params = useMemo(() => {
    const p = radix.params;
    return { ...(p.options && typeof p.options === "object" ? p.options : {}),
      ...Object.fromEntries(Object.entries(p).filter(([, value]) => value !== undefined)),
      ...(method === "harmonic" ? { harmonic: h, orb: 2 } : method === "draconic" ? { orb: 2, draconicHouses: houseMode } : { relocLat, relocLon }) };
  }, [radix.params, method, h, houseMode, relocLat, relocLon]);
  const source = sourceSignature(sourceChart);
  const requestKey = `${method}:${JSON.stringify(params)}:${source}:${reload}`;
  type RelocationLoaded = Awaited<ReturnType<typeof loadRelocationChart>>;
  type RelocationSnapshot = Awaited<ReturnType<typeof appendRelocationExtras>>;
  const [state, setState] = useState<{ key: string; result?: Result; loaded?: RelocationLoaded; snapshot?: RelocationSnapshot; error?: string } | null>(null);
  const [extrasStatus, setExtrasStatus] = useState<'pending' | 'complete' | 'partial'>('pending');
  const valid = radix.hasBirth && (method !== "relocation" || (relocLat !== null && relocLon !== null));
  const visible = active && parentVisible;
  const extrasFingerprint = method === 'relocation' ? relocationExtrasFingerprint(params) : '';
  const effectKey = `${requestKey}:${extrasFingerprint}:${extrasReload}:${visible}`;
  const latestEffect = useRef(effectKey);
  latestEffect.current = effectKey;
  useEffect(() => method === 'relocation' && visible
    ? subscribeRelocationSettings(() => refreshExtrasSettings(value => value + 1)) : undefined, [method, visible]);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const current = () => !cancelled && latestEffect.current === effectKey;
    if (!visible) return () => { cancelled = true; controller.abort(); };
    const publish = (result: Result) => {
      if (method === 'relocation') return;
      saveDerivedAstroSnapshot(method, result.chart, params, () => buildTransformedSnapshotLines(method, result, params), source);
    };
    if (!valid) { invalidateTechniqueSnapshot(method); return () => { cancelled = true; }; }
    if (method === 'relocation') {
      invalidateTechniqueSnapshot(method);
      setExtrasStatus('pending');
      const work = (async () => {
        const loaded = state?.key === requestKey && state.loaded ? state.loaded
          : await loadRelocationChart(chart, params, { signal: controller.signal });
        if (!current()) throw Error('重置盘来源或地点已变化');
        setState({ key: requestKey, result: loaded.result, loaded });
        const fingerprint = relocationExtrasFingerprint(loaded.params);
        const snapshot = state?.key === requestKey && state.snapshot?.complete && state.snapshot.fingerprint === fingerprint
          ? state.snapshot : await appendRelocationExtras(loaded.buildContent(), loaded.params, controller.signal);
        if (!current()) throw Error('重置盘来源、地点或口径已变化');
        saveTechniqueSnapshot('relocation', snapshot.content, { sourceSignature: source, relocationParams: loaded.params,
          relocationExtrasFingerprint: snapshot.fingerprint, partial: !snapshot.complete });
        setState({ key: requestKey, result: loaded.result, loaded, snapshot });
        setExtrasStatus(snapshot.complete ? 'complete' : 'partial');
      })();
      void work.catch(error => {
        if (current()) setState(previous => ({ ...(previous?.key === requestKey ? previous : {}), key: requestKey,
          error: error instanceof Error ? error.message : String(error) }));
      });
      const prepare = (event: Event) => {
        const detail = (event as CustomEvent<TechniqueSnapshotPreparation>).detail;
        if (current() && detail?.module === 'relocation' && detail.sourceSignature === source) detail.pending.push(work);
      };
      window.addEventListener(TECHNIQUE_SNAPSHOT_PREPARE_EVENT, prepare);
      return () => { cancelled = true; controller.abort(); window.removeEventListener(TECHNIQUE_SNAPSHOT_PREPARE_EVENT, prepare); };
    }
    if (state?.key === requestKey && state.result) {
      // Another page may have replaced this module's snapshot while hidden.
      publish(state.result);
      return () => { cancelled = true; };
    }
    invalidateTechniqueSnapshot(method);
    invokeAstroPredictiveNative<Result>("astro_predictive_native", { method, params }).then(result => {
      if (!current()) return;
      const body = result?.chart?.chart;
      if (!Array.isArray(body?.objects) || !body.objects.length || !Array.isArray(body?.houses) || !body.houses.length)
        throw new Error("派生盘结果缺少星体或宫位");
      setState({ key: requestKey, result });
      publish(result);
    }).catch(error => { if (current()) setState({ key: requestKey, error: error instanceof Error ? error.message : String(error) }); });
    return () => { cancelled = true; };
    // requestKey includes every calculation input and the source identity.
  }, [effectKey, valid, visible]);

  const current = state?.key === requestKey ? state : null;
  const result = current?.result;
  const derivedChart = result ? { ...chart, name: sourceChart?.name || "本命盘", result: result.chart } : null;
  const natalObjects: Point[] = chart?.result?.chart?.objects || [];
  const movedObjects: Point[] = result?.chart?.chart?.objects || [];
  const natal = new Map(natalObjects.map(p => [p.id, p]));
  const moved = new Map(movedObjects.map(p => [p.id, p]));
  const houses: Point[] = (result?.chart?.chart?.houses || []).slice().sort((a: Point, b: Point) => Number(a.id.replace(/\D/g, "")) - Number(b.id.replace(/\D/g, "")));
  const title = method === "harmonic" ? "调波盘" : method === "draconic" ? "龙盘" : "重置盘";
  const wheel = <WorkbenchCanvas fit="square" aria-label={`${title}盘面`}>
    {!valid ? <ResultFeedback compact error={radix.reason || "缺少有效出生地坐标"} /> :
      current?.error ? <ResultFeedback compact error={`${title}计算失败：${current.error}`}
        action={<ShadcnButton size="sm" variant="outline" type="button" onClick={() => setReload(v => v + 1)}>重试</ShadcnButton>} /> :
      derivedChart ? <AstroWheel onToggleAspectLines={toggleRelativeAspectLines} chartData={derivedChart} settings={settings}
        showToolbar={false} showLegend={false} /> : <ResultFeedback status={`正在计算${title}${method === "harmonic" ? ` H${h}` : ""}…`} />}
  </WorkbenchCanvas>;
  const controls = method === "harmonic" ? <InspectorSection title="调波参数">
      <Field>
        <FieldLabel htmlFor={harmonicInputId}>调波数</FieldLabel>
        <ShadcnInput id={harmonicInputId} type="number" min="1" max="360" step="1" value={harmonic}
          onChange={e => setHarmonic(e.target.value)} onBlur={e => setHarmonic(String(clampHarmonic(e.target.value)))} />
      </Field>
      <ShadcnButton variant="outline" type="button" onClick={() => { setHarmonic(String(h)); setReload(v => v + 1); }}>计算调波盘</ShadcnButton>
      <p className="text-xs tabular-nums text-xy-text-secondary">{result ? `已显示：H${result.harmonic ?? h}` : current?.error ? "计算失败" : valid ? `正在计算 H${h}` : "尚无结果"}</p>
    </InspectorSection> : <InspectorSection title="龙盘（Draconic）">
      <p className="text-xs leading-relaxed text-xy-text-secondary">北交点 {number(result?.nodeLon)}°（{params.westNodeType === "true" || params.westNodeType === true ? "真交点" : "平交点"}） → 归零白羊 0°</p>
      <Field><FieldTitle>宫位口径</FieldTitle><XQSelect ariaLabel="宫位口径" value={houseMode} onChange={next => {
        if (next !== "whole" && next !== "shift") return;
        saveDraconicHouseMode(next); setHouseMode(next);
      }} options={[
        { value: "whole", label: DRACONIC_HOUSE_LABELS.whole },
        { value: "shift", label: DRACONIC_HOUSE_LABELS.shift },
      ]} /></Field>
    </InspectorSection>;
  const labTables = <>
    <SmallTable title={method === "harmonic" ? "调波位置" : "龙盘位置"}
      columns={["点", "本命黄经", method === "harmonic" ? "调波位置" : "龙盘位置"]}
      rows={(result?.positions || []).map(p => [symbol(p.id), `${number(p.natalLon)}°`, degree(p)])} />
    <SmallTable title={method === "harmonic" ? "调波合相/同频" : "龙盘合相/同频"}
      columns={["点A", "点B", "误差"]} rows={(result?.conjunctions || []).map(p => [symbol(p.a), symbol(p.b), number(p.orb, 3)])} />
  </>;
  const side = <aside data-workbench-inspector="pane" className="aux-lab-side aux-lab-pane" aria-label={`${title}数据`}>{controls}{labTables}</aside>;
  if (method !== "relocation") return <TechniqueVisibility.Provider value={parentVisible && active}>
    <ResponsiveWorkbench desktopColumns="chart-side" desktopFill={desktopFill} title={title} className="aux-lab-pair" overlayClassName="aux-lab-mobile-overlay"
      active={active}
      desktopContent={<>{wheel}{side}</>} stage={<>{wheel}{method === "harmonic" && <>
        {result && <p className="aux-lab-result-summary" role="status" aria-label="当前调波结果">已显示：H{result.harmonic ?? h}</p>}
        <div className="aux-lab-quick-harmonics">
          <div className="aux-lab-quick-caption"><span>快捷调波数</span><span>其他数值在参数中</span></div>
          <RadioGroup<string> className="aux-lab-shortcuts" aria-label="快捷调波数" value={String(h)} onValueChange={setHarmonic}>
            {QUICK_HARMONICS.map(value => <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
              key={value} value={value} disabled={!valid}>H{value}</RadioGroupItem>)}
          </RadioGroup>
        </div>
      </>}</>}
      settings={<div className="aux-lab-stack">{controls}</div>}
      details={<div className="aux-lab-stack" aria-label={`${title}数据`}>{labTables}</div>} />
  </TechniqueVisibility.Provider>;

  const relocationSettings = <>
    <InspectorSection title="异地重置">
      <CivilPlaceField label="重置地点" cityName={place ? place.name : "出生地（未重置）"}
        coordinateLabel={`${formatCoordinate(targetLat, "lat")} · ${formatCoordinate(targetLon, "lon")}`}
        onClick={() => setPickerOpen(true)} />
      <p className="text-xs leading-relaxed text-xy-text-secondary">重置地点后，十二宫与四角按新坐标计算。行星黄经取出生时刻。</p>
    </InspectorSection>
    <CityPickerModal staged isOpen={pickerOpen} resetOnReopen initialCityName={place?.name || "出生地"} initialLatitude={targetLat ?? undefined} initialLongitude={targetLon ?? undefined}
      initialZone={String(radix.params.zone || "")} onCancel={() => setPickerOpen(false)} onConfirm={location => {
        if (Number.isFinite(location.latitude) && Math.abs(location.latitude) <= 90 && Number.isFinite(location.longitude) && Math.abs(location.longitude) <= 180)
          setPlace({ lat: location.latitude, lon: location.longitude, name: location.fullName || location.city || "重置地点" });
        setPickerOpen(false);
      }} /></>;
  const relocationTables = <>
      <SmallTable title="四角对比（本命 → 重置）" columns={["角点", "本命", "重置后"]}
        rows={ANGLES.filter(id => natal.has(id) || moved.has(id)).map(id => [symbol(id), degree(natal.get(id)), degree(moved.get(id))])} />
      <SmallTable title="重置宫位" columns={["宫", "落座", "宫头度"]}
        rows={houses.map(p => [`${p.id.replace(/\D/g, "")}宫`, text.AstroTxtMsg?.[p.sign || ""] || p.sign || "—", `${number(p.signlon ?? (typeof p.lon === "number" ? p.lon % 30 : undefined))}°`])} />
  </>;
  const relocationSide = <aside data-workbench-settings="" className="aux-lab-side aux-lab-pane" aria-label="重置设置">{relocationSettings}{relocationTables}</aside>;
  const inspector = <div data-workbench-inspector="pane" className="xy-workbench-fit-deck">{derivedChart && <>
    {extrasStatus === 'pending' && <ResultFeedback  status={<>正在准备盘面细节与古典格局…</>} />}
    {extrasStatus === 'partial' && <ResultFeedback  status={<>部分资料未取得。<ShadcnButton unstyled type="button" onClick={() => setExtrasReload(value => value + 1)}>重试完整资料</ShadcnButton></>} />}
    <AstroInfoDeck chartData={derivedChart} settings={settings} persistNatalSnapshot={false} referenceTabsOnly hideEgyptTab initialTab={inspectorTab} onTabChange={setInspectorTab} />
  </>}</div>;
  return <TechniqueVisibility.Provider value={parentVisible && active}>
    <ResponsiveWorkbench desktopColumns="standard" desktopFill={desktopFill} title={title} className="aux-relocation-workbench" overlayClassName="aux-lab-mobile-overlay"
      active={active}
      desktopContent={<>{relocationSide}{wheel}{inspector}</>} stage={wheel}
      settings={<aside className="aux-lab-stack" aria-label="重置设置">{relocationSettings}</aside>}
      details={<div className="aux-lab-stack">{relocationTables}{inspector}</div>} />
  </TechniqueVisibility.Provider>;
}
