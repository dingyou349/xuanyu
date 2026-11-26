import { Table as SharedTable } from "@/components/ui/table";
/**
 * 马克斯盘（原版 components/relative/AstroMarks.js）。
 *
 * 原版：/modern/relative（relative=4，astropy modern.chartmarks.ChartMarks）——
 * ① 先取两端的时空中点盘参（middata）；② 每盘再与 middata 取一次时间/空间中点：
 *    星盘A′ = middle(A, middata)（第二时刻按 A 区口径表达），星盘B′ = middle(B, middata)（第二时刻按 A 区表达）；
 * ③ 两盘各自起真实本命盘，页签「星盘A / 星盘B」。
 * 移动端：取参用本目录原版端口（金标逐例冻结）；盘体由既有原生引擎 calculateChartNative 真算。
 * 缺两盘资料/缺原生引擎：显式未取数。
 */
import { useEffect, useMemo, useState } from "react";
import { calculateChartNative } from "../../platform/tauriBridge";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { AstroWheel } from "../AstroWheel";
import {
  chartPointsFromNative,
  marksInputs,
  middleChartNativeParams,
  nativeChartBody,
  relativeComparisonOptions,
} from "../../platform/relative/relativeMobile";
import {
  DualTabs,
  InfoGrid,
  NO_PARTNERS_TEXT,
  PanelShell,
  pointLabel,
  resolveRelativePartners,
  resolveRelativeResult,
  sanitizeText,
  sectionTitle,
  type RelativePanelProps,
  type RelativePartnerBirth,
} from "./relativePanelCommon";

type MarksSide = { a?: unknown; b?: unknown };

/** 结果形状守卫：宿主传入 {inner, outer}（原版 ChartMarks 响应即此形）。 */
function marksFromResult(result: unknown): { a: unknown; b: unknown } | null {
  const res = result as MarksSide | null;
  if (!res || typeof res !== "object") return null;
  const a = (res as any).inner;
  const b = (res as any).outer;
  if (chartPointsFromNative(a).length === 0 || chartPointsFromNative(b).length === 0) return null;
  return { a, b };
}

function MarksChartTable({ title, response }: { title: string; response: unknown }) {
  const points = useMemo(() => chartPointsFromNative(response), [response]);
  const params = nativeChartBody(response)?.params ?? (response as any)?.result?.params ?? null;
  if (points.length === 0) return <p role="status">未取数：该盘星位缺失。</p>;
  return (
    <div>
      {sectionTitle(`${title} · ${points.length} 项星位`)}
      {params ? (
        <p style={{ fontSize: 12, color: "var(--text-secondary)" }}>
          起盘时刻 {sanitizeText(params.birth)}；地点 {sanitizeText(params.lat)} {sanitizeText(params.lon)}
        </p>
      ) : null}
      <SharedTable density="compact" style={{width: "100%"}} aria-label={`${title} 星位`}>
        <thead>
          <tr style={{ color: "var(--text-tertiary)", textAlign: "left" }}>
            <th >星体</th><th >黄经</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={`${title}-${point.id}`} >
              <th scope="row" style={{textAlign: "left"}}>{pointLabel(point.id)}</th>
              <td >{Number(point.lon).toFixed(6)}°</td>
            </tr>
          ))}
        </tbody>
      </SharedTable>
    </div>
  );
}

export function RelativeMarksPanel({ chart, partners, result }: RelativePanelProps) {
  const pair = useMemo(() => resolveRelativePartners({ chart, partners }), [chart, partners]);
  const inputs = useMemo(() => (pair ? marksInputs(pair) : null), [pair]);
  const given = resolveRelativeResult({ chart, result });
  const direct = useMemo(() => marksFromResult(given), [given]);
  const [computed, setComputed] = useState<{ a: unknown; b: unknown } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [side, setSide] = useState<"A" | "B">("A");

  const data = direct || computed;
  const nameA = sanitizeText(pair?.a.name || "星盘A");
  const nameB = sanitizeText(pair?.b.name || "星盘B");
  // 宿主所给结果若带起盘时刻，必须与本盘算出的 A′/B′ 双重中点一致；不一致拒绝冒充马克斯盘显示（fail-closed）。
  const expectedBirth = (input: { date: string; time: string }) => `${input.date.replace(/\//g, "-")} ${input.time}`;
  const mismatchSide = (response: unknown, expected: string) => {
    const birth = nativeChartBody(response)?.params?.birth;
    return Boolean(birth !== undefined && String(birth).slice(0, 16) !== expected);
  };
  const mismatch = Boolean(inputs && data && (
    mismatchSide(data.a, expectedBirth(inputs.a)) || mismatchSide(data.b, expectedBirth(inputs.b))
  ));

  useEffect(() => {
    if (!inputs || direct) return undefined;
    // Both channels use the full relationship chart contract; A′/B′ must
    // each succeed and retain their own gender and shared settings.
    let gone = false;
    setComputed(null);
    setError("");
    setLoading(true);
    const advanced = { hsys: 1, zodiacal: 0, ...relativeComparisonOptions(chart?.params) };
    const paramsA = middleChartNativeParams(inputs.a, { ...advanced, gender: chart?.params?.gender }, "马克斯盘A");
    const paramsB = middleChartNativeParams(inputs.b, { ...advanced, gender: chart?.params?.secondGender }, "马克斯盘B");
    Promise.all([
      calculateChartNative<any>({ kind: "astrology", name: "马克斯盘A", params: paramsA, fullAstrology: true, chartDefaults: "relative" }),
      calculateChartNative<any>({ kind: "astrology", name: "马克斯盘B", params: paramsB, fullAstrology: true, chartDefaults: "relative" }),
    ])
      .then(([a, b]) => { if (!gone) setComputed({ a, b }); })
      .catch((e) => { if (!gone) setError(e instanceof Error ? e.message : String(e)); })
      .finally(() => { if (!gone) setLoading(false); });
    return () => { gone = true; };
  }, [inputs, direct, chart?.params]);

  useEffect(() => {
    if (!data || !inputs || mismatch) return undefined;
    const lines = (title: string, response: unknown) => {
      const points = chartPointsFromNative(response);
      return [`[${title}]`, ...points.map((point) => `${pointLabel(point.id)} ${Number(point.lon).toFixed(6)}°`)];
    };
    const text = [
      "[关系起盘信息]",
      "盘型：马克斯盘",
      `时空中点参（middata）：${inputs.middle.date} ${inputs.middle.time} ${inputs.middle.lat} ${inputs.middle.lon}`,
      `星盘A′：${inputs.a.date} ${inputs.a.time} ${inputs.a.lat} ${inputs.a.lon}`,
      `星盘B′：${inputs.b.date} ${inputs.b.time} ${inputs.b.lat} ${inputs.b.lon}`,
      "",
      ...lines("马克斯盘-星盘A", data.a),
      "",
      ...lines("马克斯盘-星盘B", data.b),
    ].join("\n");
    return registerAiSnapshot("relative.marks", () => ({ id: "relative.marks", title: "马克斯盘", text }));
  }, [data, inputs, mismatch]);

  if (!pair || !inputs) {
    return <PanelShell title="马克斯盘"><p role="status">{NO_PARTNERS_TEXT}</p></PanelShell>;
  }

  return (
    <PanelShell
      title="马克斯盘"
      subtitle="马克斯盘：两端先取时空中点盘参，再各与其中点一次（时刻/地点双重中点）起真实本命盘"
    >
      <DualTabs labels={[`星盘A · ${nameA}`, `星盘B · ${nameB}`]} active={side} onChange={setSide} />
      <InfoGrid
        rows={[
          ["星盘A（原）", `${sanitizeText(pair.a.date)} ${sanitizeText(pair.a.time)} ${sanitizeText(pair.a.zone)} ${pair.a.longitude}° ${pair.a.latitude}°`],
          ["星盘B（原）", `${sanitizeText(pair.b.date)} ${sanitizeText(pair.b.time)} ${sanitizeText(pair.b.zone)} ${pair.b.longitude}° ${pair.b.latitude}°`],
          ["时空中点参", `${inputs.middle.date} ${inputs.middle.time} ${inputs.middle.lat} ${inputs.middle.lon}`],
          ["星盘A′ 起盘", `${inputs.a.date} ${inputs.a.time} ${inputs.a.lat} ${inputs.a.lon}`],
          ["星盘B′ 起盘", `${inputs.b.date} ${inputs.b.time} ${inputs.b.lat} ${inputs.b.lon}`],
        ]}
      />
      {loading ? <p role="status">正在按双重中点起两张真实星盘…</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {mismatch ? <p role="alert">宿主所给结果起盘时刻与 A′/B′ 双重中点不一致，拒绝冒充马克斯盘显示。</p> : null}
      {!data && !loading && !error ? <p role="status">未取数：等待排盘结果返回。</p> : null}
      {data && !mismatch ? (
        <div style={{ width: "100%", maxWidth: 640 }}>
          <AstroWheel chartData={side === "A" ? data.a : data.b} ariaLabel={`${side === "A" ? nameA : nameB} 马克斯盘轮盘`} />
        </div>
      ) : null}
      {data && !mismatch ? (
        side === "A"
          ? <MarksChartTable title={`星盘A · ${nameA}（马克斯）`} response={data.a} />
          : <MarksChartTable title={`星盘B · ${nameB}（马克斯）`} response={data.b} />
      ) : null}
    </PanelShell>
  );
}

export default RelativeMarksPanel;
