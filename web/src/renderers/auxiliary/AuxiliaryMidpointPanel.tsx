import { ResultFeedback } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FieldSelect, TabPanelGroup } from "../../components/shared";
import { StudioCommandBar, StudioModeSwitch } from "../../components/workbench/StudioCommandBar";
import { StudioProActions } from "../../components/workbench/StudioProActions";
import { StudioWorkspaceShell } from "../../components/workbench/StudioWorkspaceShell";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { useChartCrossHighlight } from "../../hooks/useChartCrossHighlight";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { useStudioPreferences } from "../../hooks/useStudioPreferences";
import { calculateChartNative } from "../../platform/tauriBridge";
import { AstroWheel } from "../astro/AstroWheel";
import { PLANET_ZH, getZodiacSign, splitReferenceDegree } from "../astro/astroConstants";
import { ZodiacGlyph } from "../astro/ZodiacGlyph";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astroSettings/astroOriginalSettingsOptions";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { shiftAstroCivilTime, type AstroCivilStep } from "../shared/civilTime";
import { MidpointTimeControls } from "./MidpointTimeControls";
import { astroSymbol } from "../astroClassical/AstroExtraCommon";
import { bodyMeaning, useAstroMeaningTooltip } from "../astro/AstroMeaningTooltip";
import { tnpGlyph } from "../germany/uranian/UranianGlyphs.jsx";
import { composeShort } from "../astroClassical/uranianMeanings.js";
import { useRelativeWheelSettings, toggleRelativeAspectLines } from "../relative/useRelativeWheelSettings";
import { getStoredUranianDisplay, saveUranianDisplay, URANIAN_DISPLAY_EVENT } from "../../ai/original/astro/UranianDialStyle";
import { germanyMidpointRequestParams, isDefaultGermanyRequest } from "../../ai/original/astro/UranianSchools";
import { buildMidpointPlainModel } from "./auxPlainInsights";
import { AuxiliaryPlainDeck } from "./AuxiliaryPlainDeck";
import { asRecord, type AstroRecord } from "../astro/astroTypes";
import { EGYPTIAN_TERMS } from "../astro/astroClassicalBridge";
import "./auxiliary-quant-workbench.css";

type Midpoint = { idA: string; idB: string; lon: number; sign: string; signlon: number };
type Contact = { idA: string; idB: string; aspect: number; delta: number };
type CoordMidpoint = { idA: string; idB: string; value: number };
type CoordContact = { id: string; idA: string; idB: string; aspect: number | string; delta: number };
type CoordMidpointBundle = { coord?: string; midpoints?: CoordMidpoint[]; contacts?: CoordContact[] };
type QuantMidpointPayload = AstroRecord & {
  midpoints?: Midpoint[];
  aspects?: Record<string, Contact[]>;
  coordMidpoints?: CoordMidpointBundle | null;
};
type NatalChartPayload = AstroRecord & {
  result?: { chart?: { objects?: AstroRecord[]; houses?: AstroRecord[] } };
};
type Fields = { date: string; time: string; zone: string; ad: number; hsys: number; zodiacal: number; siderealAyanamsa: string;
  southchart: number };
type Source = { natal: NatalChartPayload | null; quant: QuantMidpointPayload | null };
type UranianDisplayPrefs = AstroRecord & { mpCoord?: string };

const NAMES: Record<string, string> = {
  ...PLANET_ZH, "Purple Clouds": "紫气", Cupido: "丘比特", Hades: "哈迪斯", Zeus: "宙斯",
  Kronos: "克洛诺斯", Apollon: "阿波罗", Admetos: "阿德墨托斯", Vulcanus: "伏尔甘", Poseidon: "波塞冬",
};
const TARGETS = ["Asc", "MC", "Desc", "IC", "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
  "Uranus", "Neptune", "Pluto", "Chiron", "North Node", "South Node", "Dark Moon", "Purple Clouds", "Syzygy", "Pars Fortuna"];
const name = (id: string) => NAMES[id] || id;
type Glyph = (id: string) => ReactNode;
function PointPair({ row, glyph }: { row: { idA: string; idB: string }; glyph: Glyph }) {
  return <span className="quant-midpoint-pair" role="group" aria-label={`${name(row.idA)} / ${name(row.idB)}`}>
    {glyph(row.idA)}<span aria-hidden="true">/</span>{glyph(row.idB)}
  </span>;
}

function initialFields(params: AstroRecord): Fields {
  const p: AstroRecord = { ...asRecord(params.options), ...params };
  const zodiac = String(p.zodiacal ?? "0").toLowerCase();
  const rawDate = String(p.date ?? "").replace(/\//g, "-");
  const date = Number(p.ad) < 0 && rawDate && !rawDate.startsWith("-") ? `-${rawDate}` : rawDate;
  return { date, time: String(p.time ?? ""), zone: String(p.zone ?? ""), ad: date.startsWith("-") ? -1 : 1,
    hsys: Number.isFinite(Number(p.hsys)) ? Number(p.hsys) : 1,
    zodiacal: zodiac === "1" || zodiac === "sidereal" ? 1 : 0,
    siderealAyanamsa: String(p.siderealAyanamsa || "lahiri"),
    southchart: p.southchart === true || Number(p.southchart) === 1 ? 1 : 0 };
}

function midpointTerm(sign: string, degree: number): string {
  const entry = (EGYPTIAN_TERMS[sign] || []).find((row) => degree >= row[1] && degree < row[2]);
  return entry ? entry[0] : "";
}

function Midpoints({ rows, glyph }: { rows: Midpoint[]; glyph: Glyph }) {
  const groups: { sign: string; rows: Midpoint[] }[] = [];
  for (const row of rows) {
    if (!row || typeof row.idA !== "string" || typeof row.idB !== "string" ||
        !Number.isFinite(row.lon) || !Number.isFinite(row.signlon) || typeof row.sign !== "string") continue;
    let group = groups[groups.length - 1];
    if (!group || group.sign !== row.sign) { group = { sign: row.sign, rows: [] }; groups.push(group); }
    group.rows.push(row);
  }
  return <div className="quant-midpoint-list" aria-label="中点列表">
    {groups.length ? groups.map((group, index) => {
      const sign = getZodiacSign(group.sign);
      return <section key={`${group.sign}-${index}`}>
        <h3><ZodiacGlyph sign={group.sign} style={{ color: sign?.color }} /> <span>{sign?.zh || group.sign}</span> <small>{group.rows.length}</small></h3>
        {group.rows.map((row, i) => {
          const [degree, minute] = splitReferenceDegree(row.signlon);
          const term = midpointTerm(row.sign, row.signlon);
          return <div className="quant-midpoint-row" data-testid="quant-midpoint-row" title={composeShort(row.idA, row.idB)} key={`${row.idA}-${row.idB}-${i}`}>
            <PointPair row={row} glyph={glyph} /><span>{degree}° <ZodiacGlyph sign={row.sign} label={sign ? `${sign.zh}座` : undefined} /> {minute}′ {term && <small className="quant-midpoint-term">{glyph(term)} 界</small>}</span>
          </div>;
        })}
      </section>;
    }) : <ResultFeedback  status={<>没有可用的中点结果。</>} />}
  </div>;
}

function Contacts({ aspects, visible, glyph }: { aspects: Record<string, Contact[]>; visible: string[]; glyph: Glyph }) {
  const targets = TARGETS.filter(id => visible.includes(id) && Array.isArray(aspects[id]) && aspects[id].length);
  const aspectGlyph: Record<number, ReactNode> = { 0: astroSymbol("Asp0"), 90: astroSymbol("Asp90"), 180: astroSymbol("Asp180") };
  return <div className="quant-midpoint-list" aria-label="中点相位列表">
    <div className="quant-midpoint-row"><span>相位 ·（中点对）</span><span>误差°</span></div>
    {targets.length ? targets.map(id => <section key={id}>
      <h3>{glyph(id)} {name(id)} <small>{aspects[id].length}</small></h3>
      {aspects[id].filter(row => row && typeof row.idA === "string" && typeof row.idB === "string" &&
        Number.isFinite(row.aspect) && Number.isFinite(row.delta)).map((row, i) =>
        <div className="quant-midpoint-row" title={composeShort(row.idA, row.idB)} key={`${row.idA}-${row.idB}-${i}`}>
          <span><span className={row.aspect === 0 ? "quant-midpoint-aspect-conj" : "quant-midpoint-aspect-hard"}>{aspectGlyph[row.aspect] || `${row.aspect}°`}</span> （<PointPair row={row} glyph={glyph} />）</span>
          <span className={row.delta > 0.5 ? "quant-midpoint-weak" : row.delta <= 0.1 ? "quant-midpoint-tight" : ""}>{Math.round(row.delta * 1000) / 1000}°</span>
        </div>)}
    </section>) : <p>没有可用的中点相位。</p>}
  </div>;
}

function coordinateText(coord: "ra" | "decl", value: number) {
  const n = coord === "ra" ? ((value % 360) + 360) % 360 : Math.abs(value);
  const total = Math.round(n * 60);
  const text = `${Math.floor(total / 60)}°${String(total % 60).padStart(2, "0")}′`;
  return coord === "decl" ? `${value < 0 ? "南" : "北"} ${text}` : text;
}

function CoordinateMidpoints({ coord, rows, glyph }: { coord: "ra" | "decl"; rows: CoordMidpoint[]; glyph: Glyph }) {
  const groups = new Map<string, CoordMidpoint[]>();
  const sorted = rows.filter(r => r && typeof r.idA === "string" && typeof r.idB === "string" && Number.isFinite(r.value))
    .toSorted((a, b) => coord === "decl" ? Math.abs(a.value) - Math.abs(b.value) : a.value - b.value);
  for (const row of sorted) {
    const band = Math.min(11, Math.floor((((row.value % 360) + 360) % 360) / 30));
    const label = coord === "decl" ? (row.value < 0 ? "南赤纬" : "北赤纬") : `${band * 30}°–${band * 30 + 30}°`;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(row);
  }
  const keys = coord === "decl" ? ["北赤纬", "南赤纬"].filter(key => groups.has(key)) : [...groups.keys()];
  return <div className="quant-midpoint-list" aria-label="中点列表">
    <div className="quant-midpoint-row"><span>中点对（{coord === "ra" ? "赤经" : "赤纬"}）</span><span>{coord === "ra" ? "赤经" : "赤纬"}</span></div>
    {keys.length ? keys.map(label => <section key={label}><h3>{label} <small>{groups.get(label)!.length}</small></h3>
      {groups.get(label)!.map((row, i) => <div className="quant-midpoint-row" title={composeShort(row.idA, row.idB)} key={`${row.idA}-${row.idB}-${i}`}>
        <PointPair row={row} glyph={glyph} /><span>{coordinateText(coord, row.value)}</span></div>)}
    </section>) : <p>没有可列的中点。</p>}
  </div>;
}

function CoordinateContacts({ coord, rows, visible, glyph }: { coord: "ra" | "decl"; rows: CoordContact[]; visible: string[]; glyph: Glyph }) {
  const groups = new Map<string, CoordContact[]>();
  for (const row of rows) {
    if (!row || typeof row.id !== "string" || typeof row.idA !== "string" || typeof row.idB !== "string" || !Number.isFinite(row.delta)) continue;
    if (TARGETS.includes(row.id) && !visible.includes(row.id)) continue;
    if (!groups.has(row.id)) groups.set(row.id, []);
    groups.get(row.id)!.push(row);
  }
  const ids = [...TARGETS.filter(id => groups.has(id)), ...[...groups.keys()].filter(id => !TARGETS.includes(id))];
  const aspectGlyph: Record<string, ReactNode> = { "0": astroSymbol("Asp0"), "90": astroSymbol("Asp90"), "180": astroSymbol("Asp180"), parallel: "∥", contraParallel: "⥮" };
  return <div className="quant-midpoint-list" aria-label="中点相位列表">
    <div className="quant-midpoint-row"><span>{coord === "ra" ? "赤经" : "赤纬"}接触 ·（中点对）</span><span>误差°</span></div>
    {ids.length ? ids.map(id => <section key={id}><h3>{glyph(id)} {name(id)} <small>{groups.get(id)!.length}</small></h3>
      {groups.get(id)!.toSorted((a,b) => a.delta - b.delta).map((row, i) => <div className="quant-midpoint-row" title={composeShort(row.idA, row.idB)} key={`${row.idA}-${row.idB}-${i}`}>
        <span><span className={row.aspect === 0 || row.aspect === "parallel" ? "quant-midpoint-aspect-conj" : "quant-midpoint-aspect-hard"}>{aspectGlyph[String(row.aspect)] || row.aspect}</span> （<PointPair row={row} glyph={glyph} />）</span><span className={row.delta > 0.5 ? "quant-midpoint-weak" : row.delta <= 0.1 ? "quant-midpoint-tight" : ""}>{Math.round(row.delta * 1000) / 1000}°</span></div>)}
    </section>) : <p>容许度内没有星体落在中点上。</p>}
  </div>;
}

export function AuxiliaryMidpointPanel({ natal, quant, params, natalLoading, natalError, active = true }: {
  natal: unknown; quant: unknown; params: AstroRecord; natalLoading: boolean; natalError: string; active?: boolean; desktopFill?: boolean;
}) {
  const [draft, setDraft] = useState(() => initialFields(params));
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [step, setStep] = useState<AstroCivilStep>("4m");
  const [display, setDisplay] = useState<UranianDisplayPrefs>(() => getStoredUranianDisplay() as UranianDisplayPrefs);
  const [request, setRequest] = useState<{ fields: Fields; revision: number } | null>(() => {
    const fields = initialFields(params);
    const options = germanyMidpointRequestParams(getStoredUranianDisplay(), null);
    return isDefaultGermanyRequest(options) ? null : { fields, revision: 0 };
  });
  const [state, setState] = useState<{ key: string; source?: Source; error?: string } | null>(null);
  const [nowError, setNowError] = useState("");
  const [view, setView] = useState("midpoints");
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const [zoomed, setZoomed] = useState(false);
  const settings = useRelativeWheelSettings();
  const meaning = useAstroMeaningTooltip();
  useEffect(() => { if (!active) meaning.close(); }, [active, meaning.close]);
  const glyph: Glyph = id => <span className="quant-midpoint-glyph" role="img" aria-label={name(id)} title={name(id)}
    {...meaning.trigger<HTMLSpanElement>(bodyMeaning(id), name(id))}>{tnpGlyph(id, 14) || astroSymbol(id)}</span>;
  const midpointOptions = germanyMidpointRequestParams(display, null);
  const optionsKey = JSON.stringify(midpointOptions);
  const previousOptions = useRef(optionsKey);
  const key = JSON.stringify([request, optionsKey]);

  useEffect(() => {
    const update = (event: Event) => setDisplay(((event as CustomEvent<UranianDisplayPrefs | undefined>).detail || getStoredUranianDisplay()) as UranianDisplayPrefs);
    window.addEventListener(URANIAN_DISPLAY_EVENT, update);
    return () => window.removeEventListener(URANIAN_DISPLAY_EVENT, update);
  }, []);

  useEffect(() => {
    if (previousOptions.current === optionsKey) return;
    previousOptions.current = optionsKey;
    setRequest(previous => previous || { fields: initialFields(params), revision: 0 });
  }, [optionsKey]);

  useEffect(() => {
    if (!request) return;
    let cancelled = false;
    const chartValues: AstroRecord = { ...asRecord(params.options), ...params, ...request.fields };
    delete chartValues.options; delete chartValues.cityName; delete chartValues.place; delete chartValues.birth;
    // The shared display preference is the sole coordinate source. In particular,
    // switching back to longitude must not carry an old chart parameter along.
    delete chartValues.mpCoord;
    const parsedOptions = JSON.parse(optionsKey) as AstroRecord;
    const values: AstroRecord = { ...chartValues, ...parsedOptions };
    setState(null);
    Promise.all([
      calculateChartNative<{ result?: QuantMidpointPayload }>({ kind: "germany", name: "量化盘", params: values, fullGermany: true }),
      calculateChartNative<NatalChartPayload>({ kind: "astrology", name: "星盘", params: chartValues, fullAstrology: true }),
    ]).then(([nextQuant, nextNatal]) => {
      if (!Array.isArray(nextQuant?.result?.midpoints) || !Array.isArray(nextNatal?.result?.chart?.objects)) throw new Error("结果缺少中点或星体");
      if (!cancelled) setState({ key, source: { quant: nextQuant.result, natal: nextNatal } });
    }).catch(error => { if (!cancelled) setState({ key, error: error instanceof Error ? error.message : String(error) }); });
    return () => { cancelled = true; };
  }, [key]);

  const initialSource: Source = {
    natal: natal && typeof natal === "object" && !Array.isArray(natal) ? (natal as NatalChartPayload) : null,
    quant: quant && typeof quant === "object" && !Array.isArray(quant) ? (quant as QuantMidpointPayload) : null,
  };
  const source = request ? (state?.key === key ? state.source : undefined) : initialSource;
  const submit = (fields: Fields) => { setNowError(""); setRequest(previous => ({ fields, revision: (previous?.revision || 0) + 1 })); };
  const apply = (patch: Partial<Fields>) => {
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next; setDraft(next); submit(next);
  };
  const setField = (field: keyof Fields, value: string | number) => apply({ [field]: value });
  const commitMoment = (moment: { date: string; time: string; zone: string }) =>
    apply({ ...moment, ad: moment.date.startsWith("-") ? -1 : 1 });
  const move = (direction: 1 | -1) => {
    try { commitMoment({ ...shiftAstroCivilTime(draftRef.current.date, draftRef.current.time, step, direction), zone: draftRef.current.zone }); }
    catch (error) { setNowError(error instanceof Error ? error.message : String(error)); }
  };
  const useNow = () => {
    try { commitMoment({ ...chartZoneCurrentCivil(new Date(), draftRef.current.zone), zone: draftRef.current.zone }); }
    catch (error) { setNowError(error instanceof Error ? error.message : String(error)); }
  };
  const rows = Array.isArray(source?.quant?.midpoints) ? source.quant.midpoints as Midpoint[] : [];
  const aspects = source?.quant?.aspects && typeof source.quant.aspects === "object" ? source.quant.aspects as Record<string, Contact[]> : {};
  const coord = display.mpCoord === "ra" || display.mpCoord === "decl" ? display.mpCoord : "lon";
  const coordData = source?.quant?.coordMidpoints?.coord === coord ? source?.quant?.coordMidpoints : null;
  const rawLatitude = params.latitude ?? params.lat;
  const latitude = Number(rawLatitude);
  const southern = typeof rawLatitude === "string" && /s/i.test(rawLatitude) || Number.isFinite(latitude) && latitude < 0;
  const body = source?.natal?.result?.chart;
  const hasWheel = Array.isArray(body?.objects) && body.objects.length > 0 && Array.isArray(body?.houses) && body.houses.length > 0;
  const { viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar } = useStudioPreferences("auxiliary");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const highlight = useChartCrossHighlight(`${key}:${coord}`);
  const plainModel = useMemo(
    () => buildMidpointPlainModel({ midpoints: rows, aspects, coord: coord as "lon" | "ra" | "decl" }),
    [rows, aspects, coord],
  );
  const getSummaryText = useMemo(() => {
    if (!rows.length) return undefined;
    return () => [
      `【量化盘 · 行星中点摘要】坐标：${coord === "ra" ? "赤经" : coord === "decl" ? "赤纬" : "黄经"} · 共 ${rows.length} 组中点`,
      ...rows.slice(0, 16).map((r) => `  ${name(r.idA)}/${name(r.idB)}：${r.sign} ${r.signlon.toFixed(2)}°`),
    ].join("\n");
  }, [rows, coord]);

  const wheelContent = hasWheel
    ? <AstroWheel panZoomEnabled onToggleAspectLines={toggleRelativeAspectLines} chartData={source?.natal} settings={{ ...settings, referencePalette: true }}
        selectedId={highlight.selectedId} hoveredId={highlight.hoveredId}
        onSelectObject={(obj) => obj?.id && highlight.toggleSelect(String(obj.id))}
        ariaLabel="量化盘星盘" />
    : null;
  const wheelPreview = phone && wheelContent ? <>
        <div className="quant-midpoint-wheel-tools">
          {zoomed && <span>左右滑动查看</span>}
          <Button type="button" size="sm" variant="outline" aria-pressed={zoomed} onClick={() => setZoomed(value => !value)}>
            {zoomed ? "适合屏幕" : "放大盘面"}
          </Button>
        </div>
        <div className="quant-midpoint-wheel-viewport" data-zoomed={zoomed || undefined}
          role={zoomed ? "region" : undefined} aria-label={zoomed ? "放大的量化盘" : undefined} tabIndex={zoomed ? 0 : undefined}>
          <div className="quant-midpoint-wheel-content">{wheelContent}</div>
        </div>
      </> : wheelContent;
  const wheel = <WorkbenchCanvas fit={phone ? "flow" : "square"} className="quant-midpoint-wheel">
      {wheelPreview ??
        <p role={natalError || state?.error ? "alert" : "status"}>{natalError || state?.error || (natalLoading || request ? "正在计算星盘…" : "缺少真实星盘")}</p>}
    </WorkbenchCanvas>;
  const controls = <div data-workbench-settings="" className="quant-midpoint-settings" aria-label="中点参数区">
      <h2>时间与盘设</h2>
      <div className="quant-midpoint-controls">
        <MidpointTimeControls value={{ date: draft.date, time: draft.time, zone: draft.zone }} onCommit={commitMoment}
          step={step} onStepChange={setStep} onShift={move} onNow={useNow} onConfirm={() => submit(draftRef.current)} />
        <div className="quant-midpoint-field"><span>黄道</span><FieldSelect ariaLabel="中点黄道"
          value={draft.zodiacal === 0 ? "tropical" : `sidereal:${draft.siderealAyanamsa}`}
          onChange={value => { const next = { ...draft, zodiacal: value === "tropical" ? 0 : 1,
            siderealAyanamsa: value === "tropical" ? draft.siderealAyanamsa : value.slice(9) }; apply(next); }}
          options={[{ value: "tropical", label: "回归黄道" }, ...ASTRO_SIDEREAL_AYANAMSA_OPTIONS.filter(o => o.value !== "user")
            .map(o => ({ value: `sidereal:${o.value}`, label: o.label }))]} /></div>
        <div className="quant-midpoint-field"><span>南天星座</span><FieldSelect ariaLabel="南天星座" value={draft.southchart} disabled={!southern}
          title={!southern ? "南天星座只对南半球出生者有效" : undefined} onChange={value => setField("southchart", value)}
          options={[{ value: 0, label: "天文星座" }, { value: 1, label: "涵义星座" }]} /></div>
        <div className="quant-midpoint-field"><span>分宫制</span><FieldSelect ariaLabel="中点分宫制" value={draft.hsys}
          onChange={value => setField("hsys", value)} options={ASTRO_FULL_HOUSE_SYSTEMS.map(o => ({
            value: o.value, label: o.label.replace(/\s*\(.*/, "") }))} /></div>
        <div className="quant-midpoint-field"><span>中点坐标</span><FieldSelect ariaLabel="中点坐标" value={coord}
          onChange={value => saveUranianDisplay({ mpCoord: value })} options={[
            { value: "lon", label: "黄经" }, { value: "ra", label: "赤经" }, { value: "decl", label: "赤纬" }]} /></div>
      </div>
      {request && !state && <ResultFeedback  status={<>正在计算中点…</>} />}
      {nowError && <ResultFeedback  error={<>时间调整失败：{nowError}</>} />}
      {state?.key === key && state.error && <ResultFeedback  error={<>中点计算失败：{state.error}</>} />}
    </div>;
  const resultError = state?.key === key ? state.error : undefined;
  const results = request && !source ? <p role={resultError ? "alert" : "status"}>
    {resultError ? `中点计算失败：${resultError}` : "正在计算中点…"}
  </p> : <TabPanelGroup className="quant-midpoint-tabs" label="中点结果" activeKey={view} onChange={setView} items={[
        { key: "midpoints", label: "中点", children: coordData ? <CoordinateMidpoints coord={coord as "ra" | "decl"} rows={coordData.midpoints || []} glyph={glyph} /> : <Midpoints rows={rows} glyph={glyph} /> },
        { key: "aspects", label: "相位", children: coordData ? <CoordinateContacts coord={coord as "ra" | "decl"} rows={coordData.contacts || []} visible={settings.visibleStars} glyph={glyph} /> : <Contacts aspects={aspects} visible={settings.visibleStars} glyph={glyph} /> },
      ]} />;
  const proDeck = <section className="quant-midpoint-result-pane" aria-label="中点结果区">{results}</section>;
  const deck = request && !source ? proDeck : viewMode === "plain" ? (
    <AuxiliaryPlainDeck
      model={plainModel}
      onSwitchToPro={() => setViewMode("pro")}
      onFocusPoint={highlight.toggleSelect}
      selectedFocusId={highlight.selectedId}
      testId="aux-midpoints-plain-deck"
    />
  ) : proDeck;

  return <>
    <StudioWorkspaceShell
      className="quant-midpoint-layout"
      dataMode={viewMode}
      dataTestId="aux-midpoints-studio"
      commandBar={
        <StudioCommandBar
          ariaLabel="行星中点工作台控制栏"
          left={<StudioModeSwitch value={viewMode} onChange={setViewMode} compact={phone} ariaLabel="行星中点视图模式" />}
          center={<span className="xy-telemetry-num text-xs text-xy-text-secondary">{coord === "ra" ? "赤经" : coord === "decl" ? "赤纬" : "黄经"}中点 · {rows.length} 组</span>}
          actions={<StudioProActions compact={phone} disabled={!rows.length} getSummaryText={getSummaryText} aiPrompt={plainModel.aiPrompts[0]?.prompt} />}
          sidebarControl={{
            canPin: !phone,
            pinned: pinnedSidebar,
            onTogglePin: togglePinnedSidebar,
            drawerOpen,
            onOpenDrawer: () => setDrawerOpen(true),
            settingsLabel: "中点参数",
          }}
        />
      }
      settings={controls}
      pinnedSidebar={!phone && pinnedSidebar}
      settingsDrawerOpen={drawerOpen}
      onSettingsDrawerClose={() => setDrawerOpen(false)}
      settingsDrawerTitle="时间与中点盘设"
      stage={wheel}
      deck={deck}
    />
    {meaning.tooltip}
  </>;
}
