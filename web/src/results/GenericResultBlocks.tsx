import { lazy, useId, useState } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { DataView, LazyData } from "../components/result/DataView";
import { ManticResultSnapshotSink } from "../components/result/ManticResultSnapshotSink";
import { literal, object, type RecordData } from "../utils/resultValue";

const AstroWheel = lazy(() =>
  import("../renderers/astro/AstroWheel").then((m) => ({ default: m.AstroWheel })),
);

export const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function Block({ title, value }: { title: string; value: unknown }) {
  const headingId = useId();
  return (
    <section className="result-block xy-result-block" aria-labelledby={headingId}>
      <h3 id={headingId}>{title}</h3>
      <DataView value={value} label={title} />
    </section>
  );
}

/**
 * Responsive density switch for generic field blocks.
 *
 * Desktop/tablet keep every block visible and use the CSS grid for 1–3 columns.
 * On phones (<768px) only the two core blocks stay open; remaining blocks are
 * still rendered (never dropped) behind an explicit, keyboard-reachable
 * “更多” button so no real result data becomes unreachable.
 */
function useCompactResult(): boolean {
  return useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false);
}

export type ResultBlockSpec = { title: string; value: unknown };

export function ResultBlockGrid({
  blocks,
  compactLabel = "组详情",
}: {
  blocks: ResultBlockSpec[];
  compactLabel?: string;
}) {
  const compact = useCompactResult();
  const [expanded, setExpanded] = useState(false);
  const extraId = useId();
  if (!blocks.length) return null;
  const fold = compact && blocks.length > 2;
  const extra = fold ? blocks.slice(2) : [];
  return (
    <div
      className="xy-result-grid"
      data-result-grid={fold ? "compact" : "full"}
      data-result-density={compact ? "compact" : "full"}
    >
      {(fold ? blocks.slice(0, 2) : blocks).map((block, index) => (
        <Block key={`${block.title}-${index}`} title={block.title} value={block.value} />
      ))}
      {fold && (
        <>
          <div className="xy-result-more-row">
            <ShadcnButton
              unstyled
              type="button"
              className="xy-result-more-toggle"
              aria-expanded={expanded}
              aria-controls={extraId}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? "收起更多详情" : `更多 ${extra.length} ${compactLabel}`}
            </ShadcnButton>
          </div>
          <div
            id={extraId}
            className="xy-result-grid-extra"
            data-result-extra=""
            hidden={!expanded}
          >
            {extra.map((block, index) => (
              <Block key={`${block.title}-${index}`} title={block.title} value={block.value} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function Sections({ value }: { value: unknown }) {
  const sections = asArray(value);
  return (
    <div className="result-sections xy-result-sections" role="group" aria-label="结果分栏">
      {sections.map((s, i) => {
        const section = object(s);
        const title = literal(section.title) || `分栏 ${i + 1}`;
        const content =
          section.rows !== undefined
            ? section.rows
            : section.content !== undefined
              ? section.content
              : section.text !== undefined
                ? section.text
                : Object.keys(section).length > 1
                  ? Object.fromEntries(
                      Object.entries(section).filter(([k]) => k !== "title"),
                    )
                  : section;
        return i < 2 ? (
          <Block key={i} title={title} value={content} />
        ) : (
          <LazyData key={i} title={title} value={content} />
        );
      })}
    </div>
  );
}

function positions(value: unknown): RecordData[] {
  const v = object(value);
  const c = object(v.chart);
  const cc = object(c.chart);
  return asArray(v.positions || v.objects || c.objects || cc.objects)
    .map(object)
    .filter((p) => typeof p.lon === "number" && Number.isFinite(p.lon));
}

export function ChartView({ value, title }: { value: unknown; title: string }) {
  const points = positions(value);
  const shown = points.slice(0, 40);
  const root = object(value);
  const wrapped = object(root.chart);
  const nested = object(wrapped.chart);
  const houses = asArray(nested.houses || wrapped.houses || root.houses);
  const wheelData = {
    result: {
      chart: { objects: shown, houses },
      aspects: root.aspects || wrapped.aspects || nested.aspects,
    },
  };
  return (
    <section className="result-block">
      <h3>{title}</h3>
      {shown.length ? (
        <>
          <AstroWheel
            chartData={wheelData}
            ariaLabel={`${title}实际黄经`}
            orientationLon={180}
            settings={{ showAngles: false, showBounds: false, includeAxisObjects: true }}
          />
          <DataView
            label={title}
            value={points.map((p) => ({
              id: p.id,
              lon: p.lon,
              sign: p.sign,
              house: p.house,
            }))}
          />
        </>
      ) : (
        <p className="meta">暂无可绘制的星体位置数据。</p>
      )}
      {Boolean(object(value).aspects) && (
        <LazyData value={object(value).aspects} title="相位表" />
      )}
    </section>
  );
}

export const GENERIC_RESULT_ADAPTERS: Record<string, [string, string][]> = {
  wangji: [
    ["卦象", "raw"],
    ["历史", "history"],
    ["卦象状态", "xinyi"],
  ],
  wuzhao: [["五兆位置", "positions"]],
  taixuan: [
    ["太玄结构", "taixuan"],
    ["干支与农历", "ganzhi"],
  ],
  jingjue: [["荆诀结构", "jingjue"]],
  shenyishu: [
    ["季节", "season"],
    ["出生信息", "birth"],
  ],
  shaozi: [
    ["四柱", "pillars"],
    ["基础", "basic"],
  ],
  tieban: [
    ["四柱", "pillars"],
    ["铁板条目", "tieban"],
  ],
  fendjing: [["分定经", "fendjing"]],
  beiji: [["北极神数", "beiji"]],
  nanji: [["南极神数", "nanji"]],
  chunzi: [["蠢子数", "chunzi"]],
  xianqin: [
    ["宫位卡片", "palaceCards"],
    ["规则", "rules"],
  ],
  qizhengkin: [["星曜与宫位", "qizheng"]],
  "liureng-gods": [["六壬神将基础", "liureng"]],
  analysis: [
    ["格局", "patterns"],
    ["分布", "distribution"],
    ["尊贵", "almutem"],
    ["主题主星", "topicAlmuten"],
  ],
  zodiacalrelease: [["黄道释放时间层级", "zr"]],
  nongli: [
    ["农历日期", "date"],
    ["农历月日", "month"],
    ["农历日", "day"],
    ["四柱", "bazi"],
    ["节气", "jieqi"],
    ["节气间隔", "jiedelta"],
    ["真太阳时", "solarTime"],
  ],
};

export function GenericFallbackResult({ kind, result }: { kind: string; result: RecordData }) {
  const fields = GENERIC_RESULT_ADAPTERS[kind] || [];
  const fieldBlocks = fields
    .filter(([, key]) => result[key] !== undefined)
    .map(([title, key]) => ({ title, value: result[key] }));
  return (
    <>
      {["wuzhao", "taixuan", "jingjue", "shenyishu"].includes(kind) && (
        <ManticResultSnapshotSink kind={kind} result={result} />
      )}
      {fieldBlocks.length > 0 && <ResultBlockGrid blocks={fieldBlocks} />}
      <Sections value={result.sections} />
      {!fieldBlocks.length && !asArray(result.sections).length && (
        <Block title="排盘结果明细" value={result} />
      )}
    </>
  );
}
