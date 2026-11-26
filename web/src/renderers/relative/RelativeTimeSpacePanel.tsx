import { Table as SharedTable } from "@/components/ui/table";
/**
 * 时空中点盘（原版 components/relative/AstroTimeSpace.js + components/relative/MidpointInfo.js）。
 *
 * 原版：/modern/relative（relative=3，astropy modern.charttmspace.ChartTimeSpace）——
 * 时间取两端出生时刻的**儒略日中点的分钟级取整**、空间取**短弧中点**，在真实时刻/地点起一张本命盘。
 * 移动端：起盘参由本目录原版端口（helper.getMiddleDate / getMiddleSpace，金标逐例冻结）算出，
 * 盘体由既有原生引擎 calculateChartNative（瑞士星历 Rust）按该参真算。
 * 中点信息（MidpointInfo 语义）：对盘内星体与四轴，列其落在本盘中点（0/90/180，误差 <1°）上的接触
 * —— 用本目录原版端口（germany midpoint + chartcomp.midpointAtoB）在**真实星位**上现算。
 * 缺两盘资料/缺原生引擎：显式未取数。
 */
import { useEffect, useMemo, useState } from "react";
import { calculateChartNative } from "../../platform/tauriBridge";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { AstroWheel } from "../AstroWheel";
import {
  chartAxisPoints,
  chartPointsFromNative,
  middleChartNativeParams,
  nativeChartBody,
  relativeComparisonOptions,
  timeSpaceInput,
} from "../../platform/relative/relativeMobile";
import { midpointContacts, originalMidpoints, type ChartPoint } from "../../platform/relative/relativeMath";
import {
  InfoGrid,
  NO_PARTNERS_TEXT,
  PanelShell,
  aspectLabel,
  pointLabel,
  resolveRelativePartners,
  resolveRelativeResult,
  sanitizeText,
  sectionTitle,
  type RelativePanelProps,
  type RelativePartnerBirth,
} from "./relativePanelCommon";

const round3 = (value: unknown) => `${Math.round(Number(value) * 1000) / 1000}`;

export function RelativeTimeSpacePanel({ chart, partners, result }: RelativePanelProps) {
  const pair = useMemo(() => resolveRelativePartners({ chart, partners }), [chart, partners]);
  const middle = useMemo(() => (pair ? timeSpaceInput(pair) : null), [pair]);
  const given = resolveRelativeResult({ chart, result });
  const givenPoints = useMemo(() => chartPointsFromNative(given), [given]);
  const [computed, setComputed] = useState<unknown>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const data = givenPoints.length > 0 ? given : computed;
  const points = useMemo(() => chartPointsFromNative(data), [data]);
  const axes = useMemo(() => chartAxisPoints(data), [data]);

  useEffect(() => {
    if (!middle || givenPoints.length > 0) return undefined;
    // Use the shared full relationship chart contract on desktop and web so
    // custom ayanamsa and other calculation settings are not discarded.
    let gone = false;
    setComputed(null);
    setError("");
    setLoading(true);
    const advanced = { hsys: 1, zodiacal: 0, ...relativeComparisonOptions(chart?.params), gender: chart?.params?.gender };
    const params = middleChartNativeParams(middle, advanced);
    calculateChartNative<any>({ kind: "astrology", name: "时空中点盘", params, fullAstrology: true, chartDefaults: "relative" })
      .then((res) => { if (!gone) setComputed(res); })
      .catch((e) => { if (!gone) setError(e instanceof Error ? e.message : String(e)); })
      .finally(() => { if (!gone) setLoading(false); });
    return () => { gone = true; };
  }, [middle, givenPoints.length, chart?.params]);

  const chartBody = useMemo(() => (data ? nativeChartBody(data) : null), [data]);
  const signOf = useMemo(() => {
    const objects = chartBody?.objects;
    if (!Array.isArray(objects)) return () => "未取数";
    return (id: string) => {
      const row = objects.find((o: any) => o && o.id === id);
      return row && (row.sign || row.signName) ? String(row.sign ?? row.signName) : "未取数";
    };
  }, [chartBody]);

  // 宿主所给结果若带起盘时刻，必须与本盘算出的时间中点一致；不一致一律拒绝冒充时空中点盘显示（fail-closed）。
  const expectedBirth = middle ? `${middle.date.replace(/\//g, "-")} ${middle.time}` : null;
  const hostBirth = chartBody?.params?.birth !== undefined ? String(chartBody.params.birth) : null;
  const mismatch = Boolean(hostBirth && expectedBirth && hostBirth.slice(0, 16) !== expectedBirth);
  const usable = mismatch ? false : true;

  const selfPoints: ChartPoint[] = useMemo(() => (usable ? [...points, ...axes] : []), [usable, points, axes]);
  const midTable = useMemo(() => (selfPoints.length > 0 ? originalMidpoints(selfPoints) : null), [selfPoints]);
  const midContacts = useMemo(() => (selfPoints.length > 0 ? midpointContacts(selfPoints, selfPoints) : null), [selfPoints]);

  useEffect(() => {
    if (!data || !middle || selfPoints.length === 0 || !chartBody) return undefined;
    const lines = [
      "[关系起盘信息]",
      "盘型：时空中点盘",
      `起盘时间：${sanitizeText(chartBody?.params?.birth || `${middle.date} ${middle.time}`)}`,
      `起盘地点：${middle.lat} ${middle.lon}（短弧空间中点）`,
      "",
      "[时空中点盘星位]",
      ...selfPoints.map((point) => `${pointLabel(point.id)} ${Number(point.lon).toFixed(6)}°`),
    ];
    return registerAiSnapshot("relative.timespace", () => ({
      id: "relative.timespace",
      title: "时空中点盘",
      text: lines.join("\n"),
    }));
  }, [data, middle, selfPoints, chartBody]);

  if (!pair || !middle) {
    return <PanelShell title="时空中点盘"><p role="status">{NO_PARTNERS_TEXT}</p></PanelShell>;
  }

  return (
    <PanelShell
      title="时空中点盘"
      subtitle="时空中点盘：时间取儒略日中点的分钟级中点、空间取短弧中点，在该时刻/地点起真实本命盘"
    >
      <InfoGrid
        rows={[
          ["星盘A", `${sanitizeText(pair.a.name)} ${pair.a.date} ${pair.a.time} ${pair.a.zone} ${pair.a.longitude}° ${pair.a.latitude}°`],
          ["星盘B", `${sanitizeText(pair.b.name)} ${pair.b.date} ${pair.b.time} ${pair.b.zone} ${pair.b.longitude}° ${pair.b.latitude}°`],
          ["时间中点（zone=A）", `${middle.date} ${middle.time} ${sanitizeText(middle.zone)}`],
          ["空间中点", `${middle.lat} ${middle.lon}`],
          ["盘体星位", usable && points.length > 0 ? `${points.length} 项` : "未取数"],
          ["盘体四轴/宫头", usable && axes.length > 0 ? `${axes.length} 项` : "未取数"],
        ]}
      />
      {loading ? <p role="status">正在按时间/空间中点起真实星盘…</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {mismatch ? (
        <p role="alert">宿主所给结果起盘时刻 {hostBirth} 与时间中点 {expectedBirth} 不一致，拒绝冒充时空中点盘显示。</p>
      ) : null}
      {!data && !loading && !error ? <p role="status">未取数：等待排盘结果返回。</p> : null}
      {usable && points.length > 0 ? (
        <div>
          {sectionTitle("时空中点盘盘面（本仓轮盘，数据 = 按时间/空间中点起出的真实星盘）")}
          <div style={{ width: "100%", maxWidth: 640 }}>
            <AstroWheel chartData={data} ariaLabel="时空中点盘轮盘" />
          </div>
          {sectionTitle("盘内星位（黄经）")}
          <SharedTable density="compact" style={{width: "100%"}} aria-label="时空中点盘星位">
            <thead>
              <tr style={{ color: "var(--text-tertiary)", textAlign: "left" }}>
                <th >星体</th><th >黄经</th>
                <th >星座</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={`ts-${point.id}`} >
                  <th scope="row" style={{textAlign: "left"}}>{pointLabel(point.id)}</th>
                  <td >{Number(point.lon).toFixed(6)}°</td>
                  <td >{signOf(point.id)}</td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        </div>
      ) : null}
      {usable && midTable && midContacts ? (
        <div>
          {sectionTitle(`中点信息（本盘中点表 ${midTable.length} 条；0/90/180 接触，误差 <1°）`)}
          <div style={{ fontSize: 13, lineHeight: 1.9 }}>
            {Object.keys(midContacts).map((key) => (
              <div key={`tsm-${key}`}>
                <div>
                  <span style={{ color: "var(--text-secondary)" }}>主体&nbsp;</span>
                  <strong>{pointLabel(key)}</strong>
                </div>
                {midContacts[key].length === 0
                  ? <div style={{ paddingLeft: 16, color: "var(--text-tertiary)" }}>无中点接触（&lt;1°）</div>
                  : midContacts[key].map((row, index) => (
                    <div key={`tsm-${key}-${index}`} style={{ paddingLeft: 16 }}>
                      {aspectLabel(row.aspect)}（{pointLabel(row.midpoint.idA)}&nbsp;|&nbsp;{pointLabel(row.midpoint.idB)}）
                      &nbsp;误差{round3(row.delta)}
                    </div>
                  ))}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </PanelShell>
  );
}

export default RelativeTimeSpacePanel;
