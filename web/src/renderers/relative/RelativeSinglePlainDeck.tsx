import { useMemo } from "react";
import { ArrowLeftRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ZodiacIcon } from "../../components/shared/ZodiacIcon";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import { AspectIcon, MotionIcon, resolveAspectGlyph } from "../../components/shared/AspectIcon";
import { StudioReadingCard, StudioReadingDeck } from "../../components/workbench";
import {
  RELATIVE_MODE_GUIDE,
  extractDerivedSinglePlainSummary,
  type RelativeModeKey,
} from "./relativePlainCopy";

export interface RelativeSinglePlainDeckProps {
  mode: Extract<RelativeModeKey, "composite" | "davison" | "midpoint" | "marks">;
  chartData: unknown;
  personNames: [string, string];
  side?: "A" | "B";
  onSideChange?: (next: "A" | "B") => void;
  onSwitchPro: () => void;
  onAskPrompt: (prompt: string) => void;
}

export function RelativeSinglePlainDeck({
  mode,
  chartData,
  personNames,
  side = "A",
  onSideChange,
  onSwitchPro,
  onAskPrompt,
}: RelativeSinglePlainDeckProps) {
  const guide = RELATIVE_MODE_GUIDE[mode];
  const summary = useMemo(() => extractDerivedSinglePlainSummary(chartData), [chartData]);
  const activePerson = side === "A" ? personNames[0] : personNames[1];
  const otherPerson = side === "A" ? personNames[1] : personNames[0];

  const perspectiveTitle =
    mode === "marks"
      ? `${activePerson} 内心对这段关系的感受`
      : mode === "davison"
        ? `${activePerson} 在关系中的影响盘面`
        : `${personNames[0]} × ${personNames[1]} · ${guide.title}`;

  const aiPrompts = useMemo(() => {
    const anchorBrief = summary
      ? summary.anchors
          .filter((a) => a.item)
          .map((a) => `${a.item!.label}${a.item!.signZh}${a.item!.degText}${a.item!.houseText ? `(${a.item!.houseText})` : ""}`)
          .join("、")
      : "";
    return [
      {
        id: "single-core",
        label: `解读${guide.title}核心气质`,
        prompt: `请用通俗易懂的语言解读「${personNames[0]}」与「${personNames[1]}」的${guide.title}${guide.bidirectional ? `（当前视角：${activePerson}）` : ""}${anchorBrief ? `（实算核心落位：${anchorBrief}）` : ""}：说明这段关系的基调、情感需求与最突出的亮点。`,
      },
      {
        id: "single-advice",
        label: "给出当下最实用的相处建议",
        prompt: `请结合「${personNames[0]}」与「${personNames[1]}」的实算${guide.title}，提炼三条在日常沟通、信任建立与长期发展上最实用的建议。`,
      },
    ];
  }, [guide, personNames, activePerson, summary]);

  return (
    <StudioReadingDeck
      testId={`relative-${mode}-plain-deck`}
      ariaLabel={`${guide.title}简明解读舱`}
      proSwitchPrompt={{
        text: "查看完整星曜度分秒、十二宫头、古典格局、埃及界与宫制参数？",
        buttonLabel: "切换专业合盘",
        onSwitch: onSwitchPro,
      }}
    >
      <StudioReadingCard
        eyebrow={guide.eyebrow}
        title={perspectiveTitle}
        extra={
          guide.bidirectional && onSideChange ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onSideChange(side === "A" ? "B" : "A")}
            >
              <ArrowLeftRight size={13} aria-hidden="true" />
              <span>换看 {otherPerson}</span>
            </Button>
          ) : null
        }
      >
        <p className="relative-plain-lead">{guide.whatItShows}</p>
        <p className="relative-plain-callout">{guide.bestFor}</p>
      </StudioReadingCard>

      <StudioReadingCard
        eyebrow="四大核心星曜落位"
        title={summary ? `实算 ${summary.objectCount} 项星体核心提要` : "等待实算星盘就绪"}
      >
        {summary ? (
          <div className="relative-anchor-grid">
            {summary.anchors.map(({ key, title, item }) => (
              <div key={key} className="relative-anchor-box">
                <span className="relative-anchor-k inline-flex items-center gap-1">
                  <PlanetIcon planet={key} size={13} />
                  <span>{title.replace(/\s*[☉☽♀♂☿♃♄♅♆♇]\s*/g, "")}</span>
                </span>
                <strong className="relative-anchor-v">
                  {item ? (
                    <>
                      <ZodiacIcon sign={item.signId} variant="medallion" tone="element" size={24} />
                      <span>{item.signZh}座</span>
                    </>
                  ) : "暂无数据"}
                </strong>
                <small className="xy-telemetry-num">
                  {item ? (
                    <>
                      {item.degText}{item.houseText ? ` · ${item.houseText}` : ""}
                      {item.retrograde ? <> · <MotionIcon motion="retrograde" size={11} /></> : null}
                    </>
                  ) : "本盘未提供"}
                </small>
              </div>
            ))}
          </div>
        ) : (
          <p className="relative-plain-empty">当前盘面数据尚未返回，就绪后自动呈现核心落位。</p>
        )}
      </StudioReadingCard>

      {summary && summary.topAspects.length > 0 && (
        <StudioReadingCard eyebrow="盘内关键互动" title="容许度最紧的核心相位">
          <div className="relative-compact-aspect-list">
            {summary.topAspects.map((asp, idx) => {
              const firstToken = asp.aspectText.trim().split(/\s+/)[0] || "";
              const aspSpec = resolveAspectGlyph(firstToken);
              const aspectRest = aspSpec ? asp.aspectText.trim().slice(firstToken.length).trim() : asp.aspectText;
              return (
                <div key={`${asp.aLabel}-${asp.bLabel}-${idx}`} className={`relative-compact-aspect-row is-${asp.nature}`}>
                  <span className="relative-compact-aspect-main">
                    <strong>{asp.aLabel}</strong>
                    <span className={`relative-aspect-pill is-${asp.nature} inline-flex items-center gap-1`}>
                      {aspSpec ? <AspectIcon aspect={aspSpec.id} size={11} /> : null}
                      <span>{aspectRest || asp.aspectText}</span>
                    </span>
                    <strong>{asp.bLabel}</strong>
                  </span>
                  <span className="relative-plain-orb xy-telemetry-num">容许 {asp.orbText}</span>
                </div>
              );
            })}
          </div>
        </StudioReadingCard>
      )}

      <StudioReadingCard eyebrow="灵枢 AI · 快捷解盘" title="带着本盘实算数据一键追问">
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
    </StudioReadingDeck>
  );
}
