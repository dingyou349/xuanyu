import React, { useMemo } from "react";
import { Sparkles } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { StudioReadingCard } from "../../components/workbench/StudioReadingDeck";
import { displayNameCn } from "./engine/cardSchema.js";
import { drawOrientation, nativeCardKeywords, nativeCardName } from "./tarotCardFields";
import type { NativeStarqueResult, SourceDeck } from "./starqueNativeContract";
import type { TarotDraw, TarotReadingSummary } from "./tarotTypes";

const ELEMENT_ROWS = [
  { key: "fire", label: "火 · 权杖", barClass: "is-fire" },
  { key: "water", label: "水 · 圣杯", barClass: "is-water" },
  { key: "air", label: "风 · 宝剑", barClass: "is-air" },
  { key: "earth", label: "土 · 星币", barClass: "is-earth" },
] as const;

function DrawTile({
  label,
  title,
  badge,
  desc,
  active,
  onClick,
}: {
  label: string;
  title: string;
  badge: string;
  desc?: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`tarot-picker-tile${active ? " is-selected" : ""}`} onClick={onClick}>
      <span className="tarot-picker-tile-copy">
        <span className="tarot-picker-tile-head">
          <span className="tarot-picker-tile-name">{label} · {title}</span>
          <span className="tarot-picker-trigger-badge">{badge}</span>
        </span>
        {desc ? <span className="tarot-picker-tile-desc">{desc}</span> : null}
      </span>
    </button>
  );
}

function computeEnergyMetrics(draws: readonly TarotDraw[], summary?: TarotReadingSummary | null) {
  const total = draws.length;
  let majors = 0;
  let courts = 0;
  let reversed = 0;
  const elem = { fire: 0, water: 0, air: 0, earth: 0 };

  for (const d of draws) {
    const c = d?.card || {};
    if (d?.isReversed) reversed += 1;
    if (c.arcana === "major" || (typeof c.arcana === "string" && c.arcana.endsWith("_trump"))) {
      majors += 1;
    }
    if (c.court) courts += 1;
    const rawElem = String(c.element || "").toLowerCase();
    if (rawElem === "fire" || c.suit === "wands") elem.fire += 1;
    else if (rawElem === "water" || c.suit === "cups") elem.water += 1;
    else if (rawElem === "air" || c.suit === "swords") elem.air += 1;
    else if (rawElem === "earth" || c.suit === "pentacles" || c.suit === "disks") elem.earth += 1;
  }

  const sElem = summary?.elemCount;
  const finalElem = {
    fire: typeof sElem?.fire === "number" ? sElem.fire : elem.fire,
    water: typeof sElem?.water === "number" ? sElem.water : elem.water,
    air: typeof sElem?.air === "number" ? sElem.air : elem.air,
    earth: typeof sElem?.earth === "number" ? sElem.earth : elem.earth,
  };
  const finalMajors = typeof summary?.majors === "number" ? summary.majors : majors;
  const finalCourts = typeof summary?.courts === "number" ? summary.courts : courts;
  const finalReversed = typeof summary?.reversed === "number" ? summary.reversed : reversed;
  const maxElem = Math.max(1, finalElem.fire, finalElem.water, finalElem.air, finalElem.earth);
  const majorPct = total > 0 ? Math.round((finalMajors / total) * 100) : 0;

  return {
    total,
    majors: finalMajors,
    majorPct,
    courts: finalCourts,
    upright: Math.max(0, total - finalReversed),
    reversed: finalReversed,
    elem: finalElem,
    maxElem,
  };
}

export interface TarotPlainSummaryTabProps {
  deck: SourceDeck;
  spreadLabel: string;
  question: string;
  result: NativeStarqueResult | null;
  viewResult: NativeStarqueResult | null;
  draws: TarotDraw[];
  selectedIdx: number;
  hasHiddenCards: boolean;
  revealedCount: number;
  revealedIndices: ReadonlySet<number> | null;
  busy: boolean;
  isTarotMethod: boolean;
  onSelectCard: (idx: number) => void;
  onRevealCard?: (idx: number) => void;
  onRevealAll?: () => void;
  onAskAiPrompt: (prompt: string) => void;
}

export function TarotPlainSummaryTab({
  deck,
  spreadLabel,
  question,
  result,
  viewResult,
  draws,
  selectedIdx,
  hasHiddenCards,
  revealedCount,
  revealedIndices,
  busy,
  isTarotMethod,
  onSelectCard,
  onRevealCard,
  onRevealAll,
  onAskAiPrompt,
}: TarotPlainSummaryTabProps) {
  const reading = viewResult?.reading || null;
  const structured = viewResult?.structured;
  const metrics = useMemo(
    () => computeEnergyMetrics(draws, structured?.summary || reading?.summary),
    [draws, structured?.summary, reading?.summary],
  );

  const verdictLabel = structured?.verdict?.label || "";
  const verdictNote = structured?.verdict?.note || "";
  const quintCard = structured?.quint?.card || structured?.verdict?.quint?.card;

  const domElemCn =
    structured?.summary?.domElementCn ||
    reading?.summary?.domElementCn ||
    (() => {
      const sorted = ELEMENT_ROWS.toSorted((a, b) => metrics.elem[b.key] - metrics.elem[a.key]);
      return metrics.elem[sorted[0].key] > 0 ? sorted[0].label.split(" ")[0] : "";
    })();

  const aiPrompts = useMemo(() => {
    const topic = question.trim() ? `关于「${question.trim()}」` : `结合这组「${spreadLabel}」牌阵`;
    return [
      { label: "综论牌阵", prompt: `${topic}，请用清晰通畅的语言帮我梳理整组牌面的核心结论与发展趋势。` },
      { label: "阻力与破局", prompt: `${topic}，目前最大的卡点或隐患藏在哪张牌里？我该如何化解破局？` },
      { label: "行动建议", prompt: `${topic}，请根据牌面给我 3 条具体可执行、接地气的近期行动建议。` },
    ];
  }, [question, spreadLabel]);

  if (!draws.length) {
    return (
      <div className="tarot-plain-stack">
        <StudioReadingCard title="等待开牌">
          <p className="tarot-inspector-pos-note">
            {busy ? "正在计算牌阵…" : "点击顶部「✦ 新占问」进入沉浸仪式摸牌，或点「重新洗牌」即刻出牌。"}
          </p>
        </StudioReadingCard>
      </div>
    );
  }

  if (hasHiddenCards) {
    return (
      <div className="tarot-plain-stack">
        <section className="tarot-verdict-hero" aria-label="等待揭牌提示">
          <span className="tarot-verdict-eyebrow">
            ✦ 仪式落阵完成 · 已揭晓 {revealedCount} / {draws.length} 张
          </span>
          <h4 className="tarot-verdict-headline">请轻触牌桌上的牌背逐张揭牌</h4>
          <p className="tarot-verdict-sub">
            为保留问牌悬念，未翻开牌面暂不剧透；全部揭牌后将立即解锁直断总览、能量结构与 AI 深度解牌。
          </p>
          {onRevealAll ? (
            <div className="pt-1">
              <ShadcnButton type="button" size="sm" variant="default" onClick={onRevealAll}>
                一键全翻（剩余 {draws.length - revealedCount} 张）
              </ShadcnButton>
            </div>
          ) : null}
        </section>

        <StudioReadingCard eyebrow="牌位揭晓进度" title="点击牌位或左侧牌背即可翻开">
          <div className="flex flex-col gap-1.5">
            {draws.map((d, idx) => {
              const isRev = revealedIndices === null || revealedIndices.has(idx);
              const row = viewResult?.displayRows?.[idx];
              const name = (row?.cardId === d.cardId && row?.nameCn) || displayNameCn(d.card, deck) || nativeCardName(d.card);
              return (
                <DrawTile
                  key={`${idx}-${d.cardId ?? idx}`}
                  label={d.position?.label || `牌位 ${idx + 1}`}
                  title={isRev ? name : "待揭晓"}
                  badge={isRev ? drawOrientation(d) : "点此翻牌"}
                  desc={d.position?.meaning}
                  active={idx === selectedIdx}
                  onClick={() => {
                    if (!isRev) onRevealCard?.(idx);
                    onSelectCard(idx);
                  }}
                />
              );
            })}
          </div>
        </StudioReadingCard>
      </div>
    );
  }

  return (
    <div className="tarot-plain-stack">
      <section className="tarot-verdict-hero" aria-label="核心结论概览">
        <span className="tarot-verdict-eyebrow">
          ✦ {spreadLabel}
          {question.trim() ? ` · 问：${question.trim()}` : ""}
        </span>
        <h4 className="tarot-verdict-headline">
          {verdictLabel
            ? `倾向参考：${verdictLabel}${domElemCn ? ` · ${domElemCn}元素主导` : ""}`
            : domElemCn
              ? `${domElemCn}元素主导 · 大牌占比 ${metrics.majorPct}%`
              : `${spreadLabel} · 共 ${metrics.total} 张牌`}
        </h4>
        {verdictNote ? <p className="tarot-verdict-sub">{verdictNote}</p> : null}
        {quintCard ? (
          <p className="tarot-verdict-sub">
            精华牌（整阵灵魂主线）：
            <strong>{displayNameCn(quintCard, deck) || nativeCardName(quintCard)}</strong>
          </p>
        ) : null}
      </section>

      <StudioReadingCard eyebrow="牌面能量结构" title="元素与正逆分布">
        <div className="tarot-energy-grid">
          <div className="tarot-energy-stat">
            <span className="tarot-energy-stat-label">大阿尔卡纳</span>
            <strong className="tarot-energy-stat-val">
              {metrics.majors} 张 ({metrics.majorPct}%)
            </strong>
          </div>
          <div className="tarot-energy-stat">
            <span className="tarot-energy-stat-label">正位 / 逆位</span>
            <strong className="tarot-energy-stat-val">
              {metrics.upright} 正 / {metrics.reversed} 逆
            </strong>
          </div>
          <div className="tarot-energy-stat">
            <span className="tarot-energy-stat-label">宫廷人物牌</span>
            <strong className="tarot-energy-stat-val">{metrics.courts} 张</strong>
          </div>
        </div>
        {isTarotMethod ? (
          <div className="tarot-element-bars mt-3" aria-label="四大元素能量分布">
            {ELEMENT_ROWS.map((row) => {
              const val = metrics.elem[row.key];
              const pct = Math.round((val / metrics.maxElem) * 100);
              return (
                <div key={row.key} className="tarot-element-row">
                  <span className="tarot-element-name">{row.label}</span>
                  <div className="tarot-element-track">
                    <div
                      className={`tarot-element-fill ${row.barClass}`}
                      style={{ width: `${val > 0 ? Math.max(12, pct) : 0}%` }}
                    />
                  </div>
                  <span className="tarot-element-count">{val}</span>
                </div>
              );
            })}
          </div>
        ) : null}
      </StudioReadingCard>

      <StudioReadingCard eyebrow="AI 深度解牌" title="带完整牌阵上下文追问">
        <div className="tarot-ai-prompt-list">
          {aiPrompts.map((item) => (
            <ShadcnButton
              key={item.label}
              type="button"
              size="xs"
              variant="outline"
              disabled={!result || busy}
              onClick={() => onAskAiPrompt(item.prompt)}
            >
              <Sparkles size={12} aria-hidden="true" />
              <span>{item.label}</span>
            </ShadcnButton>
          ))}
        </div>
      </StudioReadingCard>

      <StudioReadingCard eyebrow="牌位速览" title="点击任意牌位聚焦解读">
        <div className="flex flex-col gap-1.5">
          {draws.map((d, idx) => {
            const row = viewResult?.displayRows?.[idx];
            const name = (row?.cardId === d.cardId && row?.nameCn) || displayNameCn(d.card, deck) || nativeCardName(d.card);
            const kws = nativeCardKeywords(d.card, Boolean(d.isReversed)).slice(0, 3).join("、");
            return (
              <DrawTile
                key={`${idx}-${d.cardId ?? idx}`}
                label={d.position?.label || `牌位 ${idx + 1}`}
                title={name}
                badge={drawOrientation(d)}
                desc={kws || undefined}
                active={idx === selectedIdx}
                onClick={() => onSelectCard(idx)}
              />
            );
          })}
        </div>
      </StudioReadingCard>
    </div>
  );
}
