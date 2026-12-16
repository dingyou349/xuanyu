import { useMemo, useState } from "react";
import { ArrowLeftRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import { AspectIcon } from "../../components/shared/AspectIcon";
import {
  StudioReadingCard,
  StudioReadingDeck,
  type StudioReadingTabItem,
} from "../../components/workbench";
import type { CompareAspectRow } from "./RelativeComparePanel";
import {
  RELATIVE_MODE_GUIDE,
  extractComparePlainHighlights,
  type ComparePlainItem,
} from "./relativePlainCopy";

type ComparePlainTab = "harmonic" | "tension" | "ask";

const COMPARE_PLAIN_TABS: readonly StudioReadingTabItem<ComparePlainTab>[] = [
  { value: "harmonic", label: "默契亮点" },
  { value: "tension", label: "磨合提醒" },
  { value: "ask", label: "关系速问" },
];

export interface RelativeComparePlainDeckProps {
  outerName: string;
  innerName: string;
  side: "A" | "B";
  rows?: CompareAspectRow[];
  selectedPair?: [string, string] | null;
  onSelectPair?: (pair: [string, string] | null) => void;
  onHoverPair?: (pair: [string, string] | null) => void;
  onToggleSide: () => void;
  onSwitchPro: () => void;
  onAskPrompt: (prompt: string) => void;
}

export function RelativeComparePlainDeck({
  outerName,
  innerName,
  side,
  rows,
  selectedPair,
  onSelectPair,
  onHoverPair,
  onToggleSide,
  onSwitchPro,
  onAskPrompt,
}: RelativeComparePlainDeckProps) {
  const [tab, setTab] = useState<ComparePlainTab>("harmonic");
  const { harmonic, tension, all } = useMemo(
    () => extractComparePlainHighlights(rows, outerName, innerName),
    [rows, outerName, innerName],
  );

  const aiPrompts = useMemo(() => {
    const topHarmonic = harmonic
      .slice(0, 3)
      .map((i) => `${outerName}${i.outerLabel}${i.aspectText}${innerName}${i.innerLabel}`)
      .join("、");
    const topTension = tension
      .slice(0, 3)
      .map((i) => `${outerName}${i.outerLabel}${i.aspectText}${innerName}${i.innerLabel}`)
      .join("、");
    return [
      {
        id: "compare-overview",
        label: `解读 ${outerName} 对 ${innerName} 的牵引`,
        prompt: `请清晰解读比较盘中「${outerName}（外盘）」对「${innerName}（内盘）」的影响：重点说明情感吸引力、沟通方式与日常相处的感受${topHarmonic ? `（核心默契相位：${topHarmonic}）` : ""}。`,
      },
      {
        id: "compare-tension",
        label: "分析主要磨合点与化解建议",
        prompt: `请结合比较盘中「${outerName}」与「${innerName}」的紧密张力相位${topTension ? `（${topTension}）` : ""}，给出三条务实可落地的沟通与磨合建议。`,
      },
      {
        id: "compare-longterm",
        label: "这段关系的长期发展与互补点",
        prompt: `请综合「${outerName}」与「${innerName}」的双向比较盘实算接触（顺畅 ${harmonic.length} 组、张力 ${tension.length} 组），提炼彼此最值得珍惜的优势与长期经营提醒。`,
      },
    ];
  }, [harmonic, tension, outerName, innerName]);

  const renderList = (items: ComparePlainItem[], emptyText: string) => {
    if (!items.length) {
      return <p className="relative-plain-empty">{emptyText}</p>;
    }
    return (
      <div className="relative-plain-aspect-list">
        {items.slice(0, 10).map((item) => {
          const isSelected = Boolean(
            selectedPair && selectedPair[0] === item.outerId && selectedPair[1] === item.innerId,
          );
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={isSelected}
              className={`relative-plain-aspect-item is-${item.nature}${isSelected ? " is-selected" : ""}`}
              onMouseEnter={() => onHoverPair?.(item.pairTuple)}
              onMouseLeave={() => onHoverPair?.(null)}
              onClick={() => onSelectPair?.(isSelected ? null : item.pairTuple)}
            >
              <div className="relative-plain-aspect-head">
                <span className={`relative-partner-tag inline-flex items-center gap-1 ${side === "A" ? "is-a" : "is-b"}`}>
                  <PlanetIcon planet={item.outerId} size={13} />
                  <span>{outerName} · {item.outerLabel}</span>
                </span>
                <span className={`relative-aspect-pill inline-flex items-center gap-1 is-${item.nature}`}>
                  <AspectIcon aspect={item.aspectText} size={12} />
                  <span>{item.aspectText}</span>
                </span>
                <span className={`relative-partner-tag inline-flex items-center gap-1 ${side === "A" ? "is-b" : "is-a"}`}>
                  <PlanetIcon planet={item.innerId} size={13} />
                  <span>{innerName} · {item.innerLabel}</span>
                </span>
                <span className="relative-plain-orb xy-telemetry-num">误差 {item.delta.toFixed(2)}°</span>
              </div>
              <p className="relative-plain-aspect-desc">{item.meaning}</p>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <StudioReadingDeck<ComparePlainTab>
      testId="relative-compare-plain-deck"
      ariaLabel="比较盘简明合盘解读舱"
      hero={
        <StudioReadingCard
          eyebrow={RELATIVE_MODE_GUIDE.synastry.eyebrow}
          title={`${outerName} 影响 ${innerName}`}
          extra={
            <Button type="button" size="sm" variant="outline" onClick={onToggleSide}>
              <ArrowLeftRight size={13} aria-hidden="true" />
              <span>换看反向</span>
            </Button>
          }
        >
          <p className="relative-plain-lead">
            当前以内圈 <strong>{innerName}</strong> 为感受基底、外圈 <strong>{outerName}</strong> 为触动源；共检测到{" "}
            <strong className="xy-telemetry-num">{all.length}</strong> 组严格相位（顺畅{" "}
            <span className="relative-tone-good xy-telemetry-num">{harmonic.length}</span> · 磨合{" "}
            <span className="relative-tone-tension xy-telemetry-num">{tension.length}</span>）。
          </p>
        </StudioReadingCard>
      }
      tabs={COMPARE_PLAIN_TABS}
      activeTab={tab}
      onTabChange={setTab}
      tabsAriaLabel="比较盘简明解读页签"
      proSwitchPrompt={{
        text: "查看完整「相位 / 映点 / 中点」明细、容许度与星曜释义？",
        buttonLabel: "切换专业合盘",
        onSwitch: onSwitchPro,
      }}
    >
      {tab === "harmonic" && (
        <StudioReadingCard eyebrow="顺畅呼应" title={`默契亮点（${harmonic.length} 组）`}>
          {renderList(harmonic, "当前方向暂未检测到严格容许度（<1°）内的顺畅相位，可切换另一方向或切专业合盘查看映点与中点。")}
        </StudioReadingCard>
      )}
      {tab === "tension" && (
        <StudioReadingCard eyebrow="张力碰撞" title={`磨合提醒（${tension.length} 组）`}>
          {renderList(tension, "当前方向在严格容许度内无明显硬相位张力，整体能量干扰较小。")}
        </StudioReadingCard>
      )}
      {tab === "ask" && (
        <StudioReadingCard eyebrow="灵枢 AI · 关系速问" title="带着实算比较盘一键发问">
          <p className="relative-plain-lead">{RELATIVE_MODE_GUIDE.synastry.bestFor}</p>
          <div className="relative-plain-ai-list">
            {aiPrompts.map((chip) => (
              <Button
                key={chip.id}
                type="button"
                size="sm"
                variant="outline"
                className="relative-plain-ai-btn"
                onClick={() => onAskPrompt(chip.prompt)}
              >
                <Sparkles size={13} aria-hidden="true" />
                <span>{chip.label}</span>
              </Button>
            ))}
          </div>
        </StudioReadingCard>
      )}
    </StudioReadingDeck>
  );
}
