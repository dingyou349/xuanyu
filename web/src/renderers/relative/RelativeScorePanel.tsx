import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { isTauri, invokeRustBackend, invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import { buildRelativeSnapshotTextSafe } from "../../ai/original/misc/relativeSnapshot";
import { relativeComparisonOptions, relativeScoreParams } from "../../platform/relative/relativeMobile";
import { astroSymbol } from "../astroClassical/AstroExtraCommon";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { asNullableRecord } from "../astro/astroTypes";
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
  type RelativeStudioProps,
} from "./relativePanelCommon";
import {
  buildRelativeScoreStudioSlots,
  type RelativeScoreItem,
  type RelativeScorePayload,
} from "./RelativeScoreStudioView";

export type { RelativeScorePayload };

const round4 = (value: unknown) => `${Math.round(Number(value) * 10000) / 10000}`;

function unwrapPredictiveEnvelope(value: unknown): unknown {
  const envelope = value as { ResultCode?: unknown; Result?: unknown } | null;
  if (envelope && typeof envelope === "object" && "Result" in envelope) {
    const code = Number(envelope.ResultCode);
    if (Number.isFinite(code) && code !== 0) {
      throw new Error("关系量化评分暂时未能完成计算，请稍后重试");
    }
    return envelope.Result;
  }
  return value;
}

function scorePayloadOf(value: unknown): RelativeScorePayload | null {
  const root = asNullableRecord(value);
  for (const candidate of [value, root?.result]) {
    const res = asNullableRecord(candidate);
    if (res && typeof res.score === "number" && Number.isFinite(res.score)) {
      return res as unknown as RelativeScorePayload;
    }
  }
  return null;
}

function ScoreTable({ title, rows, detailLabel, referenceLayout = false }: {
  title: string;
  rows: RelativeScoreItem[];
  detailLabel: string;
  referenceLayout?: boolean;
}) {
  if (rows.length === 0 && !referenceLayout) return <div><p role="status" style={{ fontSize: 12 }}>{title}：无。</p></div>;
  return (
    <div className={referenceLayout ? "relative-score-card" : undefined}>
      <div className={referenceLayout ? "relative-score-card-title" : undefined} style={referenceLayout ? undefined : { fontSize: 13, fontWeight: 700, margin: "10px 0 4px" }}>{title}{referenceLayout ? "" : `（${rows.length}）`}</div>
      <SharedTable density="compact" containerProps={{ style: { maxWidth: "100%", overflowX: "auto" } }} className={referenceLayout ? "relative-score-table" : undefined} style={{ width: "100%" }} aria-label={detailLabel}>
        <thead>
          <tr style={{ color: "var(--xy-text-muted)", textAlign: "left" }}>
            <th>A</th>
            {!referenceLayout && <th>方向</th>}
            <th>相位</th>
            <th>B</th>
            <th>误差</th>
            <th>权重</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${title}-${row.a}-${row.b}-${index}`}>
              <td>{referenceLayout ? astroSymbol(row.a) : pointLabel(row.a)}</td>
              {!referenceLayout && <td>{sanitizeText(row.direction || "")}</td>}
              <td>{referenceLayout ? `${row.aspect}°` : aspectLabel(row.aspect)}</td>
              <td>{referenceLayout ? astroSymbol(row.b) : pointLabel(row.b)}</td>
              <td className="xy-telemetry-num">{referenceLayout ? Number(row.orb).toFixed(3) : round4(row.orb)}</td>
              <td className={`xy-telemetry-num ${Number(row.impact) >= 0 ? "relative-tone-good" : "relative-tone-tension"}`}>{referenceLayout ? Number(row.impact).toFixed(2) : round4(row.impact)}</td>
            </tr>
          ))}
        </tbody>
      </SharedTable>
    </div>
  );
}

export function RelativeScorePanel({
  chart,
  partners,
  result,
  referenceLayout = false,
  mobileSettings,
  renderStudio,
  viewMode = "plain",
  onSwitchPro,
  onAskPrompt,
  onOpenMobileDetails,
}: RelativePanelProps & RelativeStudioProps & { referenceLayout?: boolean; mobileSettings?: ReactNode }) {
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
    if (direct || !pair) return undefined;
    let gone = false;
    const { pair: requestedPair, advanced: requestedOptions } = JSON.parse(key) as {
      pair: { a: RelativePartnerBirth; b: RelativePartnerBirth };
      advanced: Record<string, unknown>;
    };
    const request = {
      method: "relative_score_auto",
      params: relativeScoreParams(requestedPair, requestedOptions),
    };
    const call = isTauri()
      ? invokeRustBackend<RelativeScorePayload>("astro_predictive_native", request)
      : invokeUniversalBackendRpc<RelativeScorePayload>("astro_predictive_native", request);
    Promise.resolve(call)
      .then((res) => {
        const payload = scorePayloadOf(unwrapPredictiveEnvelope(res));
        if (!payload) throw new Error("关系评分计算暂未返回有效分数");
        if (!gone) setFetched({ key, data: payload });
      })
      .catch((e) => { if (!gone) setFetched({ key, error: e instanceof Error ? e.message : String(e) }); });
    return () => { gone = true; };
  }, [direct, key, pair]);

  useEffect(() => {
    if (!data || !pair) return undefined;
    const line = (item: RelativeScoreItem) => `${pointLabel(item.a)}·${aspectLabel(item.aspect)}·${pointLabel(item.b)}（权重${round4(item.impact)}，误差${round4(item.orb)}）`;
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
    const highlights = data?.highlights || [];
    const challenges = data?.challenges || [];
    const aspects = data?.aspects || [];
    const nameA = sanitizeText(pair?.a.name || chart?.params?.name || "星盘A");
    const nameB = sanitizeText(pair?.b.name || chart?.params?.secondName || "星盘B");
    const tables = data && <>
      <ScoreTable title="顺畅连接" rows={highlights} detailLabel="顺畅连接权重明细" referenceLayout />
      <ScoreTable title="张力连接" rows={challenges} detailLabel="张力连接权重明细" referenceLayout />
      <ScoreTable title="全部权重相位" rows={aspects} detailLabel="全部权重相位明细" referenceLayout />
    </>;

    if (renderStudio) {
      const slots = buildRelativeScoreStudioSlots({
        data: data ?? null,
        hasPair: Boolean(pair),
        loading,
        error,
        nameA,
        nameB,
        viewMode,
        tables,
        onRecalculate: () => setRevision((n) => n + 1),
        onSwitchPro,
        onAskPrompt,
        onOpenMobileDetails,
      });
      return (
        <section className="relative-score relative-score-studio-region" aria-label="关系量化">
          {renderStudio(slots)}
        </section>
      );
    }

    const summary = <>
      <div className="relative-score-card relative-score-summary">
        <div className="relative-score-card-title">关系量化</div>
        <div className="relative-score-number">{data ? data.score : "-"}</div>
        <ShadcnButton variant="outline" size="sm" type="button" disabled={!pair || loading} onClick={() => setRevision((n) => n + 1)}>重新计算</ShadcnButton>
      </div>
      {!pair && !data && <p role="status">{NO_PARTNERS_TEXT}</p>}
      {loading && <p role="status">正在计算关系量化…</p>}
      {error && <p role="alert">关系量化计算失败：{error}</p>}
    </>;
    return (
      <section className="relative-score" aria-label="关系量化">
        <ResponsiveWorkbench
          title="关系量化"
          className="relative-score-workbench"
          showSettings={Boolean(mobileSettings)}
          settings={mobileSettings}
          stage={summary}
          showDetails={Boolean(data)}
          details={tables}
          desktopContent={<>{summary}{tables}</>}
        />
      </section>
    );
  }

  const birthLine = (b: RelativePartnerBirth | undefined) => (b
    ? `${sanitizeText(b.name)} ${b.date} ${b.time} ${sanitizeText(b.zone)}`
    : "暂无数据");

  return (
    <PanelShell
      title="关系量化"
      subtitle="综合相位权重、天体权重与容许度衰减（基础 50 分，范围 0–100）"
    >
      <InfoGrid
        rows={[
          ["星盘A", birthLine(pair?.a)],
          ["星盘B", birthLine(pair?.b)],
          ["契合分数", data ? `${data.score} / 100` : "暂无数据"],
        ]}
      />
      {!pair ? <p role="status">当前未关联双方完整档案，以下仅展示已有评分结果。</p> : null}
      {loading ? <p role="status">正在计算双盘契合评分…</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {!data && !loading && !error ? <p role="status">暂无数据：等待评分结果返回。</p> : null}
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
