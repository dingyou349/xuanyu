/**
 * 影响盘 / 比较工具（原版 components/relative/AstroCompare.js +
 * MidpointInfo.js / AspectInfo.js / AntisciaInfo.js 的页签内容）。
 *
 * 原版：AstroCompare 为每一方向（A→B、B→A）渲染一张双轮盘 + 右栏三页签（相位 / 映点 / 中点），
 * 数据即 /modern/relative（relative=0，astropy modern.chartcomp.ChartComp）的
 * inToOutAsp / inToOutMidpoint / inToOutAnti / inToOutCAnti（方向对调即 outToIn*）。
 * 数据源：原生 relative_compare 对应 /modern/relative 的 ChartComp 与共享计算口径。
 * 预取的比较结果可经 result 直接传入。
 * 缺两盘资料或缺结果：显式未取数，绝不补造相位/映点/中点。
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { isTauri, invokeRustBackend, invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { AstroReturnComparisonWheel, type ReturnComparisonChart } from "../../direction/AstroReturnComparisonWheel";
import { useAstroChartDisplay } from "../../direction/useAstroChartDisplay";
import { DISPLAY_ASPECTS, DISPLAY_OUTER_ASPECTS, showChartDegrees } from "../astroSettings/chartDisplayStore";
import type { ThemeId } from "../../theme";
import { REFERENCE_MIDPOINT_SUBJECTS, RelativeCompareInfo } from "./RelativeCompareInfo";
import { partnerToOriginalParams, relativeComparisonOptions } from "../../platform/relative/relativeMobile";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import {
  DualTabs,
  InfoGrid,
  NO_PARTNERS_TEXT,
  PanelShell,
  aspectLabel,
  fmtDeg,
  pointLabel,
  resolveRelativePartners,
  resolveRelativeResult,
  sanitizeText,
  sectionTitle,
  type RelativePanelProps,
  type RelativePartnerBirth,
} from "./relativePanelCommon";

export interface CompareAspectRow {
  id: string;
  objects: Array<{ id: string; aspect: number; delta: number }>;
}
export interface CompareContact {
  idA: string;
  idB: string;
  delta: number;
}
export interface CompareMidpointRow {
  midpoint: { idA: string; idB: string; lon: number };
  delta: number;
  aspect: number;
}
export interface RelativeCompareRaw {
  inner?: unknown;
  outer?: unknown;
  inToOutAsp?: CompareAspectRow[];
  outToInAsp?: CompareAspectRow[];
  inToOutAnti?: CompareContact[];
  outToInAnti?: CompareContact[];
  inToOutCAnti?: CompareContact[];
  outToInCAnti?: CompareContact[];
  inToOutMidpoint?: Record<string, CompareMidpointRow[]>;
  outToInMidpoint?: Record<string, CompareMidpointRow[]>;
}
export interface RelativeCompareResult {
  score?: number;
  aspects?: unknown[];
  highlights?: unknown[];
  challenges?: unknown[];
  raw?: RelativeCompareRaw;
}

const round3 = (value: unknown) => `${Math.round(Number(value) * 1000) / 1000}`;

/**
 * 原生/网页两条通道的统一信封解包：
 *  - 桌面 invokeRustBackend("astro_predictive_native") 直返结果对象；
 *  - 网页 invokeUniversalBackendRpc 经 /api/v1/predict/native 回 {ResultCode, Result}。
 * 非 0 错误码显式抛错，绝不把错误信封当数据用。
 */
function unwrapPredictiveEnvelope(value: unknown): unknown {
  const envelope = value as { ResultCode?: unknown; Result?: unknown } | null;
  if (envelope && typeof envelope === "object" && "Result" in envelope) {
    const code = Number(envelope.ResultCode);
    if (Number.isFinite(code) && code !== 0) {
      throw new Error(`astro_predictive_native 返回错误码 ${code}`);
    }
    return envelope.Result;
  }
  return value;
}

/** 结果形状守卫：比较数据可直接返回，也兼容旧的 score/raw 信封。 */
export function comparePayloadOf(value: unknown): RelativeCompareResult | null {
  for (const candidate of [value, (value as any)?.result] as unknown[]) {
    const res = candidate as RelativeCompareResult | null;
    if (!res || typeof res !== "object") continue;
    const raw = res.raw && typeof res.raw === "object" ? res.raw : (res as RelativeCompareRaw);
    if (Array.isArray(raw.inToOutAsp) || Array.isArray(raw.outToInAsp)) {
      return res;
    }
  }
  return null;
}
export const hasComparePayload = (value: unknown): value is RelativeCompareResult => comparePayloadOf(value) !== null;

function AspectSection({ title, rows, planetDisplay, onlyContacts = false }: { title: string; rows?: CompareAspectRow[]; planetDisplay?: string[] | null; onlyContacts?: boolean }) {
  const visible = useMemo(() => {
    if (!Array.isArray(rows)) return null;
    const allow = planetDisplay && planetDisplay.length > 0 ? new Set(planetDisplay) : null;
    return rows.filter((row) => !allow || allow.has(row.id)).map((row) => ({
      ...row,
      objects: row.objects.filter((obj) => !allow || allow.has(obj.id)),
    })).filter((row) => !onlyContacts || row.objects.length > 0);
  }, [rows, planetDisplay, onlyContacts]);
  if (!visible) return <p role="status">未取数：该方向相位段缺失。</p>;
  return (
    <div>
      {sectionTitle(title)}
      <div style={{ fontSize: 13, lineHeight: 1.9, ...(onlyContacts ? { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px 8px" } : {}) }}>
        {visible.map((row) => (
          <div key={`asp-${row.id}`}>
            <div>
              <span style={{ color: "var(--text-secondary)" }}>主体&nbsp;</span>
              <strong>{pointLabel(row.id)}</strong>
            </div>
            {row.objects.length === 0
              ? <div style={{ paddingLeft: 16, color: "var(--text-tertiary)" }}>无严格相位（&lt;1°）</div>
              : row.objects.map((obj, index) => (
                <div key={`asp-${row.id}-${obj.id}-${index}`} style={{ paddingLeft: 16 }}>
                  {aspectLabel(obj.aspect)}（{pointLabel(obj.id)}）&nbsp;误差{round3(obj.delta)}
                </div>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function AntisciaSection({ title, contacts, labels, contra }: {
  title: string;
  contacts?: CompareContact[];
  labels: [string, string];
  contra: boolean;
}) {
  if (!Array.isArray(contacts)) return <p role="status">未取数：该方向映点段缺失。</p>;
  if (contacts.length === 0) return <div>{sectionTitle(title)}<p role="status">无接触（&lt;1°）。</p></div>;
  return (
    <div>
      {sectionTitle(title)}
      <div style={{ fontSize: 13, lineHeight: 1.9 }}>
        {contacts.map((item, index) => (
          <div key={`anti-${item.idA}-${item.idB}-${index}`}>
            {labels[0]}&nbsp;<strong>{pointLabel(item.idA)}</strong>&nbsp;与&nbsp;
            {labels[1]}&nbsp;<strong>{pointLabel(item.idB)}</strong>
            &nbsp;成{contra ? "反映点" : "映点"}&nbsp;误差{round3(item.delta)}
          </div>
        ))}
      </div>
    </div>
  );
}

function MidpointSection({ title, map, visibleSubjects }: {
  title: string; map?: Record<string, CompareMidpointRow[]>; visibleSubjects?: readonly string[];
}) {
  if (!map) return <p role="status">未取数：该方向中点段缺失。</p>;
  const keys = visibleSubjects
    ? REFERENCE_MIDPOINT_SUBJECTS.filter((key) => visibleSubjects.includes(key) && Array.isArray(map[key]))
    : Object.keys(map);
  return (
    <div>
      {sectionTitle(title)}
      <div style={{ fontSize: 13, lineHeight: 1.9 }}>
        {keys.map((key) => (
          <div key={`mid-${key}`}>
            <div>
              <span style={{ color: "var(--text-secondary)" }}>主体&nbsp;</span>
              <strong>{pointLabel(key)}</strong>
            </div>
            {(map[key] || []).length === 0
              ? <div style={{ paddingLeft: 16, color: "var(--text-tertiary)" }}>无中点接触（&lt;1°）</div>
              : (map[key] || []).map((row, index) => (
                <div key={`mid-${key}-${index}`} style={{ paddingLeft: 16 }}>
                  {aspectLabel(row.aspect)}（{pointLabel(row.midpoint.idA)}&nbsp;|&nbsp;{pointLabel(row.midpoint.idB)}）
                  &nbsp;误差{round3(row.delta)}
                </div>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export type RelativeCompareExport = { key: string; nameA: string; nameB: string; text: string };

export function RelativeComparePanel({ chart, partners, result, planetDisplay, referenceLayout = false, theme, displayNames, onExportChange, mobileSettings }: RelativePanelProps & {
  planetDisplay?: string[] | null; referenceLayout?: boolean; theme?: ThemeId; displayNames?: [string, string];
  onExportChange?: (value: RelativeCompareExport | null) => void;
  mobileSettings?: ReactNode;
}) {
  const display = useAstroChartDisplay();
  const pair = useMemo(() => resolveRelativePartners({ chart, partners }), [chart, partners]);
  const given = resolveRelativeResult({ chart, result });
  const [fetched, setFetched] = useState<{ key: string; value: RelativeCompareResult } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [side, setSide] = useState<"A" | "B">("A");
  const [infoTabs, setInfoTabs] = useState<Record<"A" | "B", "aspect" | "antiscia" | "midpoint">>({ A: "aspect", B: "aspect" });

  // A host score can contain an older ChartComp computed under different
  // options. Use explicit preloaded comparison data, or refetch for a pair.
  const direct = comparePayloadOf(result ?? (!pair ? given : null));
  const fetchKey = JSON.stringify({ pair, advanced: relativeComparisonOptions(chart?.params) });
  const data = direct || (fetched?.key === fetchKey ? fetched.value : null);
  const nameA = sanitizeText(displayNames?.[0] ?? (pair?.a.name || chart?.params?.name || "星盘A"));
  const nameB = sanitizeText(displayNames?.[1] ?? (pair?.b.name || chart?.params?.secondName || "星盘B"));

  useEffect(() => {
    if (direct) return undefined;
    setFetched(null);
    setError("");
    if (!pair) return undefined;
    let gone = false;
    setLoading(true);
    const { pair: requestedPair, advanced } = JSON.parse(fetchKey);
    const request = {
      method: "relative_compare",
      params: { ...advanced, inner: partnerToOriginalParams(requestedPair.a), outer: partnerToOriginalParams(requestedPair.b) },
    };
    // 双通道：桌面沿用原生 command（行为不变）；浏览器走 /api/v1/predict/native 的
    // astro_predictive_native 白名单端点。两路都经同一形状守卫，失败显式未取数。
    const call = isTauri()
      ? invokeRustBackend<RelativeCompareResult>("astro_predictive_native", request)
      : invokeUniversalBackendRpc<RelativeCompareResult>("astro_predictive_native", request);
    Promise.resolve(call)
      .then((res) => {
        const payload = comparePayloadOf(unwrapPredictiveEnvelope(res));
        if (!payload) throw new Error("原生比较盘未返回相位数据");
        if (!gone) setFetched({ key: fetchKey, value: payload });
      })
      .catch((e) => { if (!gone) setError(e instanceof Error ? e.message : String(e)); })
      .finally(() => { if (!gone) setLoading(false); });
    return () => { gone = true; };
  }, [direct, fetchKey]);

  const snapshotText = useMemo(() => {
    if (!data || !pair) return "";
    const raw = data.raw && data.raw.inToOutAsp ? data.raw : (data as RelativeCompareRaw);
    const aspects = (rows?: CompareAspectRow[]) => !Array.isArray(rows) ? ["未提供"] : rows.length
      ? rows.map(row => (Array.isArray(row?.objects) ? row.objects : []).map(obj => `${pointLabel(row.id)}${aspectLabel(obj.aspect)}${pointLabel(obj.id)}(误差${round3(obj.delta)})`).join("；") || `${pointLabel(row?.id || "")}：无接触`)
      : ["无接触"];
    const contacts = (rows?: CompareContact[]) => !Array.isArray(rows) ? "未提供" : rows.length
      ? rows.map(c => `${pointLabel(c.idA)}·${pointLabel(c.idB)}(${round3(c.delta)})`).join("；") : "无接触";
    const midpoints = (map?: Record<string, CompareMidpointRow[]>) => !map ? ["未提供"] : Object.entries(map).flatMap(([id, rows]) =>
      Array.isArray(rows) && rows.length ? rows.filter(row => row?.midpoint && typeof row.midpoint.idA === "string" && typeof row.midpoint.idB === "string").map(row => `${pointLabel(id)} ${aspectLabel(row.aspect)} ${pointLabel(row.midpoint.idA)}|${pointLabel(row.midpoint.idB)}(误差${round3(row.delta)})`)
        : [`${pointLabel(id)}：无接触`]);
    return [
      "[关系起盘信息]",
      referenceLayout ? "盘型：比较盘" : "盘型：影响盘（比较工具）",
      `星盘A：${nameA} ${pair.a.date} ${pair.a.time} ${pair.a.zone} ${pair.a.longitude} ${pair.a.latitude}`,
      `星盘B：${nameB} ${pair.b.date} ${pair.b.time} ${pair.b.zone} ${pair.b.longitude} ${pair.b.latitude}`,
      ...(typeof data.score === "number" ? [`关系量化分：${data.score} / 100`] : []),
      "", "[A对B相位]", ...aspects(raw.inToOutAsp), "", "[B对A相位]", ...aspects(raw.outToInAsp),
      "", `[A对B映点] ${contacts(raw.inToOutAnti)}`, `[A对B反映点] ${contacts(raw.inToOutCAnti)}`,
      `[B对A映点] ${contacts(raw.outToInAnti)}`, `[B对A反映点] ${contacts(raw.outToInCAnti)}`,
      "", "[A对B中点]", ...midpoints(raw.inToOutMidpoint), "", "[B对A中点]", ...midpoints(raw.outToInMidpoint),
    ].join("\n");
  }, [data, pair, nameA, nameB, referenceLayout]);

  useEffect(() => {
    if (!snapshotText) return undefined;
    return registerAiSnapshot("relative.compare", () => ({
      id: "relative.compare", title: referenceLayout ? "比较盘" : "影响盘（比较工具）", text: snapshotText,
    }));
  }, [snapshotText, referenceLayout]);

  useEffect(() => {
    if (!onExportChange) return undefined;
    onExportChange(snapshotText ? { key: fetchKey, nameA, nameB, text: snapshotText } : null);
    return () => onExportChange(null);
  }, [onExportChange, snapshotText, fetchKey, nameA, nameB]);

  if (!pair && !data && !referenceLayout) {
    return <PanelShell title="影响盘（比较工具）"><p role="status">{NO_PARTNERS_TEXT}</p></PanelShell>;
  }

  const raw = data ? (data.raw && data.raw.inToOutAsp ? data.raw : (data as RelativeCompareRaw)) : null;
  const isA = side === "A";
  const labels: [string, string] = isA ? [`A：${nameA}`, `B：${nameB}`] : [`B：${nameB}`, `A：${nameA}`];
  const birthLine = (b: RelativePartnerBirth | undefined) => (b
    ? `${sanitizeText(b.date)} ${sanitizeText(b.time)} ${sanitizeText(b.zone)} ${fmtDeg(b.longitude, 6)}° ${fmtDeg(b.latitude, 6)}°`
    : "未取数");

  if (referenceLayout) {
    const chartForWheel = (value: unknown): ReturnComparisonChart => {
      const v = value as any;
      return v?.chart && typeof v.chart === "object" ? v : { chart: v && typeof v === "object" ? v : {} };
    };
    const innerChart = chartForWheel(isA ? raw?.outer : raw?.inner);
    const outerChart = chartForWheel(isA ? raw?.inner : raw?.outer);
    const innerName = isA ? nameB : nameA;
    const outerName = isA ? nameA : nameB;
    const innerBirth = isA ? pair?.b : pair?.a;
    const rows = isA ? raw?.inToOutAsp : raw?.outToInAsp;
    const direction = <DualTabs labels={[nameA, nameB]} active={side} onChange={setSide} reference />;
    const status = <>
      {loading ? <p role="status">正在计算比较盘…</p> : null}
      {error ? <p role="alert">比较盘计算失败：{error}</p> : null}
      {!raw && !loading && !error ? <p role="status">{NO_PARTNERS_TEXT}</p> : null}
    </>;
    const wheel = raw ? <div className="relative-compare-wheel">
          <AstroReturnComparisonWheel natal={innerChart} returned={outerChart} returnInside={false}
            outsideLabel={innerName} insideLabel={outerName} title="比较盘"
            showDerivedPoints includeLots referenceGlyphs referenceLayout fillDesktopCanvas
            chartFlags={display.flags} visibleObjects={[...display.planets, ...display.lots]}
            showPointDegrees={showChartDegrees(display.flags)} showNatalAspects
            showAspectLines={display.flags.includes(DISPLAY_ASPECTS)}
            includeOuterAspects={display.flags.includes(DISPLAY_OUTER_ASPECTS)}
            chartInfo={innerBirth ? { params: { ...chart?.params, ...innerBirth, name: `内圈：${innerName}` }, date: "" } : undefined} />
        </div> : null;
    const info = raw ? <RelativeCompareInfo
          name={outerName} innerName={innerName}
          directChart={isA ? raw.inner : raw.outer} natalChart={isA ? raw.outer : raw.inner}
          aspects={rows} antiscia={isA ? raw.inToOutAnti : raw.outToInAnti}
          contraAntiscia={isA ? raw.inToOutCAnti : raw.outToInCAnti}
          midpoints={isA ? raw.inToOutMidpoint : raw.outToInMidpoint}
          visibleSubjects={display.planets} active={infoTabs[side]}
          onChange={(next) => setInfoTabs((previous) => ({ ...previous, [side]: next }))}
        /> : null;
    return <PanelShell title="比较盘" hideHeader>
      <ResponsiveWorkbench title="比较盘" className="relative-compare-workbench" overlayClassName="relative-compare-mobile-overlay"
        showSettings={Boolean(mobileSettings)} showDetails={Boolean(raw)} settings={mobileSettings}
        stage={<>{direction}{status}{wheel}</>} details={info}
        desktopContent={<>{direction}{status}{raw && <div className="relative-compare-layout"><div className="relative-compare-grid">{wheel}{info}</div></div>}</>} />
    </PanelShell>;
  }

  return (
    <PanelShell
      title="影响盘（比较工具）"
      subtitle="每方向一张双轮盘，展示相位、映点与中点"
    >
      <DualTabs labels={[nameA, nameB]} active={side} onChange={setSide} />
      <InfoGrid
        rows={[
          ["方向", isA ? `${nameA} → ${nameB}（影响源 → 承受盘）` : `${nameB} → ${nameA}（影响源 → 承受盘）`],
          ["星盘A", birthLine(pair?.a)],
          ["星盘B", birthLine(pair?.b)],
          ["关系量化分", data && typeof data.score === "number" ? `${data.score} / 100` : "未取数"],
          ["相位对", raw ? `${(raw.inToOutAsp || []).reduce((n, r) => n + r.objects.length, 0)} / ${(raw.outToInAsp || []).reduce((n, r) => n + r.objects.length, 0)}（A→B / B→A）` : "未取数"],
        ]}
      />
      {!pair ? <p role="status">两盘身份未取数：以下为宿主已算出的本法结果，未重算、未补造。</p> : null}
      {loading ? <p role="status">正在计算真实合盘（两盘独立瑞士星历）…</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {!data && !loading && !error ? <p role="status">未取数：等待原生/本地预测服务返回。</p> : null}
      {raw ? (
        <div>
          <AspectSection
            title={`相位 · ${labels[0]} 落 ${labels[1]}`}
            rows={isA ? raw.inToOutAsp : raw.outToInAsp}
            planetDisplay={planetDisplay}
          />
          <AntisciaSection
            title="映点"
            contacts={isA ? raw.inToOutAnti : raw.outToInAnti}
            labels={labels}
            contra={false}
          />
          <AntisciaSection
            title="反映点"
            contacts={isA ? raw.inToOutCAnti : raw.outToInCAnti}
            labels={labels}
            contra
          />
          <MidpointSection
            title={`中点 · ${labels[1]} 的各中点被 ${labels[0]} 占据（0/90/180，误差 <1°）`}
            map={isA ? raw.inToOutMidpoint : raw.outToInMidpoint}
          />
        </div>
      ) : null}
      {data ? (
        <p role="status" style={{ fontSize: 12, color: "var(--text-secondary)" }}>
          星位与相位来自原生瑞士星历的两张独立本命盘，未使用固定偏移或示例星位。
        </p>
      ) : null}
    </PanelShell>
  );
}

export default RelativeComparePanel;
