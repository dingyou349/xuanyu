import "@/styles/modules/astro/astro-styles";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { ResultShell } from "../result-shell/ResultShell";
import { DataView } from "../../components/result/DataView";
import { literal, object } from "../../utils/resultValue";

/**
 * 分析盘（analysis）结果面板。
 *
 * 此前 analysis 没有专属分支，靠 ModuleResults 的通用字段块兜底，结论字段（格局类型、尊贵主星、
 * 阿拉伯点、恒星命中与容许度）只能靠同名键撞运气。本面板先给结论块（直出后端原值），
 * 再用 DataView 逐段展开完整结构；无结果时显式未取数，不用其它盘数据顶替。
 */

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

function Block({ title, value }: { title: string; value: unknown }) {
  return (
    <SharedCard as="section" size="sm" className={`${INFO_CARD} result-block xy-result-block`}>
      <SectionHeader title={title} titleAs="h3" />
      <DataView value={value} label={title} />
    </SharedCard>
  );
}

function factRows(result: Record<string, unknown>): Array<[string, string]> {
  const rows: Array<[string, string]> = [];
  for (const item of list(result.patterns)) {
    const pattern = object(item);
    const where = pattern.sign !== undefined ? pattern.sign : pattern.span;
    const points = list(pattern.points).map((p) => literal(p)).join("、");
    rows.push([
      "格局 " + literal(pattern.type),
      literal(pattern.label) + (where !== undefined ? "（" + literal(where) + "）" : "") + (points ? " · " + points : ""),
    ]);
  }
  const almutem = object(result.almutem);
  const totals = Object.entries(object(almutem.totals));
  if (almutem.winner !== undefined) {
    rows.push([
      "尊贵主星",
      literal(almutem.winner) + (totals.length ? "（" + totals.map(([k, v]) => k + " " + literal(v)).join("、") + "）" : ""),
    ]);
  }
  for (const item of list(result.extraLots)) {
    const lot = object(item);
    rows.push([
      "阿拉伯点 " + (lot.id !== undefined ? literal(lot.id) : literal(lot.label)),
      literal(lot.sign) + (lot.lon !== undefined ? " · " + literal(lot.lon) : ""),
    ]);
  }
  for (const item of list(result.fixedStarHits)) {
    const hit = object(item);
    const orb = typeof hit.orb === "number" ? hit.orb.toFixed(3) : literal(hit.orb);
    rows.push([
      "恒星 " + literal(hit.star),
      (hit.cn !== undefined ? literal(hit.cn) + " · " : "") +
        (hit.point !== undefined ? "合 " + literal(hit.point) + " · " : "") +
        "容许度 " + orb,
    ]);
  }
  return rows;
}

export function AstroAnalysisBoard({ chart, result }: { chart?: unknown; result: Record<string, unknown> }) {
  void chart;
  const rows = factRows(result);
  if (!rows.length) {
    return (
      <ResultShell kind="analysis" as="main" rootClassName="xuanyu-kinastro-board" ariaLabel="分析盘结果">
        <SharedCard as="section" size="sm" className={`${INFO_CARD} result-block xy-result-block`} data-testid="analysis-conclusion">
          <SectionHeader title="分析盘暂无数据" titleAs="h3" />
          <p role="status">
            当前星盘尚未生成格局、尊贵主星、阿拉伯点或恒星分析数据，请先完成本命排盘后查看。
          </p>
        </SharedCard>
      </ResultShell>
    );
  }
  return (
    <ResultShell kind="analysis" as="main" rootClassName="xuanyu-kinastro-board" ariaLabel="分析盘结果">
      <SharedCard as="section" size="sm"
        className={`${INFO_CARD} result-block xy-result-block`}
        aria-label="分析盘结论"
        data-testid="analysis-conclusion"
      >
        <SectionHeader title="格局 · 尊贵 · 阿拉伯点 · 恒星" titleAs="h3" />
        <dl style={{ margin: 0 }}>
          {rows.map(([title, value], index) => (
            <KeyValueRow as="div" key={title + "-" + String(index)} label={title} value={value} />
          ))}
        </dl>
      </SharedCard>
      <Block title="格局" value={result.patterns} />
      <Block title="尊贵主星" value={result.almutem} />
      <Block title="阿拉伯点" value={result.extraLots} />
      <Block title="恒星命中" value={result.fixedStarHits} />
      <Block title="分布" value={result.distribution} />
      <Block title="气质" value={result.temperament} />
    </ResultShell>
  );
}
