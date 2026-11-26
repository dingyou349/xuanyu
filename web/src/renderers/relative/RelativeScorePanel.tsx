import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
/**
 * 关系量化（原版 components/relative/AstroRelativeScore.js）。
 *
 * 原版：/astroextra/relative（astropy astroextra.build_relative_score）——
 * 先算 ChartComp，再由纯函数 score_relative_comp 评分：impact = 相位权(0:+6/60:+3/90:-4/120:+4/180:-5)
 * × 两端天体权之积 × 容许度衰减 max(0.2, 1-orb/1°)；基础分 50，clamp[0,100]，
 * aspects 按 |impact| 取前 80、highlights/challenges 各前 20。
 * 移动端数据源：既有原生引擎 relative_score_auto（Rust 同源实现，含 score/aspects/highlights/challenges/raw）；
 * 宿主已算好时经 chart.result / result 直用。缺两盘资料/缺结果：显式未取数，绝不补造分数。
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { isTauri, invokeRustBackend, invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import { buildRelativeSnapshotTextSafe } from "../../ai/original/misc/relativeSnapshot";
import { relativeComparisonOptions, relativeScoreParams } from "../../platform/relative/relativeMobile";
import { astroSymbol } from "../astroClassical/AstroExtraCommon";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import {
  InfoGrid,
  NO_PARTNERS_TEXT,
  PanelShell,
  aspectLabel,
  pointLabel,
  resolveRelativePartners,
  resolveRelativeResult,
  sanitizeText,
  type RelativePanelProps,
  type RelativePartnerBirth,
} from "./relativePanelCommon";

interface ScoreItem {
  a: string;
  b: string;
  aspect: number;
  orb: number;
  impact: number;
  direction?: string;
}
export interface RelativeScorePayload {
  score: number;
  aspects?: ScoreItem[];
  highlights?: ScoreItem[];
  challenges?: ScoreItem[];
}

const round4 = (value: unknown) => `${Math.round(Number(value) * 10000) / 10000}`;

/**
 * 双通道信封解包：桌面 invokeRustBackend 直返结果；网页 invokeUniversalBackendRpc 回
 * {ResultCode, Result}。非 0 错误码显式抛错，绝不把错误信封当评分。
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

/** 结果形状守卫：score 必须是真有限数。 */
export function scorePayloadOf(value: unknown): RelativeScorePayload | null {
  for (const candidate of [value, (value as any)?.result] as unknown[]) {
    const res = candidate as RelativeScorePayload | null;
    if (res && typeof res === "object" && typeof (res as any).score === "number" && Number.isFinite((res as any).score)) {
      return res;
    }
  }
  return null;
}

function ScoreTable({ title, rows, detailLabel, referenceLayout = false }: { title: string; rows: ScoreItem[]; detailLabel: string; referenceLayout?: boolean }) {
  if (rows.length === 0 && !referenceLayout) return <div><p role="status" style={{ fontSize: 12 }}>{title}：无。</p></div>;
  return (
    <div className={referenceLayout ? "relative-score-card" : undefined}>
      <div className={referenceLayout ? "relative-score-card-title" : undefined} style={referenceLayout ? undefined : { fontSize: 13, fontWeight: 700, margin: "10px 0 4px" }}>{title}{referenceLayout ? "" : `（${rows.length}）`}</div>
      
      <SharedTable density="compact" containerProps={{"style":{ maxWidth: "100%", overflowX: "auto" }}} className={referenceLayout ? "relative-score-table" : undefined} style={{width: "100%"}} aria-label={detailLabel}>
        <thead>
          <tr style={{ color: "var(--text-tertiary)", textAlign: "left" }}>
            <th >A</th>
            {!referenceLayout && <th >方向</th>}
            <th >相位</th>
            <th >B</th>
            <th >误差</th>
            <th >权重</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${title}-${row.a}-${row.b}-${index}`} >
              <td >{referenceLayout ? astroSymbol(row.a) : pointLabel(row.a)}</td>
              {!referenceLayout && <td >{sanitizeText(row.direction || "")}</td>}
              <td >{referenceLayout ? `${row.aspect}°` : aspectLabel(row.aspect)}</td>
              <td >{referenceLayout ? astroSymbol(row.b) : pointLabel(row.b)}</td>
              <td >{referenceLayout ? Number(row.orb).toFixed(3) : round4(row.orb)}</td>
              <td >{referenceLayout ? Number(row.impact).toFixed(2) : round4(row.impact)}</td>
            </tr>
          ))}
        </tbody>
      </SharedTable>
      
    </div>
  );
}

export function RelativeScorePanel({ chart, partners, result, referenceLayout = false, mobileSettings }: RelativePanelProps & { referenceLayout?: boolean; mobileSettings?: ReactNode }) {
  const pair = useMemo(() => resolveRelativePartners({ chart, partners }), [chart, partners]);
  const given = resolveRelativeResult({ chart, result });
  const [revision, setRevision] = useState(0);
  const direct = revision === 0 ? scorePayloadOf(given) : null;
  const advanced = relativeComparisonOptions(chart?.params);
  const key = JSON.stringify({ pair, advanced, revision });
  const [fetched, setFetched] = useState<{ key: string; data?: RelativeScorePayload; error?: string } | null>(null);
  const data = direct || (fetched?.key === key ? fetched.data : null);
  const error = fetched?.key === key ? fetched.error || "" : "";
  const loading = !direct && Boolean(pair) && fetched?.key !== key;

  useEffect(() => {
    if (direct) return undefined;
    if (!pair) return undefined;
    let gone = false;
    const { pair: requestedPair, advanced: requestedOptions } = JSON.parse(key);
    const request = {
      method: "relative_score_auto",
      params: relativeScoreParams(requestedPair, requestedOptions),
    };
    // 双通道：桌面沿用原生 command（行为不变）；浏览器走 /api/v1/predict/native。
    const call = isTauri()
      ? invokeRustBackend<RelativeScorePayload>("astro_predictive_native", request)
      : invokeUniversalBackendRpc<RelativeScorePayload>("astro_predictive_native", request);
    Promise.resolve(call)
      .then((res) => {
        const payload = scorePayloadOf(unwrapPredictiveEnvelope(res));
        if (!payload) throw new Error("原生 relative_score_auto 未返回有限数值 score");
        if (!gone) setFetched({ key, data: payload });
      })
      .catch((e) => { if (!gone) setFetched({ key, error: e instanceof Error ? e.message : String(e) }); });
    return () => { gone = true; };
  }, [direct, key]);

  useEffect(() => {
    if (!data || !pair) return undefined;
    const line = (item: ScoreItem) => `${pointLabel(item.a)}·${aspectLabel(item.aspect)}·${pointLabel(item.b)}（权重${round4(item.impact)}，误差${round4(item.orb)}）`;
    const text = [
      "[关系起盘信息]",
      "盘型：关系量化",
      `星盘A：${sanitizeText(pair.a.name)} ${pair.a.date} ${pair.a.time} ${pair.a.zone} ${pair.a.longitude} ${pair.a.latitude}`,
      `星盘B：${sanitizeText(pair.b.name)} ${pair.b.date} ${pair.b.time} ${pair.b.zone} ${pair.b.longitude} ${pair.b.latitude}`,
      "",
      "[关系量化]",
      `契合分数：${data.score}（0–100，50 为中性；越高越顺畅，越低张力越大）`,
      `顺畅连接：${(data.highlights || []).map(line).join("；") || "无"}`,
      `张力连接：${(data.challenges || []).map(line).join("；") || "无"}`,
      `全部权重相位：${(data.aspects || []).slice(0, 80).map(line).join("；") || "无"}`,
    ].join("\n");
    // 持久化模块快照（原版 saveModuleAISnapshot('relative')）：正文由逐字移植的原版
    // buildRelativeSnapshotText 以 currentTab='Score' 产出；空内容不覆盖旧快照。
    const moduleText = buildRelativeSnapshotTextSafe({
      currentTab: "Score",
      result: {
        score: data.score,
        highlights: data.highlights,
        challenges: data.challenges,
        aspects: data.aspects,
      },
    });
    if (moduleText) {
      saveMiscSnapshot("relative", moduleText, { tab: "Score", relation: "关系量化", builder: "buildRelativeSnapshotText" });
    }
    return registerAiSnapshot("relative.score", () => ({ id: "relative.score", title: "关系量化", text }));
  }, [data, pair]);

  if (!pair && !data && !referenceLayout) {
    return <PanelShell title="关系量化"><p role="status">{NO_PARTNERS_TEXT}</p></PanelShell>;
  }
  if (referenceLayout) {
    const summary = <>
    <div className="relative-score-card relative-score-summary">
      <div className="relative-score-card-title">关系量化</div>
      <div className="relative-score-number">{data ? data.score : "-"}</div>
      <ShadcnButton unstyled type="button" disabled={!pair || loading} onClick={() => setRevision((n) => n + 1)}>重新计算</ShadcnButton>
    </div>
    {!pair && !data && <p role="status">{NO_PARTNERS_TEXT}</p>}
    {loading && <p role="status">正在计算关系量化…</p>}
    {error && <p role="alert">关系量化计算失败：{error}</p>}
    </>;
    const tables = data && <>
      <ScoreTable title="顺畅连接" rows={data.highlights || []} detailLabel="顺畅连接权重明细" referenceLayout />
      <ScoreTable title="张力连接" rows={data.challenges || []} detailLabel="张力连接权重明细" referenceLayout />
      <ScoreTable title="全部权重相位" rows={data.aspects || []} detailLabel="全部权重相位明细" referenceLayout />
    </>;
    return <section className="relative-score" aria-label="关系量化">
      <ResponsiveWorkbench title="关系量化" className="relative-score-workbench"
        showSettings={Boolean(mobileSettings)} settings={mobileSettings} stage={summary}
        showDetails={Boolean(data)} details={tables} desktopContent={<>{summary}{tables}</>} />
    </section>;
  }
  const birthLine = (b: RelativePartnerBirth | undefined) => (b
    ? `${sanitizeText(b.name)} ${b.date} ${b.time} ${sanitizeText(b.zone)}`
    : "未取数");

  return (
    <PanelShell
      title="关系量化"
      subtitle="关系量化：相位权 × 两端天体权 × 容许度衰减（0:+6 / 60:+3 / 90:-4 / 120:+4 / 180:-5；基础 50，clamp 0–100）"
    >
      <InfoGrid
        rows={[
          ["星盘A", birthLine(pair?.a)],
          ["星盘B", birthLine(pair?.b)],
          ["契合分数", data ? `${data.score} / 100` : "未取数"],
        ]}
      />
      {!pair ? <p role="status">两盘身份未取数：以下为宿主已算出的评分结果，未重算、未补造。</p> : null}
      {loading ? <p role="status">正在按双盘权重评分实算…</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {!data && !loading && !error ? <p role="status">未取数：等待原生/本地预测服务返回。</p> : null}
      {data ? (
        <div>
          <div style={{ fontSize: 40, lineHeight: "48px", fontWeight: 700 }}>{data.score}</div>
          <ScoreTable title="顺畅连接" rows={data.highlights || []} detailLabel="顺畅连接权重明细" />
          <ScoreTable title="张力连接" rows={data.challenges || []} detailLabel="张力连接权重明细" />
          <ScoreTable title="全部权重相位" rows={data.aspects || []} detailLabel="全部权重相位明细" />
        </div>
      ) : null}
    </PanelShell>
  );
}

export default RelativeScorePanel;
