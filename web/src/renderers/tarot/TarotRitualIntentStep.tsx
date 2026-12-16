import React from "react";
import { AlertCircle, Hand, Shuffle, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  STARQUE_SPREADS,
  type SourceDeck,
  type StarqueSettings,
} from "./starqueNativeContract";
import type { TarotRitualProfile } from "./tarotRitualLineages";
import { resolveSignificatorSid } from "./engine/significator.js";
import { TarotRitualSignificatorBar } from "./TarotRitualSignificatorBar";

export interface TarotRitualIntentStepProps {
  deck: SourceDeck;
  spreadId: string;
  profile: TarotRitualProfile;
  settings: StarqueSettings;
  questionDraft: string;
  busy: boolean;
  onQuestionChange: (next: string) => void;
  onSelectSpread: (spreadId: string) => void;
  onChangeSetting: <K extends keyof StarqueSettings>(key: K, value: StarqueSettings[K]) => void;
  onStartShuffle: () => void;
  onOpenPhysicalEntry?: () => void;
}

function buildRitualFlowHint(profile: TarotRitualProfile, spreadLabel: string, spreadCount: number): string {
  if (profile.dealArchetype === "opening_of_key") {
    return `当前已选「${spreadLabel}」。选定指示牌后，你将亲手完成 78 张洗牌与 YHVH 四界切牌，随后逐步展开开钥五操作推演。`;
  }
  if (profile.dealArchetype === "first_reversal") {
    return `当前已选「${spreadLabel}」。洗牌切牌后，你将从牌堆顶逐张翻牌，直至翻出第一张逆位牌以揭示核心阻滞与能量深浅。`;
  }
  if (profile.dealArchetype === "grand_tableau") {
    return `当前已选「${spreadLabel}」（全副 36 张）。洗牌与左手切牌后，整副牌将按 8×4 宫格与命运四底牌逐行落阵。`;
  }
  if (profile.dealArchetype === "large_sequential") {
    return `当前已选「${spreadLabel}」（${spreadCount} 张大型阵）。洗切后可先凭直觉抽取核心锚牌，再顺次发满整座牌阵。`;
  }
  const shuffleWord =
    profile.shuffleStyle === "brassage"
      ? "桌面旋洗"
      : profile.shuffleStyle === "overhand"
        ? "过手洗牌"
        : "交错洗牌";
  const cutWord = profile.cutStyle === "left_hand_three" ? "左手三叠切牌" : "三叠切牌";
  const fingersNote = profile.usesFingers3Step ? "、翻转三枚命运之指" : "";
  return `当前已选「${spreadLabel}」（${spreadCount} 张）。随后你将亲手${shuffleWord}${fingersNote}、${cutWord}并从 ${profile.fanCardCount} 张牌扇中抽取每一张牌。`;
}

function formatQuickSpreadBadge(id: string, count: number): string {
  if (id === "opening_of_key") return "五操作";
  if (id === "first_reversal") return "首逆";
  return `${count}张`;
}

/**
 * Act 1 · Lineage-aware quiet intention, real spread shortcuts, inline Significator
 * anchor selector, reversal guard for First Reversal, and physical deck quick switch.
 */
export function TarotRitualIntentStep({
  deck,
  spreadId,
  profile,
  settings,
  questionDraft,
  busy,
  onQuestionChange,
  onSelectSpread,
  onChangeSetting,
  onStartShuffle,
  onOpenPhysicalEntry,
}: TarotRitualIntentStepProps) {
  const spread = STARQUE_SPREADS[spreadId];
  const spreadLabel = spread?.label || spreadId;
  const spreadCount = Math.max(1, spread?.count || 1);
  const resolvedSigSid = profile.supportsSignificator ? resolveSignificatorSid(settings.sig) : null;
  const blockedByMissingSig = profile.requiresSignificator && !resolvedSigSid;
  const needsAutoReversal = profile.requiresReversals && !settings.reversals;

  const handleStart = () => {
    if (blockedByMissingSig || busy) return;
    if (needsAutoReversal) {
      onChangeSetting("reversals", true);
    }
    onStartShuffle();
  };

  return (
    <div className="tarot-ritual-step-body" data-testid="tarot-intent-step">
      <div className="tarot-ritual-lineage-badge" data-testid="tarot-lineage-tag">
        <Sparkles size={12} aria-hidden="true" />
        <span>{profile.lineageTag}</span>
      </div>

      <h2 className="tarot-ritual-headline">{profile.headline}</h2>
      <p className="tarot-ritual-subtitle">
        {buildRitualFlowHint(profile, spreadLabel, spreadCount)}
      </p>

      <div className="tarot-ritual-intent-box">
        <Input
          unstyled
          type="text"
          className="tarot-ritual-question-field"
          aria-label="仪式占问主题"
          value={questionDraft}
          onChange={(e) => onQuestionChange(e.target.value)}
          placeholder="输入你想占问的事（选填，例如：这段合作未来三个月走势如何？）"
        />
        <div className="tarot-ritual-chip-row" aria-label="常见问事启发">
          {profile.quickPrompts.map((item) => (
            <button
              key={item.label}
              type="button"
              className="tarot-ritual-chip"
              onClick={() => {
                onQuestionChange(item.question);
                if (item.preferredSpread && deck.caps.spreads.includes(item.preferredSpread)) {
                  onSelectSpread(item.preferredSpread);
                }
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="tarot-ritual-chip-row" aria-label="常用仪式牌阵">
        {profile.quickSpreadIds.map((id) => {
          const item = STARQUE_SPREADS[id];
          if (!item) return null;
          const active = id === spreadId;
          return (
            <button
              key={id}
              type="button"
              className={`tarot-ritual-chip${active ? " is-active" : ""}`}
              aria-pressed={active}
              onClick={() => onSelectSpread(id)}
            >
              {item.label} · {formatQuickSpreadBadge(id, item.count)}
            </button>
          );
        })}
      </div>

      <TarotRitualSignificatorBar
        deck={deck}
        profile={profile}
        settings={settings}
        onChangeSetting={onChangeSetting}
      />

      {needsAutoReversal ? (
        <div className="tarot-ritual-guard-banner" role="status" data-testid="tarot-first-rev-guard">
          <AlertCircle size={14} aria-hidden="true" />
          <span>单张首逆占卜需要开启逆位，点击下方「开始洗牌」将自动为你开启逆位。</span>
        </div>
      ) : null}

      <div className="tarot-altar-actions">
        <button
          type="button"
          className="tarot-altar-ghost-btn is-primary tarot-ritual-start-btn"
          disabled={busy || blockedByMissingSig}
          onClick={handleStart}
        >
          <Shuffle size={15} aria-hidden="true" />
          <span>
            {blockedByMissingSig
              ? "请先在上方选定指示牌"
              : profile.shuffleStyle === "brassage"
                ? "开始旋洗 · 开启仪式"
                : profile.shuffleStyle === "overhand"
                  ? "开始过手洗牌 · 开启仪式"
                  : "开始洗牌 · 开启仪式"}
          </span>
        </button>

        {onOpenPhysicalEntry ? (
          <button
            type="button"
            className="tarot-altar-ghost-btn"
            disabled={busy}
            onClick={onOpenPhysicalEntry}
          >
            <Hand size={14} aria-hidden="true" />
            <span>我用实体牌抽 · 逐位录入</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
