import { Table as SharedTable } from "@/components/ui/table";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { XQModal, XQSegmentedControl, XQSelect, XQSideSection, XQSwitch } from "../../components/xq-ui";
import { TabNavigation } from "@/components/ui/tab-navigation";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import "../auxiliary/auxiliaryQuantWorkbench.css";
import { IsoDateTimeField } from "../../components/time/IsoDateTimeField";
import { archiveRepository } from "../../archive/repository";
import { pairSourceChart } from "../../ai/pairContext";
import { partnerFromChartParams } from "../../platform/relative/relativeMobile";
import { calculateChartNative } from "../../platform/tauriBridge";
import DateTime from "../../platform/mundane/nativeDateTime";
import { buildVerifiedAstroRadix, chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { invokeAstroPredictiveNative } from "../../direction/astroPredictiveNativeRpc";
import { PLANET_ZH } from "../astro/astroConstants";
import { germanyMidpointRequestParams, personalSetForSchool, presetForSchool, schoolComparisonRows, SCHOOL_OPTIONS } from "../../ai/original/astro/UranianSchools";
import { getStoredUranianDisplay, saveUranianDisplay, URANIAN_DIAL_BASES } from "../../ai/original/astro/UranianDialStyle";
import { persistGephemDisp } from "./UranianGraphicEphemeris";
import UranianDial from "./uranian/UranianDial.jsx";
import UranianModulusDial from "./uranian/UranianModulusDial.jsx";
import UranianCosmogram from "./uranian/UranianCosmogram.jsx";
import { UranianRectifyPanel } from "./UranianRectifyPanel";
import { UranianReferencePanel } from "./UranianReferencePanel";
import { UranianReadingCard } from "./UranianReadingCard";
import { UranianPeopleSelect } from "./UranianPeopleSelect";
import { midpointTree, midpointHubs, midpointList, planetaryPictures, spiegelContacts, solarArcDirections, crossContacts, compositeChart, SA_RATE } from "../../platform/relative/uranianDial.js";
import { solveFormula } from "./uranian/uranianFormula.js";
import * as AstroText from "../astroClassical/astroText.js";
import { composeShort, pairKey } from "../astroClassical/uranianMeanings.js";

type Point = { id: string; lon: number; speed?: number | null };
type Ring = { key: string; label: string; points: Point[]; synastry?: boolean };
type Readout = { kind: string; id?: string; a?: string; b?: string; sep: number; ring: string; cross?: boolean };
type DeclinationContact = { a: string; b: string; decA: number; decB: number; delta: number };
type Load = { key: string; points?: Point[]; error?: string; warning?: string; target?: string; progressedDate?: string };
type QuantLoad = { key: string; result?: any; error?: string; davisonError?: string };
type Person = { id: string; label: string; source: "current" | "library" };
type SynLoad = { key: string; points?: Point[]; params?: Record<string, any>; error?: string; warning?: string };
type DirectionRow = { a: string; b: string | null; arc: number; age: number; type: string; due: boolean; fold?: string };
type DirectionSort = { column: "arc" | "age"; ascending: boolean };

const BODY_IDS = new Set(["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
  "Uranus", "Neptune", "Pluto", "North Node", "South Node", "Asc", "MC"]);
const TNP_IDS = new Set(["Cupido", "Hades", "Zeus", "Kronos", "Apollon", "Admetos", "Vulcanus", "Poseidon"]);
const BASES = URANIAN_DIAL_BASES;
const name = (id?: string) => id ? (AstroText.AstroMsgCN[id] || PLANET_ZH[id] || id) : "";
const IMPORTANT_MIDPOINTS = new Set([pairKey("Sun", "Moon"), pairKey("Asc", "MC")]);
const isImportantMidpoint = (row: { a: string; b: string }) => IMPORTANT_MIDPOINTS.has(pairKey(row.a, row.b));

function validLon(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function validDeclinationContact(value: any): value is DeclinationContact {
  return value && typeof value.a === "string" && typeof value.b === "string" &&
    validLon(value.decA) && validLon(value.decB) && validLon(value.delta);
}

function validTnpRows(value: any): boolean {
  return Array.isArray(value) && value.every(point => point && typeof point.id === "string" && validLon(point.lon));
}

// The reference permits individual ephemeris failures. Keep the returned
// points usable, but disclose when the requested school lacks some of them.
function tnpWarning(rows: any[], school: string): string {
  if (school === "cosmo") return "";
  const present = new Set(rows.map(point => point.id));
  const missing = [...TNP_IDS].filter(id => !present.has(id)).length;
  return missing ? `虚星不完整（缺少 ${missing} 项）` : "";
}

// Live dial settings own these keys. Remove both levels before applying them,
// so omitted default options cannot leak back in when the bridge flattens
// params.options. Other chart settings keep the bridge's original precedence.
function germanyChartParams(params: Record<string, any>): Record<string, any> {
  const { options, ...top } = params || {};
  const values = { ...(options && typeof options === "object" ? options : {}), ...top };
  for (const key of ["school", "orb", "personalOrb", "frames", "declination", "strictFactors", "mpCoord", "davison"])
    delete values[key];
  return values;
}

/** The reference dial accepts only its selected planets, Asc/MC and TNP points. */
function pointsFrom(chart: any, tnp: any[], includeAries: boolean): Point[] {
  const result = chart?.result || chart || {};
  const inner = result.chart || result;
  const rows = [...(Array.isArray(inner.objects) ? inner.objects : []),
    ...(Array.isArray(inner.angles) ? inner.angles : [])];
  const seen = new Set<string>();
  const out: Point[] = [];
  const add = (row: any, allowed: Set<string>) => {
    if (!row || !allowed.has(row.id) || seen.has(row.id) || !validLon(row.lon)) return;
    seen.add(row.id);
    // Keep the source precision: the dial math folds longitudes itself, and
    // normalizing here changes the order of near-equal planetary pictures.
    out.push({ id: row.id, lon: row.lon,
      speed: validLon(row.lonspeed) ? row.lonspeed : null });
  };
  rows.forEach(row => add(row, BODY_IDS));
  tnp.forEach(row => add(row, TNP_IDS));
  if (includeAries && out.some(p => BODY_IDS.has(p.id))) out.push({ id: "AriesPoint", lon: 0 });
  return out;
}

function baseLabel(base: number) {
  const degrees = Math.floor(base);
  const minutes = Math.floor((base - degrees) * 60);
  const seconds = Math.round(((base - degrees) * 60 - minutes) * 60);
  return `H${Math.round(360 / base)} ${degrees}°${minutes || seconds ? `${minutes}′` : ""}${seconds ? `${seconds}″` : ""}`;
}

function UranianTreeBranch({ id, rows, initiallyOpen, hub }: {
  id: string; rows: Array<{ a: string; b: string; sep: number }>; initiallyOpen: boolean; hub: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return <details open={open} onToggle={event => {
    if (event.target === event.currentTarget && event.currentTarget.open !== open) setOpen(event.currentTarget.open);
  }}><summary>{name(id)} · {rows.length} {hub && <span className="uranian-tree-hub" title="整合枢纽 Top3：占据中点最多">枢纽</span>}</summary>
    {rows.map((row, index) => <div key={index}>{name(row.a)} / {name(row.b)} · {row.sep.toFixed(2)}°</div>)}
  </details>;
}

function currentInput(zone: string) {
  const value = chartZoneCurrentCivil(new Date(), zone);
  return `${value.date}T${value.time.slice(0, 5)}`;
}

// The original computes age from the chart's civil Julian day and its zone,
// rather than interpreting birth in the browser's local time zone.
function currentAgeForRadix(radix: { hasBirth: boolean; params: Record<string, any> }): number | null {
  if (!radix.hasBirth) return null;
  const { date, time, zone } = radix.params;
  try { chartZoneCurrentCivil(new Date(0), String(zone)); } catch { return null; }
  const birth = new DateTime().setZone(String(zone));
  if (!birth.parse(`${date} ${time}`)) return null;
  const jd = birth.calcJdn().jd;
  if (jd === null || !Number.isFinite(jd)) return null;
  const years = (Date.now() - (jd - 2440587.5) * 86400000) / (86400000 * 365.2422);
  return Math.max(0, Math.round(years * 10) / 10);
}

function LayerMomentInput({ label, value, zone, onChange }: { label: string; value: string; zone?: string; onChange: (value: string) => void }) {
  const [date = "", time = ""] = value.split("T");
  return <div className="uranian-moment-input">
    <IsoDateTimeField label={label} date={date} time={time} zone={zone} placeholder="此刻" showStep={false}
      onChange={next => onChange(`${next.date}T${next.time}`)} />
    {value && <ShadcnButton variant="outline" size="sm" type="button" aria-label={`${label}恢复此刻`} onClick={() => onChange("")}>此刻</ShadcnButton>}
  </div>;
}

// Explicit transit coordinates are decimal degrees in the reference UI.
// Encode seconds so the common bridge does not round them to whole minutes.
function transitCoordinate(value: number, latitude: boolean): string | number {
  if (Math.abs(value) > (latitude ? 90 : 180)) return value;
  const microseconds = Math.round(Math.abs(value) * 3_600_000_000);
  const degrees = Math.floor(microseconds / 3_600_000_000);
  const minutes = Math.floor((microseconds % 3_600_000_000) / 60_000_000);
  const seconds = ((microseconds % 60_000_000) / 1_000_000).toFixed(6).replace(/\.?0+$/, "").padStart(2, "0");
  const direction = latitude ? (value < 0 ? "s" : "n") : (value < 0 ? "w" : "e");
  return `${degrees}${direction}${String(minutes).padStart(2, "0")}:${seconds}`;
}

function partnerParams(chart: any): Record<string, any> {
  const source = chart?.params || {};
  const input = { ...(source.options && typeof source.options === "object" ? source.options : {}), ...source };
  const birth = partnerFromChartParams(input);
  if (!birth) throw new Error("该命盘缺少有效出生日期、时间、时区或经纬度");
  // Preserve explicit DMS seconds for the original endpoint. Numeric profile
  // coordinates are converted by the shared request bridge to its minute rule.
  const result: Record<string, any> = { ...birth,
    lat: input.lat ?? input.latitude, lon: input.lon ?? input.longitude,
    latitude: input.latitude ?? input.lat, longitude: input.longitude ?? input.lon };
  for (const key of ["gender", "hsys", "zodiacal", "siderealAyanamsa", "userAyanT0", "userAyanDeg",
    "ayanamsa", "westNodeType", "guolaoNodeType", "topocentricMoon", "southchart",
    "termsVariant", "triplicity", "lotReversal", "sectBuffer", "lotsDocReverse"]) {
    if (input[key] !== undefined) result[key] = input[key];
  }
  // The birth date already carries the era; do not inherit a contradictory flag.
  return result;
}

export function UranianDialPanel({ natal, params, loading, error, active = true, desktopFill = false }: {
  natal: any; quant: any; params: Record<string, any>; loading: boolean; error: string; active?: boolean; desktopFill?: boolean;
}) {
  const [display, setDisplay] = useState<any>(() => getStoredUranianDisplay());
  const [readout, setReadout] = useState<{ key: string; rows: Readout[] }>({ key: "", rows: [] });
  const [saArc, setSaArc] = useState(0);
  // Empty means "now" in the chart's zone, not an invalid or frozen time.
  const [transitTime, setTransitTime] = useState("");
  const [transit, setTransit] = useState<Load | null>(null);
  const [transitLocation, setTransitLocation] = useState(() => ({ key: JSON.stringify(params || {}), lat: "", lon: "" }));
  const [quantLoad, setQuantLoad] = useState<QuantLoad | null>(null);
  const [progressedTime, setProgressedTime] = useState("");
  const [progressed, setProgressed] = useState<Load | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [schoolComparisonOpen, setSchoolComparisonOpen] = useState(false);
  const [dialExpanded, setDialExpanded] = useState(false);
  const dialFrame = useRef<HTMLDivElement>(null);
  const [directionSort, setDirectionSort] = useState<DirectionSort>({ column: "age", ascending: true });
  const [declinationSort, setDeclinationSort] = useState<"none" | "ascending" | "descending">("none");
  const [peopleError, setPeopleError] = useState("");
  const [synLoads, setSynLoads] = useState<Record<string, SynLoad>>({});
  const [activeTab, setActiveTab] = useState<"reading" | "midpoint" | "solararc" | "contact" | "rectify" | "tnp">(
    ["reading", "midpoint", "solararc", "contact", "rectify", "tnp"].includes(display.activeRightTab) ? display.activeRightTab : "reading");
  // Reference tabs keep visited cards mounted, preserving their inputs and scroll.
  const [visitedTabs, setVisitedTabs] = useState(() => new Set([activeTab]));
  const readingTabsId = useId();
  const openPanels: string[] = Array.isArray(display.openPanels) ? display.openPanels : [];
  const openPanelsRef = useRef(openPanels);
  openPanelsRef.current = openPanels;
  const paramsKey = JSON.stringify(params || {});
  const location = transitLocation.key === paramsKey ? transitLocation : { key: paramsKey, lat: "", lon: "" };
  // A location override belongs to the current birth chart only.
  useEffect(() => {
    setTransitLocation(old => old.key === paramsKey ? old : { key: paramsKey, lat: "", lon: "" });
  }, [paramsKey]);
  const radix = useMemo(() => buildVerifiedAstroRadix(natal, params), [natal, paramsKey]);
  const base = Number(display.dialBase) || 90;
  const school = display.school || "classic";
  const personal = useMemo(() => personalSetForSchool(school), [school]);
  const selectedIds: string[] = Array.isArray(display.synastryPeople) ? display.synastryPeople.slice(0, 4) : [];
  const selectionKey = JSON.stringify(selectedIds);
  const baseOptions = germanyMidpointRequestParams(display, null);
  const optionsKey = JSON.stringify(baseOptions);
  const synKey = JSON.stringify([paramsKey, selectionKey, optionsKey]);
  const currentSyn = (id: string) => synLoads[id]?.key === synKey ? synLoads[id] : null;
  let ownParams: Record<string, any> | null = null;
  try { ownParams = partnerParams({ params }); } catch { /* no valid current-person candidate */ }
  const firstId = selectedIds[0];
  const firstPerson = firstId === "cur" && ownParams
    ? { params: ownParams } : firstId ? currentSyn(firstId) : null;
  const midpointOptions = germanyMidpointRequestParams(display, display.showDavison ? firstPerson?.params : null);
  const quantOptionsKey = JSON.stringify(midpointOptions);
  const quantKey = JSON.stringify([paramsKey, quantOptionsKey]);
  const quantInput = germanyChartParams(params);
  const hasQuantInput = [quantInput.date, quantInput.time, quantInput.zone,
    quantInput.lat ?? quantInput.latitude, quantInput.lon ?? quantInput.longitude]
    .every(value => value !== undefined && value !== null && String(value).trim() !== "");
  const missingQuantInput = "没有可用的本命星体位置。请先补全出生日期、时间、时区和经纬度。";
  // The incoming Germany result has no reliable request provenance. Only a
  // result requested for the current birth and live dial options is usable.
  const currentQuant = quantLoad?.key === quantKey ? quantLoad.result : undefined;
  const currentQuantError = quantLoad?.key === quantKey ? quantLoad.error : "";
  const currentDavisonError = quantLoad?.key === quantKey ? quantLoad.davisonError : "";
  const usableDavison = Array.isArray(currentQuant?.davison?.points) ? currentQuant.davison : null;
  const currentQuantWarning = currentQuant ? tnpWarning(currentQuant.tnp, school) : "";
  const natalPoints = useMemo(() => {
    const data = currentQuant;
    const all = pointsFrom(natal, Array.isArray(data?.tnp) ? data.tnp : [], true);
    if (display.showEastPoint && validLon(data?.houseFrames?.eastPoint))
      all.push({ id: "EastPoint", lon: data.houseFrames.eastPoint });
    if (display.showVertex && validLon(data?.houseFrames?.vertex))
      all.push({ id: "Vertex", lon: data.houseFrames.vertex });
    return display.showTnp && school !== "cosmo" ? all : all.filter(p => !TNP_IDS.has(p.id));
  }, [natal, currentQuant, display.showTnp, display.showEastPoint, display.showVertex, school]);
  const ready = natalPoints.some(p => BODY_IDS.has(p.id));
  // Tag each readout with the active options, so a previous pointer result is
  // never shown for a new request while available rings remain readable.
  const onCursorChange = useCallback((rows: Readout[]) => setReadout({ key: quantKey, rows }), [quantKey]);
  const visibleReadout = ready && readout.key === quantKey ? readout.rows : [];
  const requestKey = JSON.stringify([paramsKey, transitTime, optionsKey, location.lat, location.lon]);
  const currentTransit = display.showTransit && transit?.key === requestKey ? transit : null;
  const progressedKey = JSON.stringify([paramsKey, progressedTime]);
  const currentProgressed = display.showProgressed && (!loading || radix.hasBirth) && progressed?.key === progressedKey ? progressed : null;

  const save = useCallback((patch: Record<string, any>) => {
    setDisplay((old: any) => ({ ...old, ...patch }));
    saveUranianDisplay(patch);
  }, []);
  const setPanelOpen = (id: string, open: boolean) => {
    const current = openPanelsRef.current;
    if (current.includes(id) === open) return;
    const next = open ? [...current, id] : current.filter(panel => panel !== id);
    openPanelsRef.current = next;
    save({ openPanels: next });
  };

  useEffect(() => {
    if (!active) { setSchoolComparisonOpen(false); return; }
    let cancelled = false;
    archiveRepository.listLocal({ recordType: "chart" }).then(rows => {
      if (cancelled) return;
      const used: Record<string, number> = {};
      const list: Person[] = rows.filter(row => row.recordType === "chart" && row.chart)
        .map(row => {
          const base = row.name || "未命名";
          used[base] = (used[base] || 0) + 1;
          return { id: `lib:${row.id}`, label: used[base] === 1 ? base : `${base} ·${used[base]}`, source: "library" };
        });
      setPeople(list); setPeopleError("");
    }).catch(reason => { if (!cancelled) setPeopleError(reason instanceof Error ? reason.message : String(reason)); });
    return () => { cancelled = true; };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    for (const id of JSON.parse(selectionKey) as string[]) {
      if (id !== "cur" && !id.startsWith("lib:")) continue;
      setSynLoads(old => ({ ...old, [id]: { key: synKey } }));
      (async () => {
        let person = ownParams;
        if (id !== "cur") {
          const record = await archiveRepository.getLocal(id.slice(4));
          if (cancelled) return;
          if (!record || record.recordType !== "chart" || !record.chart) throw new Error("命盘库中找不到完整命盘");
          person = partnerParams(pairSourceChart(record.chart));
        }
        if (!person) throw new Error("当前盘缺少有效出生资料");
        if (!cancelled) setSynLoads(old => ({ ...old, [id]: { key: synKey, params: person! } }));
        const [chart, mp] = await Promise.all([
          calculateChartNative<any>({ kind: "astrology", name: "量化盘叠盘人", params: person, fullAstrology: true }),
          calculateChartNative<any>({ kind: "germany", name: "量化盘叠盘人中点", params: { ...germanyChartParams(person), ...JSON.parse(optionsKey) }, fullGermany: true }),
        ]);
        if (!validTnpRows(mp?.result?.tnp)) throw new Error("叠盘人中点结果缺少有效虚星");
        const points = pointsFrom(chart, mp.result.tnp, false);
        if (!points.some(p => BODY_IDS.has(p.id))) throw new Error("叠盘人没有返回星体位置");
        if (!cancelled) setSynLoads(old => ({ ...old, [id]: { key: synKey, points, params: person, warning: tnpWarning(mp.result.tnp, school) } }));
      })().catch(reason => {
        if (!cancelled) setSynLoads(old => ({ ...old, [id]: { ...(old[id]?.key === synKey ? old[id] : {}), key: synKey, error: reason instanceof Error ? reason.message : String(reason) } }));
      });
    }
    return () => { cancelled = true; };
  }, [active, synKey]);

  const changeSchool = (nextSchool: string) => {
    const p = presetForSchool(nextSchool);
    save({ school: nextSchool, showTnp: p.includeTnp, dialBase: p.dialBase,
      crossPointer: p.crossPointer, showHouseFrames: p.showHouseFrames,
      orb: p.orbMidpoint, orbPersonal: p.orbPersonal, extendedAxes: p.extendedAxes, strictFactors: !!p.strictFactors,
      dialStyle: p.cosmogramDefault ? "cosmogram" : display.dialStyle === "cosmogram" ? "folded" : display.dialStyle });
    persistGephemDisp({ base: p.ephemBase });
    window.dispatchEvent(new CustomEvent("horosa-uranian-ephembase", { detail: { base: p.ephemBase } }));
  };

  useEffect(() => {
    let cancelled = false;
    if (!active || !hasQuantInput) return;
    const values = { ...germanyChartParams(params), ...JSON.parse(quantOptionsKey) };
    delete values.cityName; delete values.place; delete values.birth;
    setQuantLoad({ key: quantKey });
    Promise.resolve().then(() => calculateChartNative<any>({ kind: "germany", name: "量化盘", params: values, fullGermany: true, allowPartialDavison: !!values.davison }))
      .then(response => {
        const result = response?.result;
        const decl = result?.declination;
        if (!Array.isArray(result?.midpoints) || !validTnpRows(result?.tnp) ||
            (values.declination && (!decl || !decl.decls || typeof decl.decls !== "object" || Array.isArray(decl.decls) ||
              !Object.values(decl.decls).every(validLon) || !Array.isArray(decl.parallel) ||
              !Array.isArray(decl.contraParallel) || !decl.parallel.every(validDeclinationContact) ||
              !decl.contraParallel.every(validDeclinationContact))))
          throw new Error("结果缺少或包含无效的中点、虚星或赤纬接触");
        const davisonError = values.davison && !Array.isArray(result?.davison?.points)
          ? (typeof result?.davisonError === "string" && result.davisonError || "没有返回戴维森盘") : undefined;
        if (!cancelled) setQuantLoad({ key: quantKey, result, davisonError });
      }).catch(reason => {
        if (!cancelled) setQuantLoad({ key: quantKey, error: reason instanceof Error ? reason.message : String(reason) });
      });
    return () => { cancelled = true; };
  }, [active, quantKey]);

  useEffect(() => {
    if (!active || !display.showTransit) return;
    let cancelled = false;
    let target: string;
    try { target = transitTime || currentInput(String(params.zone || "")); }
    catch (reason) {
      setTransit({ key: requestKey, error: reason instanceof Error ? reason.message : String(reason) });
      return;
    }
    const [date, rawTime] = target.split("T");
    if (!date || !rawTime) return;
    const time = rawTime.length === 5 ? `${rawTime}:00` : rawTime;
    const nextParams: Record<string, any> = { ...params, date, time };
    if (location.lat !== "" && location.lon !== "") {
      const lat = Number(location.lat), lon = Number(location.lon);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        Object.assign(nextParams, { latitude: lat, longitude: lon,
          lat: transitCoordinate(lat, true), lon: transitCoordinate(lon, false), gpsLat: lat, gpsLon: lon });
      }
    }
    delete nextParams.cityName;
    delete nextParams.place;
    setTransit({ key: requestKey, target });
    Promise.all([
      calculateChartNative<any>({ kind: "astrology", name: "量化盘行运", params: nextParams, fullAstrology: true }),
      calculateChartNative<any>({ kind: "germany", name: "量化盘行运中点", params: { ...germanyChartParams(nextParams), ...JSON.parse(optionsKey) }, fullGermany: true }),
    ]).then(([chart, mp]) => {
      if (!validTnpRows(mp?.result?.tnp)) throw new Error("行运中点结果缺少有效虚星");
      const pts = pointsFrom(chart, mp.result.tnp, false);
      if (!pts.some(p => BODY_IDS.has(p.id))) throw new Error("行运没有返回星体位置");
      if (!cancelled) setTransit({ key: requestKey, target, points: pts, warning: tnpWarning(mp.result.tnp, school) });
    }).catch(reason => {
      if (!cancelled) setTransit({ key: requestKey, target, error: reason instanceof Error ? reason.message : String(reason) });
    });
    return () => { cancelled = true; };
  }, [active, display.showTransit, transitTime, requestKey]);

  useEffect(() => {
    if (!active || !display.showProgressed) return;
    let cancelled = false;
    let target: string;
    try { target = progressedTime || currentInput(String(params.zone || "")); }
    catch (reason) {
      setProgressed({ key: progressedKey, error: reason instanceof Error ? reason.message : String(reason) });
      return;
    }
    const [targetDate, rawTime] = target.split("T");
    if (!targetDate || !rawTime) return;
    if (!radix.hasBirth) {
      if (loading) return;
      setProgressed({ key: progressedKey, error: radix.reason || "缺少完整出生资料" });
      return;
    }
    const targetTime = rawTime.length === 5 ? `${rawTime}:00` : rawTime;
    setProgressed({ key: progressedKey, target });
    invokeAstroPredictiveNative<any>("astro_predictive_native", {
      method: "progressions", params: { ...radix.params, targetDate, targetTime, orb: 1.5 },
    }).then(result => {
      const secondary = result?.methods?.find((item: any) => item.method === "secondary");
      const positions = secondary?.positions;
      if (!Array.isArray(positions)) throw new Error("次限推运结果缺少位置");
      const points = positions.filter((p: any) => p && typeof p.id === "string" && validLon(p.lon))
        .map((p: any) => ({ id: p.id, lon: ((p.lon % 360) + 360) % 360,
          speed: validLon(p.lonspeed) ? p.lonspeed : null }));
      if (!points.length) throw new Error("次限推运结果没有可用位置");
      const progressedDate = typeof secondary?.progressedDate?.date === "string" ? secondary.progressedDate.date : undefined;
      if (!cancelled) setProgressed({ key: progressedKey, target, progressedDate, points });
    }).catch(reason => {
      if (!cancelled) setProgressed({ key: progressedKey, target, error: reason instanceof Error ? reason.message : String(reason) });
    });
    return () => { cancelled = true; };
  }, [active, display.showProgressed, progressedTime, progressedKey, radix, loading]);

  const personLabels = useMemo(() => Object.fromEntries(people.map(person => [person.id, person.label])), [people]);
  const synPeople = selectedIds.map((id, index) => {
    const loaded = currentSyn(id);
    const points = loaded?.points && (display.showTnp && school !== "cosmo"
      ? loaded.points : loaded.points.filter(p => !TNP_IDS.has(p.id)));
    return { id, index, label: id === "cur" ? "当前盘（当前）" : personLabels[id] || id, load: loaded, points };
  });
  const firstSynReady = Boolean(synPeople[0]?.points?.length);
  const rings = useMemo<Ring[]>(() => {
    const next: Ring[] = [{ key: "natal", label: "本命", points: natalPoints }];
    if (display.showTransit && currentTransit?.points) {
      next.push({ key: "transit", label: "行运", points: display.showTnp && school !== "cosmo"
        ? currentTransit.points : currentTransit.points.filter(p => !TNP_IDS.has(p.id)) });
    }
    if (display.showProgressed && currentProgressed?.points)
      next.push({ key: "progressed", label: "次限推运", points: currentProgressed.points });
    if (display.showSolarArc) next.push({ key: "solararc", label: "太阳弧", points: natalPoints });
    synPeople.forEach(person => {
      if (person.points?.length) next.push({ key: `syn${person.index}`, label: person.label, points: person.points, synastry: true });
    });
    const first = synPeople[0];
    if (display.showComposite && first?.points?.length) {
      const points = compositeChart(natalPoints, first.points) as Point[];
      if (points.length) next.push({ key: "composite", label: "组合盘", points });
    }
    if (display.showDavison && firstPerson?.params && usableDavison) {
      const davison = usableDavison;
      const angleRows = Object.entries(davison.angles || {}).map(([id, lon]) => ({ id, lon }));
      const points = pointsFrom({ chart: { objects: [...(davison.points || []), ...angleRows] } }, davison.points || [], true);
      const filtered = display.showTnp && school !== "cosmo" ? points : points.filter(p => !TNP_IDS.has(p.id));
      if (filtered.length) next.push({ key: "davison", label: "戴维森", points: filtered });
    }
    return next;
  }, [natalPoints, display.showTransit, display.showProgressed, display.showSolarArc, display.showTnp,
    display.showComposite, display.showDavison, currentTransit, currentProgressed, school, synKey, synLoads, personLabels, currentQuant]);

  const tree = useMemo(() => display.showPicture ? midpointTree(natalPoints, base, display.orb,
    { personal, onlyPersonal: display.onlyPersonal, orbPersonal: display.orbPersonal }) : {},
  [natalPoints, base, display.showPicture, display.orb, display.onlyPersonal, display.orbPersonal, personal]);
  const hubIds = useMemo(() => new Set<string>(display.showPicture
    ? midpointHubs(natalPoints, base, display.orb, { personal, onlyPersonal: display.onlyPersonal, orbPersonal: display.orbPersonal })
      .slice(0, 3).map((hub: { id: string }) => hub.id) : []),
  [natalPoints, base, display.showPicture, display.orb, display.onlyPersonal, display.orbPersonal, personal]);
  const scans = useMemo(() => ({ personal, uranian: TNP_IDS, orbPersonal: display.orbPersonal }), [personal, display.orbPersonal]);
  const focus = natalPoints.some(point => point.id === display.focusFactor) ? display.focusFactor : "";
  const selectedFocus = !ready && display.focusFactor ? display.focusFactor : focus;
  const formulaResult = useMemo(() => activeTab === "midpoint" && display.formula && ready
    ? solveFormula(display.formula, natalPoints, base, display.orb, { focus }) : null,
  [activeTab, display.formula, natalPoints, base, display.orb, focus, ready]);
  const mids = useMemo(() => display.showMidpointList && activeTab === "midpoint"
    ? midpointList(natalPoints, base, scans) : [], [natalPoints, base, scans, display.showMidpointList, activeTab]);
  // Match the reference: elevate the Sun/Moon and Asc/MC pairs before the
  // display limit, retaining the computed order within each group.
  const orderedMids = useMemo(() => [
    ...mids.filter(isImportantMidpoint), ...mids.filter((row: { a: string; b: string }) => !isImportantMidpoint(row)),
  ], [mids]);
  const pictures = useMemo(() => {
    if (!display.showPlanetPicture || activeTab !== "midpoint") return [];
    const rows = planetaryPictures(natalPoints, base, display.orb, { ...scans, limit: focus ? 100000 : 40 });
    return focus ? rows.filter((p: any) => [p.a, p.b, p.c, p.d].includes(focus)).slice(0, 40) : rows;
  }, [natalPoints, base, display.orb, scans, display.showPlanetPicture, activeTab, focus]);
  const mirrors = useMemo(() => display.showAntiscia && activeTab === "midpoint"
    ? spiegelContacts(natalPoints, base, display.orb, { ...scans, extendedAxes: display.extendedAxes }) : [],
  [natalPoints, base, display.orb, scans, display.showAntiscia, display.extendedAxes, activeTab]);
  const directions = useMemo(() => display.showDiffList && activeTab === "solararc"
    ? solarArcDirections(natalPoints, base, { saKey: display.saKey, targetAge: display.diffTargetAge, win: 1, maxAge: 120 }) : [],
  [natalPoints, base, display.showDiffList, display.saKey, display.diffTargetAge, activeTab]);
  const sortedDirections = useMemo(() => [...directions].sort((a: DirectionRow, b: DirectionRow) =>
    (a[directionSort.column] - b[directionSort.column]) * (directionSort.ascending ? 1 : -1)), [directions, directionSort]);
  const sortDirectionsBy = (column: DirectionSort["column"]) => setDirectionSort(current => ({
    column, ascending: current.column === column ? !current.ascending : true,
  }));
  const declination = useMemo(() => {
    const value = currentQuant?.declination;
    const values = value?.decls;
    if (!values || typeof values !== "object" || !Array.isArray(value.parallel) || !Array.isArray(value.contraParallel)) return null;
    const points = Object.entries(values).filter(([id, value]) => validLon(value) &&
      (school !== "cosmo" || !TNP_IDS.has(id))) as [string, number][];
    return { points, parallel: value.parallel as DeclinationContact[], contra: value.contraParallel as DeclinationContact[] };
  }, [currentQuant, school]);
  const sortedDeclinations = useMemo(() => {
    if (!declination) return [];
    if (declinationSort === "none") return declination.points;
    const direction = declinationSort === "ascending" ? 1 : -1;
    return [...declination.points].sort((a, b) => (a[1] - b[1]) * direction);
  }, [declination, declinationSort]);
  const synContacts = activeTab === "contact" ? synPeople.filter(person => person.points?.length).map(person => ({
    ...person, rows: crossContacts(natalPoints, person.points, base, display.orb) as Array<{ a1: string; a2: string | null; b: string; sep: number }>,
  })) : [];

  const Dial = display.dialStyle === "cosmogram" ? UranianCosmogram :
    display.dialStyle === "modulus" ? UranianModulusDial : UranianDial;
  const switchItem = (label: string, key: string, disabled = false) =>
    <XQSwitch key={key} size="sm" label={label} checked={!!display[key]} disabled={disabled}
      onChange={value => {
        const panel = key === "showDiffList" ? "diff" : key === "showDeclination" ? "parallel" : "";
        if (value && panel && !openPanelsRef.current.includes(panel)) {
          const next = [...openPanelsRef.current, panel];
          openPanelsRef.current = next;
          save({ [key]: value, openPanels: next });
        } else save({ [key]: value });
      }} />;
  const birthDate = String(radix.params.date || "—").replaceAll("/", "-");
  const birthTime = String(radix.params.time || "—").slice(0, 5);
  let nowText = "—";
  try { nowText = currentInput(String(params.zone || "")).replace("T", " "); } catch { /* error appears if a layer is requested */ }
  const layerMoment = (chosen: string, loaded?: Load | null) => chosen
    ? chosen.replace("T", " ") : `此刻 ${(loaded?.target || "").replace("T", " ") || nowText}`;
  const saKeyLabel = display.saKey === "oneDeg" ? "1°/年" : display.saKey === "cardan" ? "59′12″" : "均日弧";
  const currentAge = currentAgeForRadix(radix);
  const directionLabels: Record<string, string> = { full: "全", half: "半", double: "倍", aries: "白羊" };

  const settings = <aside data-workbench-settings="" className="uranian-settings" aria-label="量化盘设置">
      <XQSideSection title="流派" storageKey="germany.school" className="uranian-setting-section">
        <XQSelect ariaLabel="流派" value={school} onChange={changeSchool}
          options={SCHOOL_OPTIONS.map((s: any) => ({ value: String(s.value), label: s.label }))} />
        <small>选派套该派默认；下方控件可逐项覆盖。 <ShadcnButton unstyled type="button" className="uranian-school-compare-link" onClick={() => setSchoolComparisonOpen(true)}>流派对照</ShadcnButton></small>
      </XQSideSection>
      <XQSideSection title="盘式与盘基" storageKey="germany.dial" className="uranian-setting-section">
        <XQSegmentedControl ariaLabel="盘式" className="uranian-segment uranian-dial-style" value={display.dialStyle}
          options={[{ value: "folded", label: "折叠盘" }, { value: "modulus", label: "模数盘" }, { value: "cosmogram", label: "宇宙图" }]}
          onChange={value => { setReadout({ key: quantKey, rows: [] }); save({ dialStyle: value, cosmogram: value === "cosmogram" }); }} />
        <XQSelect label="盘基（模数）" value={base} onChange={value => save({ dialBase: value })}
          options={BASES.map(b => ({ value: b, label: `${baseLabel(b)} 盘` }))} />
        <div className="uranian-segment">{[90, 45, 22.5].map(b => <ShadcnButton unstyled key={b} type="button"
          aria-pressed={base === b} onClick={() => save({ dialBase: b })}>{baseLabel(b)}</ShadcnButton>)}</div>
      </XQSideSection>
      <XQSideSection title="叠盘层（除本命外可拖动）" storageKey="germany.layers" className="uranian-setting-section">
        <div className="uranian-layer"><div><b>● 本命 · 锁定</b><small>出生 {birthDate} {birthTime}</small></div><small>内圈</small></div>
        <XQSwitch className="uranian-layer-row" size="sm" label="行运" subtitle={layerMoment(transitTime, currentTransit)}
          checked={!!display.showTransit} onChange={value => save({ showTransit: value })} />
        <XQSwitch className="uranian-layer-row" size="sm" label="太阳弧"
          subtitle={`弧 ${saArc.toFixed(1)}° → 约 ${(saArc / (SA_RATE[display.saKey] || SA_RATE.naibod)).toFixed(1)} 岁（${saKeyLabel}）`}
          checked={!!display.showSolarArc} onChange={value => save({ showSolarArc: value })} />
        <XQSwitch className="uranian-layer-row" size="sm" label="次限推运"
          subtitle={`推至 ${layerMoment(progressedTime, currentProgressed)}${currentProgressed?.progressedDate ? ` · 推运日 ${currentProgressed.progressedDate}` : ""}（一天 = 一年）`}
          checked={!!display.showProgressed} onChange={value => save({ showProgressed: value })} />
        <XQSwitch className="uranian-layer-row" size="sm" label="组合盘"
          subtitle={firstSynReady ? "与第一位叠盘人逐因子取中点 · 关系本身之盘" : "需先选「合盘叠加」对象"}
          checked={!!display.showComposite} disabled={!firstSynReady} onChange={value => save({ showComposite: value })} />
        <XQSwitch className="uranian-layer-row" size="sm" label="戴维森"
          subtitle={firstSynReady ? "时空中点真实起盘 · 真实行星位置" : "需先选「合盘叠加」对象"}
          checked={!!display.showDavison} disabled={!firstSynReady && !display.showDavison} onChange={value => save({ showDavison: value })} />
        {display.showTransit && <>
          <div className="uranian-moment-control"><span>行运时刻</span><LayerMomentInput label="行运时刻" value={transitTime} zone={params.zone} onChange={setTransitTime} /></div>
          <small>地点（空=同本命）</small>
          <div className="uranian-transit-location">
            <ShadcnInput unstyled type="number" step="0.001" aria-label="行运纬度" placeholder={String(params.latitude ?? params.lat ?? "纬度")}
              value={location.lat} onChange={e => setTransitLocation({ ...location, lat: e.target.value })} />
            <ShadcnInput unstyled type="number" step="0.001" aria-label="行运经度" placeholder={String(params.longitude ?? params.lon ?? "经度")}
              value={location.lon} onChange={e => setTransitLocation({ ...location, lon: e.target.value })} />
          </div>
        </>}
        {display.showTransit && currentTransit?.warning && <p role="status">行运{currentTransit.warning}</p>}
        {display.showTransit && currentTransit?.error && <p role="alert">行运计算失败：{currentTransit.error}</p>}
        {display.showTransit && !currentTransit?.points && !currentTransit?.error && <p role="status">正在计算行运…</p>}
        {display.showProgressed && <div className="uranian-moment-control"><span>推运目标时刻</span><LayerMomentInput label="推运目标时刻" value={progressedTime} zone={params.zone} onChange={setProgressedTime} /></div>}
        {display.showProgressed && currentProgressed?.error && <p role="alert">次限推运计算失败：{currentProgressed.error}</p>}
        {display.showProgressed && !currentProgressed?.points && !currentProgressed?.error && <p role="status">正在计算次限推运…</p>}
        {display.showSolarArc && <XQSelect label="太阳弧换算" value={display.saKey} onChange={value => save({ saKey: value })}
          options={[{ value: "naibod", label: "均日弧" }, { value: "cardan", label: "59′12″" }, { value: "oneDeg", label: "1°/年" }]} />}
        <UranianPeopleSelect selected={selectedIds} onChange={ids => save({ synastryPeople: ids.slice(0, 4) })}
          options={[...(ownParams ? [{ id: "cur", label: "当前盘", group: "当前盘" as const }] : []),
            ...people.map(person => ({ id: person.id, label: person.label, group: "命盘库" as const }))]} />
        {peopleError && <p role="alert">命盘库读取失败：{peopleError}</p>}
        {synPeople.map(person => person.load?.warning && <p role="status" key={`warning:${person.id}`}>{person.label}{person.load.warning}</p>)}
        {synPeople.map(person => person.load?.error ? <p role="alert" key={person.id}>{person.label}：{person.load.error}</p> :
          !person.points?.length ? <p role="status" key={person.id}>正在计算 {person.label}…</p> : null)}
        {display.showDavison && firstPerson?.params && Array.isArray(usableDavison?.errors) && usableDavison.errors.length > 0 &&
          <p role="status">戴维森盘部分数据未返回（{usableDavison.errors.length} 项）</p>}
        {display.showDavison && firstPerson?.params && usableDavison && !usableDavison.points.length &&
          <p role="status">戴维森盘没有返回星体位置。</p>}
        {display.showDavison && firstId && firstPerson?.params && !usableDavison &&
          <p role={currentDavisonError || currentQuantError ? "alert" : "status"}>{currentDavisonError || currentQuantError
            ? `戴维森计算失败：${currentDavisonError || currentQuantError}` : "正在计算戴维森盘…"}</p>}
      </XQSideSection>
      <XQSideSection title="显示与读数" storageKey="germany.display" className="uranian-setting-section">
        {switchItem("TNP 虚星", "showTnp", school === "cosmo")}
        {switchItem("中点树扫描", "showPicture")}
        {switchItem("仅含个人点", "onlyPersonal")}
        {switchItem("行星图解算 A+B−C=D", "showPlanetPicture")}
        {switchItem("中点列表", "showMidpointList")}
        {switchItem("映点 Spiegelpunkt", "showAntiscia")}
        {switchItem("和点读数 A+B", "showSumPoints")}
        {switchItem("差距读数 A∠B", "showArcOpenings")}
        {switchItem("差值表 太阳弧到期", "showDiffList")}
        {switchItem("十字指针 22.5°", "crossPointer")}
        {switchItem("六宫框", "showHouseFrames")}
        {switchItem("赤纬接触 平行/反平行", "showDeclination")}
        {switchItem("严格因子集 剔黑月/紫气", "strictFactors")}
        {switchItem("东点 赤道上升", "showEastPoint")}
        {switchItem("宿命点 Vertex", "showVertex")}
        {switchItem("扩展映点轴", "extendedAxes")}
        <div>容许度 {display.orb}°<Slider thumbLabel="容许度" min={0.5} max={3} step={0.5}
          value={display.orb} onValueChange={value => save({ orb: value })} /></div>
        <div>个人点容许度 {display.orbPersonal}°<Slider thumbLabel="个人点容许度" min={0.5} max={6} step={0.5}
          value={display.orbPersonal} onValueChange={value => save({ orbPersonal: value })} /></div>
      </XQSideSection>
    </aside>;
  const stage = <WorkbenchCanvas fit="flow" className="uranian-wheel">
      {ready && currentQuantWarning && <p role="status">量化盘{currentQuantWarning}</p>}
      {ready && !currentQuant && <p role={currentQuantError ? "alert" : "status"}>{currentQuantError ?
        `量化盘计算失败：${currentQuantError}` : !hasQuantInput ? "请先补全出生日期、时间、时区和经纬度。" : "正在计算量化盘…"}</p>}
      {!ready ? <p role={error || currentQuantError ? "alert" : "status"}>{error ? `本命盘计算失败：${error}` :
        loading ? "正在计算本命盘…" : !hasQuantInput ? missingQuantInput : currentQuantError ? `量化盘计算失败：${currentQuantError}` :
        !currentQuant ? "正在计算量化盘…" : "没有可用的本命星体位置。"}</p> :
        <div className="uranian-dial-stage">
          <div className="uranian-dial-mobile-tools" aria-label="盘面查看">
            <ShadcnButton unstyled type="button" onClick={() => setDialExpanded(value => !value)}>{dialExpanded ? "恢复全盘" : "放大盘面"}</ShadcnButton>
            {dialExpanded && <>
              <ShadcnButton unstyled type="button" onClick={() => dialFrame.current?.scrollBy({ left: -180 })}>向左查看</ShadcnButton>
              <ShadcnButton unstyled type="button" onClick={() => dialFrame.current?.scrollBy({ left: 180 })}>向右查看</ShadcnButton>
            </>}
          </div>
          <WorkbenchCanvas fit="square" className="uranian-dial-canvas">
          <div ref={dialFrame} className="uranian-dial-frame" data-expanded={dialExpanded || undefined}
            role="region" aria-label={dialExpanded ? "放大的中点盘，可左右查看" : "中点盘"} tabIndex={dialExpanded ? 0 : undefined}>
            <div className="uranian-dial-size">
              <Dial rings={rings} base={base} orb={display.orb} showTnp={display.showTnp && school !== "cosmo"}
                size={600} onCursorChange={onCursorChange} onSaArc={setSaArc} personal={personal}
                onlyPersonal={display.onlyPersonal} orbPersonal={display.orbPersonal} showAntiscia={display.showAntiscia}
                crossPointer={display.crossPointer} showHouseFrames={display.showHouseFrames}
                showSumPoints={display.showSumPoints} showArcOpenings={display.showArcOpenings} />
            </div>
          </div>
          </WorkbenchCanvas>
        </div>}
    </WorkbenchCanvas>;
  const details = <aside className="uranian-readings" aria-label="量化盘读数">
      <div className="uranian-reading-tabs">
        <TabNavigation aria-label="量化盘读数页签" value={activeTab} onValueChange={id => {
          setVisitedTabs(old => new Set([...old, id])); setActiveTab(id); save({ activeRightTab: id });
        }} items={([["reading", "读数"], ["midpoint", "中点"], ["solararc", "太阳弧"], ["contact", "接触"], ["rectify", "校时"], ["tnp", "虚星"]] as const)
          .map(([value, label]) => ({ value, label, id: `${readingTabsId}-tab-${value}`, controlsId: `${readingTabsId}-panel-${value}` }))} />
      </div>
      <div id={`${readingTabsId}-panel-reading`} role="tabpanel" aria-labelledby={`${readingTabsId}-tab-reading`} hidden={activeTab !== "reading"}>{visitedTabs.has("reading") && <>
        <UranianReadingCard id="readout" openPanels={openPanels} onOpen={setPanelOpen} summary={<>指针读数 <small>{visibleReadout.length}</small></>}>
          {visibleReadout.length ? visibleReadout.slice(0, 60).map((h, i) => <div key={i}
            title={h.kind === "body" ? composeShort(h.id) : composeShort(h.a, h.b)}>
            {rings.length > 1 && `[${h.ring}] `}{h.cross && "[十字] "}轴 = {h.kind === "body" ? name(h.id) :
              `${name(h.a)} ${h.kind === "sum" ? "+" : h.kind === "arc" ? "∠" : "/"} ${name(h.b)}`} · {h.sep.toFixed(2)}°
          </div>) : <small>拖动行运、太阳弧环或红指针查看对齐的星体与中点。</small>}
        </UranianReadingCard>
        <UranianReadingCard id="tree" openPanels={openPanels} onOpen={setPanelOpen} summary="中点树">
          {Object.entries(tree).length ? Object.entries(tree).map(([id, rows]: [string, any], index) =>
            <UranianTreeBranch key={id} id={id} rows={rows} initiallyOpen={index < 3} hub={hubIds.has(id)} />)
            : <small>容许度内暂无中点结构。</small>}
        </UranianReadingCard>
      </>}</div>
      <div id={`${readingTabsId}-panel-midpoint`} role="tabpanel" aria-labelledby={`${readingTabsId}-tab-midpoint`} hidden={activeTab !== "midpoint"}>{visitedTabs.has("midpoint") && <>
        <UranianReadingCard id="formula" label="公式求解" openPanels={openPanels} onOpen={setPanelOpen}
          summary={<>公式求解 <small>{selectedFocus ? `聚焦 ${name(selectedFocus)}` : "敏感点"}{formulaResult?.ok ? ` · ${formulaResult.hits.length}` : ""}</small></>}>
          <ShadcnInput unstyled aria-label="敏感点公式" placeholder="如 日+月−火、日/月、上升+天顶−日、15°30′"
            maxLength={120} value={display.formula} onChange={event => save({ formula: event.target.value })} />
          <XQSelect label="聚焦因子" value={selectedFocus} disabled={!ready} onChange={value => save({ focusFactor: value })}
            options={[{ value: "", label: "不筛" },
              ...(!ready && selectedFocus && !natalPoints.some(point => point.id === selectedFocus)
                ? [{ value: selectedFocus, label: name(selectedFocus) }] : []),
              ...natalPoints.map(point => ({ value: point.id, label: name(point.id) }))]} />
          {!display.formula ? <small>写一个公式求敏感点；「/」= 中点，加减 = 和差；聚焦因子同时筛下方行星图。</small> :
            !ready ? <small role={error || currentQuantError ? "alert" : "status"}>{error ? `本命盘计算失败：${error}` :
              loading ? "正在等待本命盘…" : !hasQuantInput ? missingQuantInput : currentQuantError ? `量化盘计算失败：${currentQuantError}` :
              !currentQuant ? "正在计算量化盘…" : "没有可用的本命星体位置。"}</small> :
            !formulaResult?.ok ? <div role="alert">{formulaResult?.error}</div> : <>
              <div>敏感点 <b>{formulaResult.lon.toFixed(2)}°</b> <small>· 盘基 {baseLabel(base)} · 容许 {display.orb}°</small></div>
              {formulaResult.hits.length ? formulaResult.hits.map((hit: any, index: number) =>
                <div key={index}>{name(hit.a)}{hit.kind === "mid" && ` / ${name(hit.b)}`} · {hit.sep.toFixed(2)}°</div>) :
                <small>容许度内没有因子或中点落在敏感点上。</small>}
            </>}
        </UranianReadingCard>
        {display.showMidpointList && <UranianReadingCard id="list" openPanels={openPanels} onOpen={setPanelOpen} summary={<>中点列表 · {mids.length}</>}>{orderedMids.slice(0, 150).map((m: any, i: number) =>
          <div key={i} title={composeShort(m.a, m.b)}>{isImportantMidpoint(m) && <span aria-label="两大最重中点" title="两大最重中点"
            style={{ color: "var(--horosa-accent-strong, var(--horosa-accent))", marginRight: 3 }}>★</span>}{name(m.a)} / {name(m.b)} · {m.lon.toFixed(2)}°</div>)}</UranianReadingCard>}
        {display.showPlanetPicture && <UranianReadingCard id="pic" openPanels={openPanels} onOpen={setPanelOpen} summary={<>行星图 · {pictures.length}</>}>{pictures.map((p: any, i: number) =>
          <div key={i} title={composeShort(p.a, p.b, p.d)}>{name(p.a)} + {name(p.b)} − {name(p.c)} = {name(p.d)} · {p.sep.toFixed(2)}°</div>)}</UranianReadingCard>}
        {display.showAntiscia && <UranianReadingCard id="spiegel" openPanels={openPanels} onOpen={setPanelOpen} summary={<>映点接触 · {mirrors.length}</>}>{mirrors.map((p: any, i: number) =>
          <div key={i} title={composeShort(p.a, p.b)}>{name(p.a)} ↔ {name(p.b)} · {p.sep.toFixed(2)}°</div>)}</UranianReadingCard>}
        {!display.showMidpointList && !display.showPlanetPicture && !display.showAntiscia && <small>在参数中开启中点列表、行星图或映点。</small>}
      </>}</div>
      <div id={`${readingTabsId}-panel-solararc`} role="tabpanel" aria-labelledby={`${readingTabsId}-tab-solararc`} hidden={activeTab !== "solararc"}>{visitedTabs.has("solararc") && <>{display.showDiffList ? <UranianReadingCard id="diff" openPanels={openPanels} onOpen={setPanelOpen} summary={<>差值表 · {directions.length}</>}>
        <label>目标年龄 <ShadcnInput unstyled type="number" min="0" max="120" value={display.diffTargetAge}
          onChange={e => save({ diffTargetAge: Number(e.target.value) })} /></label>
        <ShadcnButton unstyled type="button" disabled={currentAge === null} onClick={() => {
          if (currentAge !== null) save({ diffTargetAge: currentAge });
        }}>按当前年龄填充{currentAge !== null ? `（${currentAge.toFixed(1)}）` : ""}</ShadcnButton>
        {sortedDirections.length ? <SharedTable density="compact" aria-label="太阳弧到期差值表"><thead><tr>
          <th scope="col">A</th><th scope="col">B</th>
          <th scope="col" aria-sort={directionSort.column === "arc" ? (directionSort.ascending ? "ascending" : "descending") : "none"}>
            <ShadcnButton unstyled type="button" aria-label="按弧度排序" onClick={() => sortDirectionsBy("arc")}>弧°</ShadcnButton></th>
          <th scope="col">档</th>
          <th scope="col" aria-sort={directionSort.column === "age" ? (directionSort.ascending ? "ascending" : "descending") : "none"}>
            <ShadcnButton unstyled type="button" aria-label="按到期年龄排序" onClick={() => sortDirectionsBy("age")}>到期(岁)</ShadcnButton></th>
          <th scope="col">到期</th>
        </tr></thead><tbody>{sortedDirections.map((p: DirectionRow, i: number) => <tr key={i}>
          <td>{name(p.a)}</td><td>{p.b ? name(p.b) : "—"}</td><td>{p.arc.toFixed(2)}</td>
          <td>{directionLabels[p.type] || p.type}{p.fold && <span aria-label="对侧折叠"> ′</span>}</td>
          <td>{p.age.toFixed(1)}</td><td><span aria-label={p.due ? "命中目标年龄" : "未命中目标年龄"}>{p.due ? "●" : "·"}</span></td>
        </tr>)}</tbody></SharedTable> : <small>暂无太阳弧到期项。</small>}
      </UranianReadingCard> : <small>在参数中开启差值表。</small>}</>}</div>
      <div id={`${readingTabsId}-panel-contact`} role="tabpanel" aria-labelledby={`${readingTabsId}-tab-contact`} hidden={activeTab !== "contact"}>{visitedTabs.has("contact") && <>
        {rings.length > 1 && <UranianReadingCard id="contact" openPanels={openPanels} onOpen={setPanelOpen} summary={<>合盘接触 · {synContacts.reduce((sum, item) => sum + item.rows.length, 0)}</>}>
          {synContacts.length ? synContacts.map(person => <div key={person.id}>
            <b>{person.label} · {person.rows.length} 接触</b>
            {person.rows.length ? person.rows.slice(0, 60).map((row, i) => <div key={i}
              title={row.a2 != null ? composeShort(row.a1, row.a2) : composeShort(row.a1)}>
              {row.a2 && [row.a1, row.a2].includes("Sun") && [row.a1, row.a2].includes("Moon") && "[日月轴] "}
              {name(row.a1)}{row.a2 && ` / ${name(row.a2)}`} ← {name(row.b)} · {row.sep.toFixed(2)}°
            </div>) : <small>容许度内暂无合盘接触。</small>}
          </div>) : <small>容许度内暂无合盘接触。</small>}
        </UranianReadingCard>}
        {display.showDeclination && <UranianReadingCard id="parallel" openPanels={openPanels} onOpen={setPanelOpen} summary="赤纬接触 · 平行/反平行">
        {!declination ? <small role={currentQuantError ? "alert" : "status"}>{currentQuantError ? `量化盘计算失败：${currentQuantError}` : currentQuant ? "未取到赤纬数据。" : "正在计算赤纬接触…"}</small> : <>
          {([["平行", "∥", declination.parallel], ["反平行", "⥮", declination.contra]] as const).map(([label, op, rows]) =>
            <div key={label}><b>{label} · {rows.length}</b>{rows.length ? rows.map((row, i) =>
              <div key={i}>{name(row.a)} {op} {name(row.b)} · {row.decA.toFixed(2)}° / {row.decB.toFixed(2)}° · 差 {row.delta.toFixed(2)}°</div>) : <div>容许度内暂无{label}。</div>}</div>)}
          <b>各点赤纬</b>{sortedDeclinations.length ? <SharedTable fitToPane density="compact" aria-label="各点赤纬"><thead><tr>
            <th scope="col">点</th><th scope="col" aria-sort={declinationSort}>
              <ShadcnButton unstyled type="button" aria-label="按赤纬排序" onClick={() => setDeclinationSort(current =>
                current === "none" ? "ascending" : current === "ascending" ? "descending" : "none")}>赤纬 <span aria-hidden="true">{declinationSort === "ascending" ? "↑" : declinationSort === "descending" ? "↓" : "↕"}</span></ShadcnButton>
            </th></tr></thead><tbody>{sortedDeclinations.map(([id, value]) => <tr key={id}>
              <td>{name(id)}</td><td>{value >= 0 ? "+" : ""}{value.toFixed(2)}°</td>
            </tr>)}</tbody></SharedTable> : <small>暂无赤纬。</small>}
        </>}
      </UranianReadingCard>}
      {!display.showDeclination && rings.length < 2 && <small>开启行运、太阳弧、合盘叠加或赤纬接触后查看。</small>}
      </>}</div>
      <div id={`${readingTabsId}-panel-rectify`} role="tabpanel" aria-labelledby={`${readingTabsId}-tab-rectify`} hidden={activeTab !== "rectify"}>{visitedTabs.has("rectify") && <><UranianRectifyPanel params={params} points={natalPoints} base={base} orb={display.orb}
        saKey={display.saKey} storedEvents={display.rectifyEvents} onEvents={events => save({ rectifyEvents: events })} name={name}
        openPanels={openPanels} onPanelOpen={setPanelOpen} /></>}</div>
      <div id={`${readingTabsId}-panel-tnp`} role="tabpanel" aria-labelledby={`${readingTabsId}-tab-tnp`} hidden={activeTab !== "tnp"}>{visitedTabs.has("tnp") && <><UranianReferencePanel openPanels={openPanels} onPanelOpen={setPanelOpen} /></>}</div>
    </aside>;
  return <>
    <ResponsiveWorkbench desktopColumns="standard" desktopFill={desktopFill} title="90°中点盘" className="uranian-workbench" active={active} preserveStage
      settings={settings} stage={stage} details={details} detailsLabel="读数" />
    <XQModal open={schoolComparisonOpen && active} onClose={() => setSchoolComparisonOpen(false)} width={620}
      title="四流派设置对照（随预设实值派生）" footer={null}>
      
        <SharedTable density="compact" containerProps={{"className":"uranian-school-table-scroll"}} className="uranian-school-table">
          <thead><tr><th scope="col">设置项</th>{SCHOOL_OPTIONS.map((option: any) => <th scope="col" key={option.value}>{option.label}</th>)}</tr></thead>
          <tbody>{schoolComparisonRows().map((row: any) => <tr key={row.k}>
            <th scope="row">{row.k}</th><td>{row.classic}</td><td>{row.pure}</td><td>{row.uranian}</td><td>{row.cosmo}</td>
          </tr>)}</tbody>
        </SharedTable>
      
      <p className="uranian-school-table-note">表值直接读自流派预设——选派即套用，之后参数可逐项覆盖；更详尽的方法说明见「帮助」。</p>
    </XQModal>
  </>;
}
