import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, ShieldCheck, UserRound } from "lucide-react";
import type { SourceDeck, StarqueSettings } from "./starqueNativeContract";
import type { TarotRitualProfile } from "./tarotRitualLineages";
import { resolveSignificatorSid } from "./engine/significator.js";
import { getDeckCards } from "./engine/deckRegistry.js";
import { displayNameCn } from "./engine/cardSchema.js";

const ZODIAC_OPTIONS: readonly { value: string; label: string }[] = [
  { value: "Aries", label: "白羊" },
  { value: "Taurus", label: "金牛" },
  { value: "Gemini", label: "双子" },
  { value: "Cancer", label: "巨蟹" },
  { value: "Leo", label: "狮子" },
  { value: "Virgo", label: "处女" },
  { value: "Libra", label: "天秤" },
  { value: "Scorpio", label: "天蝎" },
  { value: "Sagittarius", label: "射手" },
  { value: "Capricorn", label: "摩羯" },
  { value: "Aquarius", label: "水瓶" },
  { value: "Pisces", label: "双鱼" },
];

const COURT_GROUPS: readonly { suit: string; label: string; cards: readonly { sid: string; rank: string }[] }[] = [
  {
    suit: "wands",
    label: "权杖",
    cards: [
      { sid: "wands_page", rank: "侍从" },
      { sid: "wands_knight", rank: "骑士" },
      { sid: "wands_queen", rank: "王后" },
      { sid: "wands_king", rank: "国王" },
    ],
  },
  {
    suit: "cups",
    label: "圣杯",
    cards: [
      { sid: "cups_page", rank: "侍从" },
      { sid: "cups_knight", rank: "骑士" },
      { sid: "cups_queen", rank: "王后" },
      { sid: "cups_king", rank: "国王" },
    ],
  },
  {
    suit: "swords",
    label: "宝剑",
    cards: [
      { sid: "swords_page", rank: "侍从" },
      { sid: "swords_knight", rank: "骑士" },
      { sid: "swords_queen", rank: "王后" },
      { sid: "swords_king", rank: "国王" },
    ],
  },
  {
    suit: "pentacles",
    label: "钱币",
    cards: [
      { sid: "pentacles_page", rank: "侍从" },
      { sid: "pentacles_knight", rank: "骑士" },
      { sid: "pentacles_queen", rank: "王后" },
      { sid: "pentacles_king", rank: "国王" },
    ],
  },
];

export interface TarotRitualSignificatorBarProps {
  deck: SourceDeck;
  profile: TarotRitualProfile;
  settings: StarqueSettings;
  onChangeSetting: <K extends keyof StarqueSettings>(key: K, value: StarqueSettings[K]) => void;
}

/**
 * In-ritual Significator anchor selector:
 * - Mandatory expanded panel for Opening of the Key (Thoth / Golden Dawn)
 * - Featured Male (Card 1) / Female (Card 8) dual selector for Grand Etteilla
 * - Clean collapsible optional pill for other Tarot lineages supporting significators
 */
export function TarotRitualSignificatorBar({
  deck,
  profile,
  settings,
  onChangeSetting,
}: TarotRitualSignificatorBarProps) {
  const [expanded, setExpanded] = useState(false);

  const resolvedCard = useMemo(() => {
    const sid = resolveSignificatorSid(settings.sig);
    if (!sid) return null;
    const cards = getDeckCards(deck.id) as Array<{ sid?: string; name_cn?: string; symbol?: string }>;
    return cards.find((c) => c.sid === sid) || null;
  }, [deck.id, settings.sig]);

  if (!profile.supportsSignificator) return null;

  const resolvedLabel = resolvedCard
    ? `${displayNameCn(resolvedCard, deck) || resolvedCard.name_cn || ""}${
        resolvedCard.symbol ? ` ${resolvedCard.symbol}` : ""
      }`
    : "";

  const updateSig = (patch: Partial<StarqueSettings["sig"]>) => {
    onChangeSetting("sig", { ...settings.sig, ...patch });
  };

  // Grand Etteilla: authentic 18th-century dual querent cards (Card 1 Male / Card 8 Female)
  if (profile.isEtteillaDual) {
    const activeChoice =
      settings.sig.mode === "etteilla"
        ? settings.sig.gender === "female"
          ? "female"
          : "male"
        : "none";
    return (
      <div className="tarot-ritual-sig-card is-etteilla" data-testid="tarot-sig-etteilla">
        <div className="tarot-ritual-sig-head">
          <span className="tarot-ritual-sig-title">
            <UserRound size={14} aria-hidden="true" />
            <span>埃蒂拉双指示牌（问卜者锚点）</span>
          </span>
          {resolvedLabel ? <span className="tarot-ritual-sig-resolved">已立：{resolvedLabel}</span> : null}
        </div>
        <div className="tarot-ritual-chip-row" role="group" aria-label="选择埃蒂拉双指示牌">
          <button
            type="button"
            className={`tarot-ritual-chip${activeChoice === "none" ? " is-active" : ""}`}
            aria-pressed={activeChoice === "none"}
            onClick={() => updateSig({ mode: "none" })}
          >
            不设指示牌
          </button>
          <button
            type="button"
            className={`tarot-ritual-chip${activeChoice === "male" ? " is-active" : ""}`}
            aria-pressed={activeChoice === "male"}
            onClick={() => updateSig({ mode: "etteilla", gender: "male" })}
          >
            男问者 · 牌一
          </button>
          <button
            type="button"
            className={`tarot-ritual-chip${activeChoice === "female" ? " is-active" : ""}`}
            aria-pressed={activeChoice === "female"}
            onClick={() => updateSig({ mode: "etteilla", gender: "female" })}
          >
            女问者 · 牌八
          </button>
        </div>
      </div>
    );
  }

  const isOpen = profile.requiresSignificator || expanded;
  const activeMode = settings.sig.mode === "auto" || settings.sig.mode === "manual" ? settings.sig.mode : "none";

  if (!isOpen) {
    return (
      <div className="tarot-ritual-sig-collapsed" data-testid="tarot-sig-collapsed">
        <button
          type="button"
          className="tarot-ritual-chip"
          onClick={() => setExpanded(true)}
          aria-expanded={false}
        >
          <UserRound size={12} aria-hidden="true" />
          <span>{resolvedLabel ? `指示牌：${resolvedLabel}` : "指示牌：未设（可选）"}</span>
          <ChevronDown size={12} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div
      className={`tarot-ritual-sig-card${profile.requiresSignificator ? " is-required" : ""}${
        profile.requiresSignificator && !resolvedCard ? " is-missing" : ""
      }`}
      data-testid="tarot-sig-panel"
    >
      <div className="tarot-ritual-sig-head">
        <span className="tarot-ritual-sig-title">
          {resolvedCard ? <ShieldCheck size={14} aria-hidden="true" /> : <UserRound size={14} aria-hidden="true" />}
          <span>
            {profile.requiresSignificator
              ? "开钥必选 · 选定你的指示牌锚点"
              : "指示牌（代表问卜者，抽牌前独立立锚）"}
          </span>
        </span>
        <div className="tarot-ritual-sig-head-right">
          {resolvedLabel ? (
            <span className="tarot-ritual-sig-resolved">已立：{resolvedLabel}</span>
          ) : profile.requiresSignificator ? (
            <span className="tarot-ritual-sig-warn">请先选定</span>
          ) : null}
          {!profile.requiresSignificator ? (
            <button
              type="button"
              className="tarot-ritual-sig-collapse-btn"
              onClick={() => setExpanded(false)}
              aria-label="收起指示牌面板"
            >
              <ChevronUp size={13} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="tarot-ritual-chip-row" role="group" aria-label="指示牌选定方式">
        {!profile.requiresSignificator ? (
          <button
            type="button"
            className={`tarot-ritual-chip${activeMode === "none" ? " is-active" : ""}`}
            aria-pressed={activeMode === "none"}
            onClick={() => updateSig({ mode: "none" })}
          >
            不设
          </button>
        ) : null}
        <button
          type="button"
          className={`tarot-ritual-chip${activeMode === "manual" ? " is-active" : ""}`}
          aria-pressed={activeMode === "manual"}
          onClick={() =>
            updateSig({
              mode: "manual",
              manualId: settings.sig.manualId || "wands_king",
            })
          }
        >
          直选 16 宫廷牌
        </button>
        <button
          type="button"
          className={`tarot-ritual-chip${activeMode === "auto" ? " is-active" : ""}`}
          aria-pressed={activeMode === "auto"}
          onClick={() =>
            updateSig({
              mode: "auto",
              sign: settings.sig.sign || "Aries",
            })
          }
        >
          按星象推算
        </button>
        {profile.requiresSignificator ? (
          <button
            type="button"
            className={`tarot-ritual-chip${settings.ookTable === "sephira" ? " is-active" : ""}`}
            aria-pressed={settings.ookTable === "sephira"}
            onClick={() =>
              onChangeSetting("ookTable", settings.ookTable === "sephira" ? "standard" : "sephira")
            }
          >
            计数表：{settings.ookTable === "sephira" ? "生命树质点" : "标准古法"}
          </button>
        ) : null}
      </div>

      {activeMode === "manual" ? (
        <div className="tarot-ritual-court-grid" role="group" aria-label="十六张宫廷指示牌">
          {COURT_GROUPS.map((group) => (
            <div key={group.suit} className="tarot-ritual-court-col">
              <span className="tarot-ritual-court-suit">{group.label}</span>
              <div className="tarot-ritual-court-btns">
                {group.cards.map((item) => {
                  const active = settings.sig.manualId === item.sid;
                  return (
                    <button
                      key={item.sid}
                      type="button"
                      className={`tarot-ritual-court-btn${active ? " is-active" : ""}`}
                      aria-pressed={active}
                      onClick={() => updateSig({ mode: "manual", manualId: item.sid })}
                    >
                      {item.rank}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {activeMode === "auto" ? (
        <div className="tarot-ritual-auto-sig">
          <div className="tarot-ritual-chip-row" aria-label="性别与年龄段">
            <button
              type="button"
              className={`tarot-ritual-chip${settings.sig.gender !== "female" ? " is-active" : ""}`}
              onClick={() => updateSig({ mode: "auto", gender: "male" })}
            >
              男
            </button>
            <button
              type="button"
              className={`tarot-ritual-chip${settings.sig.gender === "female" ? " is-active" : ""}`}
              onClick={() => updateSig({ mode: "auto", gender: "female" })}
            >
              女
            </button>
            {[
              { label: "18岁以下", age: 16 },
              { label: "18–34岁", age: 28 },
              { label: "35岁以上", age: 38 },
            ].map((band) => {
              const curAge = settings.sig.age ?? 28;
              const active =
                (band.age < 18 && curAge < 18) ||
                (band.age >= 35 && curAge >= 35) ||
                (band.age >= 18 && band.age < 35 && curAge >= 18 && curAge < 35);
              return (
                <button
                  key={band.label}
                  type="button"
                  className={`tarot-ritual-chip${active ? " is-active" : ""}`}
                  onClick={() => updateSig({ mode: "auto", age: band.age })}
                >
                  {band.label}
                </button>
              );
            })}
          </div>
          <div className="tarot-ritual-zodiac-row" role="group" aria-label="太阳星座">
            {ZODIAC_OPTIONS.map((z) => {
              const active = settings.sig.sign === z.value;
              return (
                <button
                  key={z.value}
                  type="button"
                  className={`tarot-ritual-court-btn${active ? " is-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => updateSig({ mode: "auto", sign: z.value })}
                >
                  {z.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
