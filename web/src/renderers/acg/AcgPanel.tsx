import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import React, { useEffect, useMemo, useState } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { AcgReferenceWorkbench } from "./AcgReferenceWorkbench.jsx";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import * as AstroText from "../astroClassical/astroText.js";
import {
  AcgD3Map, AcgReferencePanel,
  AstroLines, AsteroidLines, getAllLines, getAsteroidLines,
  setAcgSnapshot, clearAcgSnapshot, buildAcgSectionText,
  ACG_ROUTE, ACG_POINT_ROUTE,
  ACG_ANGLE_ORDER, ACG_ANGLE_CONST, ACG_ANGLE_CN, ACG_PLANET_CN,
  findAcgData, findAcgPointReport, isRealAcgPointReport, acgMissingInputs, acgRequestParams, acgLineRows,
  fmtAcgLat, fmtAcgLon,
  type AcgLineRow,
} from "../../platform/acg";

/**
 * 占星地图（ACG）移动端一条龙面板：
 *   出生输入（props）→ 世界地图上的真实行星线（随包 AcgD3Map，d3 直绘 SVG）
 *   → 线选择器（原版线选集）/ 线表（真实数值 + 随包解读）/ 落点分析 / 参考表（含义速查）。
 *
 * 线数据真值（两条真实来源，均非近似）：
 *   ① 宿主 `chart` 已携带后端 ACG 响应（原版经 setAcgSnapshot 发布的同一份）→ 直接画线；
 *   ② 无宿主响应时，本面板按原版 AstroAcg.genParams 参数调用本仓 Rust 端点
 *      `/location/acg`（astrostudy/acg/ACGraph.py 逐函数移植，Swiss Ephemeris 真算）取真实线数据。
 *      桌面走进程内 RPC，网页走同源本地服务。
 *   既无响应又取不到数（缺参数、服务不可达、后端报错）一律显式「未取数」且不画图
 *   （校验见 platform/acg/acgPanelModel）。落点分析（地图点击）两条来源同上：
 *   宿主携带的 /location/acgpoint 响应优先，否则按原版默认（orb=2、hsys=placidus）
 *   调 Rust 端点 `/location/acgpoint`；取不到保持「未取数」，绝不伪造命中。
 * AI 快照：有真实响应时注册 `acg.map`（正文来自随包 acgSnapshot 的【占星地图】段）。
 *
 * 世运事件（原版 AstroAcg.pickMundane → `/location/acgevent`）：
 *   本仓 Rust 端点 `location/acgevent`（lib.rs:672-710，`acg_engine::find_mundane_event`，Swiss Ephemeris
 *   真算）已备好但此前前端零调用。本面板新增查询块：kind + direction + fromDate(本命日期) + zone →
 *   命中时渲染端点返回的真实事件日期/时刻（后端已按本时区 revjul 换算钟面）；
 *   `{err:'not found'}` 与调用失败一律显式提示，**绝不显示任何推测日期**；桌面/网页均可取数。
 */
export interface AcgPanelProps {
  chart?: any;
  sourceChart?: any;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  lon?: number | string;
  lat?: number | string;
  referenceLayout?: boolean;
  active?: boolean;
}


/**
 * 本面板的两条真实来源说明（原样替换随包 acgPanelModel 里「本仓未移植该引擎」的过时表述）：
 * 端点 `/location/acg`、`/location/acgpoint` 确实由本仓 Rust（astrostudy/acg/ACGraph.py 逐函数移植 +
 * Swiss Ephemeris）实时计算，桌面与网页均调它们取真实响应；取不到才「未取数」。
 */
const ACG_LINE_SOURCE_NOTE =
  "行星线按当前出生时地实时计算；数据不完整或取数失败时显示「未取数」，不以近似值替代。";
const ACG_POINT_SOURCE_NOTE =
  "落点分析按地图所选位置实时计算；取不到数据时显示「未取数」。";

const glyph = (key: string): string => (AstroText.AstroMsg && (AstroText.AstroMsg as Record<string, string>)[key]) || "";

/** 世运事件端点（原版 AcgSrv.acgevent）与事件种类表（逐字取原版 AstroAcg.js 的 MUNDANE_EVENTS）。 */
export const MUNDANE_EVENT_ROUTE = "/location/acgevent";
export const MUNDANE_EVENTS: ReadonlyArray<readonly [string, string]> = [
  ["solar_eclipse", "下次日食"], ["lunar_eclipse", "下次月食"],
  ["newmoon", "下次新月"], ["fullmoon", "下次满月"],
  ["aries_ingress", "春分入境"], ["cancer_ingress", "夏至入境"],
  ["libra_ingress", "秋分入境"], ["capricorn_ingress", "冬至入境"],
];
const MUNDANE_EVENT_LABEL: Record<string, string> = Object.fromEntries(MUNDANE_EVENTS.map(([k, cn]) => [k, cn]));

export interface MundaneEvent {
  kind: string;
  jd: number;
  date: string;
  time: string;
  zone: string;
}

/**
 * 世运事件响应的结构校验：`date`/`time`/`jd`/`kind` 缺任一即不算取到数（端点也可能回 `{err:'not found'}`）。
 * 只有通过本校验的载荷才允许渲染日期——绝不显示推测日期。
 */
export function isRealMundaneEvent(value: unknown): value is MundaneEvent {
  const obj = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  if (!obj) return false;
  if (typeof obj.kind !== "string" || !obj.kind) return false;
  if (typeof obj.date !== "string" || !/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(obj.date)) return false;
  if (typeof obj.time !== "string" || !/^\d{2}:\d{2}:\d{2}$/.test(obj.time)) return false;
  if (typeof obj.jd !== "number" || !Number.isFinite(obj.jd)) return false;
  return true;
}

/**
 * 原生 ACG 取数：宿主未携带真实响应时，按原版 AstroAcg.genParams 的参数包调 Rust 端点
 * `/location/acg`（= 原版 astrostudy/acg/ACGraph.py 的逐函数移植 + Swiss Ephemeris 真算）。
 * 非原生环境（无 Tauri）保持 fail-closed：不发起取数、不画线、面板显式「未取数」。
 */
function useNativeAcg(hostData: unknown, params: Record<string, unknown> | null) {
  const [state, setState] = useState<{ data: any; error: string | null; pending: boolean }>({
    data: null, error: null, pending: false,
  });
  useEffect(() => {
    if (hostData || !params) {
      setState({ data: null, error: null, pending: false });
      return undefined;
    }
    let cancelled = false;
    setState({ data: null, error: null, pending: true });
    invokeUniversalBackendRpc<any>("/location/acg", params)
      .then((response) => {
        if (cancelled) return;
        const payload = response && typeof response === "object" && (response as any).Result !== undefined
          ? (response as any).Result
          : response;
        if (payload && typeof payload === "object") setState({ data: payload, error: null, pending: false });
        else setState({ data: null, error: "暂未取到 ACG 结果", pending: false });
      })
      .catch((reason) => {
        if (cancelled) return;
        setState({ data: null, error: reason instanceof Error ? reason.message : String(reason), pending: false });
      });
    return () => { cancelled = true; };
  }, [hostData, params]);
  return state;
}

function Notice({ title, body, extra }: { title: string; body: string; extra?: React.ReactNode }) {
  return (
    <Alert role="status" className="acg-notice text-xs">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{body}</AlertDescription>
      {extra}
    </Alert>
  );
}

function BirthSummary({ dateStr, timeStr, zone, lon, lat }: AcgPanelProps) {
  const item = (label: string, value: string | null) => (
    <span style={{ fontSize: 12, opacity: value ? 0.85 : 0.5, marginRight: 10 }}>
      {label}：{value || "未取数"}
    </span>
  );
  return (
    <SharedCard size="sm" className={`${INFO_CARD} acg-birth flex-row flex-wrap gap-0.5 text-xs`}>
      {item("出生日期", dateStr || null)}
      {item("时刻", timeStr || null)}
      {item("时区", zone || null)}
      {item("纬度", typeof lat === "number" && Number.isFinite(lat) ? fmtAcgLat(lat) : null)}
      {item("经度", typeof lon === "number" && Number.isFinite(lon) ? fmtAcgLon(lon) : null)}
    </SharedCard>
  );
}

function LineSelector({ lines, onToggle, onSelect, onClear, open, onToggleOpen, selected }: {
  lines: Set<string>;
  onToggle: (lineId: string) => void;
  onSelect: () => void;
  onClear: () => void;
  open: boolean;
  onToggleOpen: () => void;
  selected: number;
}) {
  const bodies = AstroLines.concat(AsteroidLines);
  return (
    <SharedCard size="sm" className={`${INFO_CARD} acg-lines-selector gap-0 text-xs`}>
      <div style={{ display: "flex", gap: 8, marginBottom: open ? 6 : 0, alignItems: "center", flexWrap: "wrap" }}>
        <ShadcnButton size="xs" variant="outline" type="button" aria-expanded={open} className={open ? "border-xy-accent bg-xy-accent-soft text-xy-accent" : undefined} onClick={onToggleOpen}>
          {open ? "收起线选择" : `展开线选择（已选 ${selected}）`}
        </ShadcnButton>
        {open ? (
          <>
            <ShadcnButton size="xs" variant="outline" type="button" onClick={onSelect}>全选（主线）</ShadcnButton>
            <ShadcnButton size="xs" variant="outline" type="button" onClick={onClear}>全部清除</ShadcnButton>
            <span style={{ fontSize: 11, opacity: 0.55, alignSelf: "center" }}>小行星线默认不勾选（默认口径）</span>
          </>
        ) : null}
      </div>
      {open ? bodies.map((planet: any) => (
        <div key={planet} style={{ display: "flex", alignItems: "center", gap: 6, padding: "2px 0" }}>
          <span style={{ fontSize: 12, minWidth: 62 }}>
            <span style={{ fontFamily: "ywastro", marginRight: 4 }}>{glyph(planet)}</span>
            {ACG_PLANET_CN[planet] || planet}
          </span>
          {ACG_ANGLE_ORDER.map((angle) => {
            const lineId = `${planet}:${ACG_ANGLE_CONST[angle]}`;
            return (
              <ShadcnButton size="xs" variant="outline" key={angle} type="button" aria-pressed={lines.has(lineId)} className={lines.has(lineId) ? "border-xy-accent bg-xy-accent-soft text-xy-accent" : undefined} onClick={() => onToggle(lineId)}>
                {ACG_ANGLE_CN[angle]}
              </ShadcnButton>
            );
          })}
        </div>
      )) : null}
    </SharedCard>
  );
}

function LineTable({ rows }: { rows: AcgLineRow[] }) {
  if (!rows.length) {
    return <div style={{ fontSize: 12, opacity: 0.6 }}>未选择任何行星线。</div>;
  }
  return (
    <SharedCard size="sm" className={`${INFO_CARD} acg-line-table gap-0 text-xs`}>
      {rows.map((row) => (
        <div key={row.lineId} style={{ padding: "6px 0", borderBottom: "1px solid rgba(128,128,128,0.16)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5 }}>
            <span>
              <span style={{ fontFamily: "ywastro", marginRight: 4 }}>{glyph(row.planet)}{glyph(ACG_ANGLE_CONST[row.angle])}</span>
              {row.planetCN} {row.angleCN}
            </span>
            <span style={{ opacity: 0.85 }}>{row.display}{row.points ? `（${row.points} 点曲线）` : ""}</span>
          </div>
          {row.interp ? <div style={{ fontSize: 11.5, lineHeight: 1.6, opacity: 0.7, marginTop: 2 }}>{row.interp}</div> : null}
        </div>
      ))}
    </SharedCard>
  );
}

export function AcgPanel(props: AcgPanelProps) {
  return props.referenceLayout ? <AcgReferenceWorkbench {...props} /> : <LegacyAcgPanel {...props} />;
}

function LegacyAcgPanel({ chart, dateStr, timeStr, zone, lon, lat }: AcgPanelProps) {
  const input = useMemo(() => ({ chart, dateStr, timeStr, zone, lon, lat }), [chart, dateStr, timeStr, zone, lon, lat]);
  const hostData = useMemo(() => findAcgData(chart), [chart]);
  const realPointReport = useMemo(() => findAcgPointReport(chart), [chart]);
  const missing = useMemo(() => acgMissingInputs(input), [input]);
  const params = useMemo(() => (missing.length ? null : acgRequestParams(input)), [input, missing.length]);
  const native = useNativeAcg(hostData, params);
  // 原生取数优先（宿主未携带响应时）；两条来源都走 findAcgData 的结构校验，绝不伪造。
  const effectiveChart = useMemo(
    () => (native.data ? { kind: "acg", result: { acg: native.data } } : chart),
    [native.data, chart],
  );
  const data = useMemo(() => findAcgData(effectiveChart), [effectiveChart]);

  const [lines, setLines] = useState<string[]>(() => getAllLines());
  const [projection, setProjection] = useState<"equirect" | "mercator" | "orthographic">("equirect");
  const [showLabels, setShowLabels] = useState(true);
  const [refOpen, setRefOpen] = useState(false);
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [clickMarker, setClickMarker] = useState<{ lat: number; lon: number } | null>(null);
  // 落点报告：原生端点取数（宿主未携带时）；{report,error,pending} 三态显式。
  const [nativePoint, setNativePoint] = useState<{ report: any; error: string | null; pending: boolean }>({
    report: null, error: null, pending: false,
  });
  // 世运事件：原生端点 /location/acgevent 查询（kind/direction/fromDate/zone）；三态显式，绝不给假日期。
  const [eventKind, setEventKind] = useState<string>("");
  const [eventDirection, setEventDirection] = useState<"next" | "prev">("next");
  const [mundane, setMundane] = useState<{ data: MundaneEvent | null; error: string | null; pending: boolean }>({
    data: null, error: null, pending: false,
  });
  const effectivePointReport = realPointReport || nativePoint.report;

  const linesSet = useMemo(() => new Set(lines), [lines]);
  const rows = useMemo(() => (data ? acgLineRows(data, lines) : []), [data, lines]);

  const handleMapClick = (la: number, lo: number) => {
    setClickMarker({ lat: la, lon: lo });
    setNativePoint({ report: null, error: null, pending: false });
    // 宿主已携带真实落点报告 / 缺参数 → 不发起取数（保持既有「未取数」语义）
    if (realPointReport || !params) return;
    setNativePoint({ report: null, error: null, pending: true });
    invokeUniversalBackendRpc<any>("/location/acgpoint", {
      ...params, clickLat: la, clickLon: lo, orb: 2, hsys: "placidus",
    })
      .then((response) => {
        const payload = response && typeof response === "object" && (response as any).Result !== undefined
          ? (response as any).Result
          : response;
        if (isRealAcgPointReport(payload)) setNativePoint({ report: payload, error: null, pending: false });
        else setNativePoint({ report: null, error: "暂未取到落点报告", pending: false });
      })
      .catch((reason) => {
        setNativePoint({ report: null, error: reason instanceof Error ? reason.message : String(reason), pending: false });
      });
  };

  /**
   * 世运事件查询（原版 AstroAcg.pickMundane）：kind + direction + fromDate(本命日期) + zone
   * → 原生端点 /location/acgevent。命中才渲染真实日期；`{err:'not found'}`、结构不符、调用失败
   * 与非原生环境一律显式提示，绝不显示推测日期。
   */
  const queryMundaneEvent = (kind: string, direction: "next" | "prev") => {
    setMundane({ data: null, error: null, pending: false });
    if (!kind) return;
    const fromDate = String(dateStr || "").trim().replace(/-/g, "/");
    if (!fromDate) {
      setMundane({ data: null, error: "未取数：缺出生日期。", pending: false });
      return;
    }
    setMundane({ data: null, error: null, pending: true });
    invokeUniversalBackendRpc<any>(MUNDANE_EVENT_ROUTE, { kind, direction, fromDate, zone: zone || "" })
      .then((response) => {
        const payload = response && typeof response === "object" && (response as any).Result !== undefined
          ? (response as any).Result
          : response;
        if (payload && typeof payload === "object" && (payload as any).err !== undefined) {
          setMundane({
            data: null,
            error: `未命中：自 ${fromDate} 起「${direction === "next" ? "之后" : "之前"}」无该世运事件，不显示替代日期。`,
            pending: false,
          });
          return;
        }
        if (isRealMundaneEvent(payload)) {
          setMundane({ data: payload, error: null, pending: false });
          return;
        }
        setMundane({
          data: null,
          error: `未取数：暂未取到该事件时刻，不显示日期。`,
          pending: false,
        });
      })
      .catch((reason) => {
        setMundane({
          data: null,
          error: `取数失败：${reason instanceof Error ? reason.message : String(reason)}`,
          pending: false,
        });
      });
  };

  // AI 快照：仅在有真实响应时注册；正文由随包 acgSnapshot（原版【占星地图】段构建器）产出。
  useEffect(() => {
    if (!data) return undefined;
    const detach = registerAiSnapshot("acg.map", () => {
      setAcgSnapshot(data, {
        pointReport: effectivePointReport || null,
        paranMode: "off",
        showStarParans: false,
        showLS: false,
        showGeodetic: false,
        geodeticZero: "",
      });
      const text = buildAcgSectionText();
      clearAcgSnapshot();
      return text ? { id: "acg.map", title: "占星地图（ACG）", text } : null;
    });
    return detach;
  }, [data, effectivePointReport]);

  const toggleLine = (lineId: string) => {
    setLines((prev) => (prev.includes(lineId) ? prev.filter((id) => id !== lineId) : prev.concat([lineId])));
  };

  return (
    <div className="acg-panel" style={{ display: "flex", flexDirection: "column", gap: 6, padding: "10px 12px", minHeight: 0 }}>
      <header style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <div style={{ fontWeight: 600, fontSize: 15 }}>占星地图（ACG）</div>
        <div style={{ fontSize: 11, opacity: 0.6 }}>行星线</div>
      </header>

      <BirthSummary dateStr={dateStr} timeStr={timeStr} zone={zone} lon={lon} lat={lat} />

      {missing.length ? (
        <Notice
          title="未取数"
          body={`缺 ${missing.join("、")}：占星地图需要出生日期、时刻、时区与经纬度齐全；缺任一项即不画图（不猜坐标、不猜时刻）。`}
        />
      ) : null}

      <SharedCard size="sm" className={`${INFO_CARD} acg-mundane-event gap-0 text-xs`} aria-label="世运事件查询">
        <SectionHeader title="世运事件" className="mb-1" />
        <div style={{ fontSize: 11.5, opacity: 0.72, lineHeight: 1.6 }}>
          按本命日期与时区查询该方向最近一次事件的精确时刻。命中才显示日期；未命中或失败会如实说明，不给推测日期。
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6, alignItems: "center" }}>
          <ShadcnNativeSelect size="sm"
            aria-label="世运事件种类"
            value={eventKind}
            onChange={(e) => {
              const next = e.target.value;
              setEventKind(next);
              queryMundaneEvent(next, eventDirection);
            }}
          >
            <option value="">选择事件…</option>
            {MUNDANE_EVENTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </ShadcnNativeSelect>
          <ShadcnNativeSelect size="sm"
            aria-label="世运事件方向"
            value={eventDirection}
            onChange={(e) => {
              const next = e.target.value as "next" | "prev";
              setEventDirection(next);
              if (eventKind) queryMundaneEvent(eventKind, next);
            }}
          >
            <option value="next">next（之后最近一次）</option>
            <option value="prev">prev（之前最近一次）</option>
          </ShadcnNativeSelect>
          {!dateStr ? <span style={{ fontSize: 11.5, color: "var(--xy-warning)" }}>未取数：缺出生日期（fromDate）</span> : null}
        </div>
        {mundane.pending ? (
          <div style={{ marginTop: 6, fontSize: 12 }}>取数中…</div>
        ) : null}
        {mundane.error ? (
          <div role="alert" style={{ marginTop: 6, fontSize: 12, color: "var(--xy-warning)", lineHeight: 1.6 }}>{mundane.error}</div>
        ) : null}
        {mundane.data ? (
          <div className="acg-mundane-event-result" aria-label="世运事件结果" style={{ marginTop: 6, fontSize: 12.5, lineHeight: 1.7 }}>
            <div>
              {MUNDANE_EVENT_LABEL[mundane.data.kind] || mundane.data.kind}：
              <b>{mundane.data.date} {mundane.data.time}</b>
              {mundane.data.zone ? `（时区 ${mundane.data.zone}）` : ""}
            </div>
            {mundane.data.jd !== undefined && mundane.data.jd !== null ? (
              <div style={{ fontSize: 11.5, opacity: 0.7 }}>JD {mundane.data.jd}</div>
            ) : null}
          </div>
        ) : null}
        {!eventKind && !mundane.data && !mundane.error && !mundane.pending ? (
          <div style={{ marginTop: 6, fontSize: 12, opacity: 0.65 }}>未取数：尚未选择世运事件。</div>
        ) : null}
      </SharedCard>

      {!missing.length && !data ? (
        <Notice title="未取数（ACG 线数据）" body={ACG_LINE_SOURCE_NOTE} extra={
          <>
            <div style={{ marginTop: 6, fontSize: 12 }}>
              ACG 线按出生时地实时计算；取数失败或未返回即显示「未取数」，不以近似值冒充。
            </div>
            {native.pending ? (
              <div style={{ marginTop: 6, fontSize: 12 }}>取数中…</div>
            ) : null}
            {native.error ? (
              <div style={{ marginTop: 6, fontSize: 12, color: "var(--xy-warning)" }}>
                取数失败：{native.error}
              </div>
            ) : null}
          </>
        } />
      ) : null}

      {!missing.length && data ? (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {(["equirect", "mercator", "orthographic"] as const).map((p) => (
              <ShadcnButton size="xs" variant="outline" key={p} type="button" aria-pressed={projection === p} className={projection === p ? "border-xy-accent bg-xy-accent-soft text-xy-accent" : undefined} onClick={() => setProjection(p)}>
                {p === "equirect" ? "等距投影" : p === "mercator" ? "墨卡托" : "球面正射"}
              </ShadcnButton>
            ))}
            <ShadcnButton size="xs" variant="outline" type="button" aria-pressed={showLabels} className={showLabels ? "border-xy-accent bg-xy-accent-soft text-xy-accent" : undefined} onClick={() => setShowLabels((v) => !v)}>
              {showLabels ? "标注开" : "标注关"}
            </ShadcnButton>
          </div>

          <AcgD3Map
            value={data}
            lines={linesSet}
            projection={projection}
            mapStyle="classic"
            showGeo
            showLabels={showLabels}
            height={420}
            clickMarker={clickMarker}
            onMapClick={handleMapClick}
          />

          <SectionHeader title="行星线选择" className="mt-2 mb-1" />
          <LineSelector
            lines={linesSet}
            selected={lines.length}
            open={selectorOpen}
            onToggleOpen={() => setSelectorOpen((v) => !v)}
            onToggle={toggleLine}
            onSelect={() => setLines(getAllLines().concat(getAsteroidLines().filter((l: string) => linesSet.has(l))))}
            onClear={() => setLines([])}
          />

          <SectionHeader title="行星线表（真实数值 · 随包解读）" className="mt-2 mb-1" />
          <LineTable rows={rows} />

          <SectionHeader title="落点分析" className="mt-2 mb-1" />
          <SharedCard size="sm" className={`${INFO_CARD} acg-point gap-0 text-xs`}>
            {clickMarker ? (
              <>
                <div style={{ fontSize: 12.5, marginBottom: 4 }}>
                  目标点 {fmtAcgLat(clickMarker.lat)} {fmtAcgLon(clickMarker.lon)}
                </div>
                {effectivePointReport ? (
                  <div style={{ fontSize: 12 }}>
                    <div style={{ opacity: 0.8 }}>
                      此地命中 {Array.isArray(effectivePointReport.hits) ? effectivePointReport.hits.length : 0} 条行星线（orb {String(effectivePointReport.orb ?? "—")}°）
                    </div>
                    {(effectivePointReport.hits || []).map((hit: any, index: number) => (
                      <div key={index} style={{ padding: "3px 0", borderBottom: "1px solid rgba(128,128,128,0.14)" }}>
                        <span style={{ fontFamily: "ywastro", marginRight: 4 }}>{glyph(hit.planet)}{glyph(String(hit.angle))}</span>
                        {ACG_PLANET_CN[hit.planet] || hit.planet} {ACG_ANGLE_CN[mappingAngle(hit.angle)] || hit.angle}
                        <span style={{ opacity: 0.6, marginLeft: 6 }}>偏差 {String(hit.orb ?? "—")}°</span>
                      </div>
                    ))}
                  </div>
                ) : nativePoint.pending ? (
                  <div style={{ fontSize: 12, lineHeight: 1.7, color: "#94a3b8" }}>
                    落点分析取数中…
                  </div>
                ) : (
                  <div style={{ fontSize: 12, lineHeight: 1.7, color: "#94a3b8" }}>
                    未取数：{ACG_POINT_SOURCE_NOTE}
                    {nativePoint.error ? <div style={{ color: "#f0b45b" }}>{nativePoint.error}</div> : null}
                  </div>
                )}
              </>
            ) : (
              <div style={{ fontSize: 12, opacity: 0.65 }}>
                点击地图任意位置查看落点
              </div>
            )}
          </SharedCard>

          <div style={{ display: "flex", gap: 6 }}>
            <ShadcnButton size="xs" variant="outline" type="button" aria-expanded={refOpen} className={refOpen ? "border-xy-accent bg-xy-accent-soft text-xy-accent" : undefined} onClick={() => setRefOpen((v) => !v)}>
              {refOpen ? "收起参考表" : "参考表（含义速查）"}
            </ShadcnButton>
          </div>
          <AcgReferencePanel
            open={refOpen}
            activeLines={lines}
            planets={data.planets}
            onClose={() => setRefOpen(false)}
          />
        </>
      ) : null}
    </div>
  );
}

/** 后端 hit.angle 为 AstroConst 值（Asc/Desc/MC/IC）→ 面板角度键。 */
function mappingAngle(angle: string): "mc" | "ic" | "asc" | "desc" {
  if (ACG_ANGLE_CONST.mc === angle) return "mc";
  if (ACG_ANGLE_CONST.ic === angle) return "ic";
  if (ACG_ANGLE_CONST.asc === angle) return "asc";
  return "desc";
}

export default AcgPanel;
