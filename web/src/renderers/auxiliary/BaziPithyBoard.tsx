import { Search, X } from "lucide-react";
import { ResultFeedback } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEffect, useMemo, useState } from "react";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { StudioPlainInsightDeck } from "../../components/workbench/StudioPlainInsightDeck";
import { buildCnTraditionPlainModel } from "./cntraditionPlainInsights";
import { AuxiliaryReadingCard, auxiliaryReading } from "./AuxiliaryReading";
import {
  PITHY_GAN,
  PITHY_ZI,
  PITHY_SPECIAL_SECTIONS,
  loadBaziPithy,
  pithySectionLines,
  twoTextOneLine,
  type BaziPithy,
} from "./baziPithy";

type PithyCategory = "all" | "jue" | "nayin" | "wuxing" | "congge" | "other";

interface RuleBlock {
  id: string;
  title: string;
  description?: string;
  category: Exclude<PithyCategory, "all">;
  lines: string[];
}

const CATEGORY_OPTIONS: ReadonlyArray<{ key: PithyCategory; label: string }> = [
  { key: "all", label: "全部" },
  { key: "jue", label: "三字/四字诀" },
  { key: "nayin", label: "纳音断运" },
  { key: "wuxing", label: "五行颠倒" },
  { key: "congge", label: "从格" },
  { key: "other", label: "其余格局" },
];

/**
 * 辅助菜单 · 八字规则（原版 `components/commtools/BaziPithy.js`）。
 *
 * 原版面板从 `/common/pithy` 取断语表后按固定版式铺开：四柱加三垣（三字诀/四字诀）、
 * 日柱纳音见大运地支、五行颠倒，以及其余段落逐段成列。共用辅助阅读卡片，
 * 断语的分组、顺序和合并规则沿用原版 JSON，并支持即时关键词与分类速搜。
 */
function RuleSection({ title, description, lines }: { title: string; description?: string; lines: string[] }) {
  return (
    <AuxiliaryReadingCard title={title} description={description}>
      <ul className={auxiliaryReading.list}>
        {lines.map((line, index) => (
          <li key={`${index}-${line.slice(0, 8)}`} className={auxiliaryReading.item}>{line}</li>
        ))}
      </ul>
    </AuxiliaryReadingCard>
  );
}

function filterBlock(block: RuleBlock, needle: string, category: PithyCategory): RuleBlock | null {
  if (category !== "all" && block.category !== category) return null;
  if (!needle) return block;
  const titleMatches = block.title.toLowerCase().includes(needle) || (block.description?.toLowerCase().includes(needle) ?? false);
  if (titleMatches) return block;
  const matchedLines = block.lines.filter((line) => line.toLowerCase().includes(needle));
  return matchedLines.length > 0 ? { ...block, lines: matchedLines } : null;
}

export function BaziPithyBoard({ chart }: { chart?: unknown }) {
  void chart;
  const [pithy, setPithy] = useState<BaziPithy | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<PithyCategory>("all");

  useEffect(() => {
    let alive = true;
    loadBaziPithy()
      .then((value) => { if (alive) { setPithy(value); setError(""); } })
      .catch((err) => { if (alive) { setPithy(null); setError(err instanceof Error ? err.message : "八字规则加载失败"); } });
    return () => { alive = false; };
  }, []);

  const sections = useMemo(
    () => (pithy ? Object.keys(pithy).filter((key) => !PITHY_SPECIAL_SECTIONS.includes(key)) : []),
    [pithy],
  );

  const groupedBlocks = useMemo(() => {
    if (!pithy) return { core: [] as RuleBlock[], wuxing: null as RuleBlock | null, extra: [] as RuleBlock[] };
    const core: RuleBlock[] = [
      { id: "gan3", title: "天干三字诀", description: "四柱加三垣", category: "jue", lines: PITHY_GAN.map((gan) => pithy["三字诀"][gan]).filter(Boolean) },
      { id: "zi3", title: "地支三字诀", description: "四柱加三垣", category: "jue", lines: PITHY_ZI.map((zi) => pithy["三字诀"][zi]).filter(Boolean) },
      { id: "si4", title: "四字诀", description: "四柱加三垣", category: "jue", lines: PITHY_GAN.map((gan) => pithy["四字诀"]?.[gan]).filter(Boolean) },
      { id: "nayin", title: "日柱纳音见大运地支", category: "nayin", lines: Object.values(pithy["纳音断运"] || {}) },
    ];
    const wuxing: RuleBlock = {
      id: "wuxing",
      title: "五行颠倒",
      category: "wuxing",
      lines: Object.values(pithy["五行颠倒"] || {}).map((value) => (Array.isArray(value) ? value.join("，") : String(value))),
    };
    const extra: RuleBlock[] = [];
    for (const [key, value] of Object.entries(pithy["从格"] || {})) {
      if (value.length > 0) extra.push({ id: `congge-${key}`, title: key, category: "congge", lines: twoTextOneLine(value) });
    }
    for (const key of sections) {
      const value = pithy[key];
      if (Array.isArray(value) && value.length > 0) {
        extra.push({ id: `sec-${key}`, title: key, category: "other", lines: pithySectionLines(key, value as string[]) });
      }
    }
    return { core, wuxing, extra };
  }, [pithy, sections]);

  const needle = query.trim().toLowerCase();
  const isFiltering = Boolean(needle) || category !== "all";
  const visibleCore = useMemo(
    () => groupedBlocks.core.map((b) => filterBlock(b, needle, category)).filter((b): b is RuleBlock => Boolean(b)),
    [groupedBlocks.core, needle, category],
  );
  const visibleWuxing = useMemo(
    () => (groupedBlocks.wuxing ? filterBlock(groupedBlocks.wuxing, needle, category) : null),
    [groupedBlocks.wuxing, needle, category],
  );
  const visibleExtra = useMemo(
    () => groupedBlocks.extra.map((b) => filterBlock(b, needle, category)).filter((b): b is RuleBlock => Boolean(b)),
    [groupedBlocks.extra, needle, category],
  );
  const totalMatchedBlocks = visibleCore.length + (visibleWuxing ? 1 : 0) + visibleExtra.length;
  const totalMatchedLines =
    visibleCore.reduce((acc, b) => acc + b.lines.length, 0) +
    (visibleWuxing ? visibleWuxing.lines.length : 0) +
    visibleExtra.reduce((acc, b) => acc + b.lines.length, 0);

  const plainBundle = useMemo(
    () => buildCnTraditionPlainModel({ kind: "bazipithy", pithySummary: { loaded: Boolean(pithy), sectionCount: sections.length } }),
    [pithy, sections.length],
  );

  const body = !pithy ? (
    <div className={auxiliaryReading.page}>
      {error ? <ResultFeedback error={error} /> : (
        <ResultFeedback loading loadingText="正在读取断语表…" className={auxiliaryReading.feedback} />
      )}
    </div>
  ) : (
    <div className={`${auxiliaryReading.page} @container`}>
      <div className="flex flex-col gap-2.5 rounded-lg border border-xy-hairline bg-xy-surface p-3" role="search" aria-label="八字规则检索">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-xy-text-muted" aria-hidden="true" />
            <Input
              type="search"
              aria-label="搜索八字规则"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder="输入干支、格局、纳音或断语关键词即时筛选…"
              className="min-h-11 pl-8 pr-8 text-base sm:min-h-9 sm:text-sm"
            />
            {query ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="清空规则搜索"
                className="absolute right-1.5 top-1/2 -translate-y-1/2"
                onClick={() => setQuery("")}
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
          {isFiltering ? (
            <span role="status" className="text-xs text-xy-text-secondary tabular-nums">
              命中 {totalMatchedBlocks} 组 · {totalMatchedLines} 条
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="八字规则分类筛选">
          {CATEGORY_OPTIONS.map((opt) => (
            <Button
              key={opt.key}
              type="button"
              size="sm"
              variant={category === opt.key ? "default" : "outline"}
              aria-pressed={category === opt.key}
              className="min-h-11 text-xs sm:min-h-8"
              onClick={() => setCategory(opt.key)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      {totalMatchedBlocks === 0 ? (
        <div role="status" className="flex flex-col items-center gap-2 rounded-lg border border-xy-hairline bg-xy-surface p-6 text-center text-sm text-xy-text-secondary">
          <p className="m-0">未找到匹配「{query.trim() || CATEGORY_OPTIONS.find((c) => c.key === category)?.label}」的八字规则。</p>
          <Button type="button" variant="outline" size="sm" className="min-h-11 sm:min-h-8" onClick={() => { setQuery(""); setCategory("all"); }}>
            重置筛选
          </Button>
        </div>
      ) : (
        <>
          {visibleCore.length > 0 ? (
            <div className={`${auxiliaryReading.columns} @min-[52rem]:grid-cols-[1.25fr_0.9fr_0.9fr_1.2fr]`}>
              {visibleCore.map((block) => (
                <RuleSection key={block.id} title={block.title} description={block.description} lines={block.lines} />
              ))}
            </div>
          ) : null}
          {visibleWuxing ? (
            <RuleSection title={visibleWuxing.title} lines={visibleWuxing.lines} />
          ) : null}
          {visibleExtra.length > 0 ? (
            <div className={auxiliaryReading.columns}>
              {visibleExtra.map((block) => (
                <RuleSection key={block.id} title={block.title} lines={block.lines} />
              ))}
            </div>
          ) : null}
        </>
      )}
    </div>
  );

  return (
    <DualPersonaStudioFrame
      studio="cntradition"
      title="八字规则速查"
      testId="cntradition-bazipithy-dual-studio"
      guideSummary={plainBundle.model.guideLine}
      commandCenter={<span className="text-xs text-xy-text-secondary">{plainBundle.model.headline}</span>}
      getSummaryText={() => plainBundle.summaryText}
      aiPrompt={plainBundle.model.aiPrompts[0]?.prompt}
      plainDeck={({ setViewMode }) => (
        <StudioPlainInsightDeck
          model={plainBundle.model}
          onSwitchToPro={() => setViewMode("pro")}
          testId="cntradition-bazipithy-plain-deck"
        />
      )}
    >
      {body}
    </DualPersonaStudioFrame>
  );
}
