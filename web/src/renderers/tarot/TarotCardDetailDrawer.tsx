import { preferredScrollBehavior } from "@/design/motion";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
// @ts-nocheck
import React, { useState, useEffect, useLayoutEffect } from "react";
import { TechniqueGlassDialog } from "../../components/TechniqueGlassDialog";
import { XQToastNotice } from "../../components/xq-ui/XQToast";
import { TarotCardFacePreview } from "./TarotCardFacePreview";
import { useTarotPopupOrigin } from "./useTarotPopupOrigin";
import { sourceCardArtUrl } from "./starqueCardArt";
import { drawOrientation, nativeCardName } from "./tarotCardFields";
import {
  displayName,
  displayNameCn,
  astroLine,
  correspondenceSuffix,
  cardMeaning,
  isTrumpArcana,
} from "./engine/cardSchema.js";
import {
  scaleColor,
  minorScaleColor,
  SCALE_META,
  SCALE_ORDER,
} from "./engine/colorScales.js";
import {
  ESOTERIC_TITLE_MAJOR,
  COURT_TITLE,
  LETTER_META,
  MAJOR_ALIAS,
  decanMajors,
  pipDignity,
  signDateRange,
  MAJORS_CORR,
  SIGN_CN,
  PLANET_CN,
} from "./decks/correspondences.js";
import { traditionalMeaningOf } from "./decks/traditionalMeanings.js";
import {
  domainsOf,
  DOMAIN_KEYS,
  DOMAIN_CN,
  easternFigureOf,
} from "./decks/domainMeanings.js";
import { noteOf } from "./decks/cardNotes.js";
import { dualTrackOf } from "./decks/dualTrackMeanings.js";
import { questionsOf } from "./decks/questions22.js";
import { heroineOf } from "./decks/heroineNarrative.js";
import { reversalHintOf } from "./decks/reversalHints.js";
import { degreesMeaningOf } from "./decks/marseilleMeanings.js";
import {
  courtEieOf,
  courtZodiacOf,
  COURT_AGE,
  COURT_APPEARANCE,
  KNIGHT_VEHICLE,
} from "./decks/courtSystems.js";
import { decanTimingOf } from "./engine/timingMethods.js";
import {
  personalMeaningOf,
  savePersonalMeaning,
} from "./decks/personalMeanings.js";

const MAJOR_BY_SID: Record<string, any> = {};
MAJORS_CORR.forEach((m: any) => {
  MAJOR_BY_SID[m.id] = m;
});

const cardBoxStyle: React.CSSProperties = {
  border: "1px solid var(--border-gold, rgba(215, 173, 105, 0.22))",
  borderRadius: 10,
  padding: "10px 12px",
  marginBottom: 10,
  background: "var(--bg-surface, rgba(215, 173, 105, 0.04))",
};

const cardTitleStyle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 700,
  color: "var(--gold-primary)",
  marginBottom: 6,
};

const lineStyle: React.CSSProperties = {
  fontSize: 12.5,
  lineHeight: 1.75,
  color: "var(--text-primary)",
};

function kv(k: string, v: any) {
  if (!v) return null;
  return (
    <div style={lineStyle} key={k}>
      <span style={{ color: "var(--text-tertiary)", fontWeight: 500 }}>{k}：</span>
      {v}
    </div>
  );
}

export interface TarotCardDetailDrawerProps {
  card: any;
  deck: any;
  visible: boolean;
  opener?: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  onOpenReading?: () => void;
  draws?: any[];
  selectedIdx?: number;
  onSelectDraw?: (idx: number) => void;
  reading?: { positionMeaning?: string; meaning?: string; correspondence?: string; dignity?: string };
  view?: {
    variant?: string;
    astroModern?: boolean;
    courtElementSystem?: string;
    courtZodiacSystem?: string;
  };
}

export function TarotCardDetailDrawer(props: TarotCardDetailDrawerProps) {
  const open = Boolean(props.visible && props.card);
  const [lastOpen, setLastOpen] = useState<TarotCardDetailDrawerProps | null>(null);
  useLayoutEffect(() => { if (open) setLastOpen(props); }, [open, props]);
  const content = open ? props : lastOpen;
  return content ? <TarotCardDetailContent {...content} visible={open} onClose={props.onClose}
    onOpenChangeComplete={shown => { if (!shown) setLastOpen(null); }} /> : null;
}

function TarotCardDetailContent({
  card,
  deck,
  visible,
  opener,
  onOpenChangeComplete,
  onClose,
  onOpenReading,
  draws = [],
  selectedIdx = 0,
  onSelectDraw,
  reading,
  view = {},
}: TarotCardDetailDrawerProps & { onOpenChangeComplete: (open: boolean) => void }) {
  const [personalDraft, setPersonalDraft] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string>("");
  const popupRef = useTarotPopupOrigin(opener);

  useEffect(() => {
    setPersonalDraft(null);
  }, [card?.sid]);

  const v = view;
  const isMajor = isTrumpArcana(card.arcana);
  const isCourt = Boolean(card.court);
  const scaleRow = SCALE_ORDER.map((sk: string) => ({
    sk,
    meta: (SCALE_META as any)[sk],
    c: isMajor ? scaleColor(card, sk) : minorScaleColor(card, sk),
  })).filter((x: any) => x.c);

  const lm = isMajor ? (LETTER_META as any)[card.sid] : null;
  const trad = traditionalMeaningOf(card);
  const domains = domainsOf(card);
  const note = noteOf(card);
  const dual = dualTrackOf(card);
  const questions = questionsOf(card);
  const heroine = isMajor ? heroineOf(card) : null;
  const rxHint = reversalHintOf(card);
  const dm = decanMajors(card);
  const dig = pipDignity(card);
  const personalSaved = personalMeaningOf(card.sid);
  const personal = personalDraft === null ? personalSaved : personalDraft;

  const dmNames =
    dm && dm.majors && dm.majors.length
      ? dm.majors
          .map((sid: string) => {
            const m = MAJOR_BY_SID[sid];
            return m ? m.cn : sid;
          })
          .join(" + ")
      : null;

  const handleSave = () => {
    if (savePersonalMeaning(card.sid, personal)) {
      setPersonalDraft(null);
      setToastMsg("个人牌义已存本机");
    }
  };

  const handleClear = () => {
    if (savePersonalMeaning(card.sid, "")) {
      setPersonalDraft("");
      setToastMsg("已清除个人牌义");
    }
  };

  const scrollToSection = (secId: string) => {
    const el = document.getElementById(secId);
    if (el) {
      el.scrollIntoView({ behavior: preferredScrollBehavior(), block: "start" });
    }
  };

  const hasSpreadNav =
    Array.isArray(draws) && draws.length > 1 && typeof onSelectDraw === "function";
  const safeDrawIdx = hasSpreadNav
    ? Math.min(Math.max(0, selectedIdx), draws.length - 1)
    : 0;
  const currentDrawItem = draws[safeDrawIdx];
  const previewOrientation = currentDrawItem?.card === card ? drawOrientation(currentDrawItem) : undefined;

  return (
    <TechniqueGlassDialog
      open={visible}
      popupRef={popupRef}
      finalFocus={opener}
      onOpenChangeComplete={onOpenChangeComplete}
      label="单卡全景详情"
      className="tarot-card-detail-drawer"
      backdropClassName="tarot-card-detail-overlay"
      onClose={onClose}
    >
        <div className="tarot-drawer-grab-pill" aria-hidden="true" />
        <header className="tarot-card-detail-header">
          <div className="tarot-card-detail-title-group">
            <ShadcnButton unstyled
              type="button"
              className="tarot-card-detail-close-btn"
              onClick={onClose}
              aria-label="关闭详情面板"
            >
              ✕
            </ShadcnButton>
            <div className="min-w-0 grow">
              <div className="tarot-card-detail-title-text">
                {displayName(card, deck)}
                {card.symbol && (
                  <span style={{ opacity: 0.7, marginLeft: 6 }}>{card.symbol}</span>
                )}
              </div>
              {scaleRow.length > 0 && (
                <span className="tarot-card-detail-scales">
                  {scaleRow.map((x: any) => (
                    <span
                      key={x.sk}
                      title={`${x.meta?.label || ""} ${x.c?.name || ""}`}
                      className="scale-color-chip"
                      style={{ background: x.c.hex }}
                    />
                  ))}
                </span>
              )}
            </div>
            <TarotCardFacePreview name={displayNameCn(card, deck) || nativeCardName(card)}
              artUrl={sourceCardArtUrl(deck?.id, card)} symbol={card.symbol} orientation={previewOrientation} />
          </div>
        </header>

        {/* 同阵牌位无缝前后切换条 (支持在抽屉内直接翻阅牌阵中上一张/下一张牌) */}
        {hasSpreadNav && (
          <div className="tarot-drawer-spread-nav" role="navigation" aria-label="同牌阵卡牌切换">
            <ShadcnButton unstyled
              type="button"
              className="drawer-spread-step-btn"
              onClick={() =>
                onSelectDraw!((safeDrawIdx - 1 + draws.length) % draws.length)
              }
            >
              ‹ 上一牌位
            </ShadcnButton>
            <span className="drawer-spread-pos-badge">
              {`第 ${safeDrawIdx + 1}/${draws.length} 牌 · ${
                currentDrawItem?.position?.label || `牌位 ${safeDrawIdx + 1}`
              }（${
                currentDrawItem?.crossed
                  ? "横置"
                  : currentDrawItem?.isReversed
                  ? "逆位"
                  : "正位"
              }）`}
            </span>
            <ShadcnButton unstyled
              type="button"
              className="drawer-spread-step-btn"
              onClick={() => onSelectDraw!((safeDrawIdx + 1) % draws.length)}
            >
              下一牌位 ›
            </ShadcnButton>
          </div>
        )}

        {/* 8大解读维度快速锚点导航条 */}
        <nav className="tarot-drawer-section-tabs" aria-label="单卡详情章节速跳">
          <ShadcnButton unstyled type="button" className="drawer-sec-pill" onClick={() => scrollToSection("tarot-sec-corr")}>
            ✦ 对应
          </ShadcnButton>
          <ShadcnButton unstyled type="button" className="drawer-sec-pill" onClick={() => scrollToSection("tarot-sec-four")}>
            ✦ 四轨
          </ShadcnButton>
          {dual && (
            <ShadcnButton unstyled type="button" className="drawer-sec-pill" onClick={() => scrollToSection("tarot-sec-dual")}>
              ✦ 双轨
            </ShadcnButton>
          )}
          {domains && (
            <ShadcnButton unstyled type="button" className="drawer-sec-pill" onClick={() => scrollToSection("tarot-sec-domains")}>
              ✦ 主题
            </ShadcnButton>
          )}
          {(rxHint || heroine || (note && note.reverseImage)) && (
            <ShadcnButton unstyled type="button" className="drawer-sec-pill" onClick={() => scrollToSection("tarot-sec-rx")}>
              ✦ 逆位
            </ShadcnButton>
          )}
          {questions && questions.length > 0 && (
            <ShadcnButton unstyled type="button" className="drawer-sec-pill" onClick={() => scrollToSection("tarot-sec-questions")}>
              ✦ 自问
            </ShadcnButton>
          )}
          {note && (
            <ShadcnButton unstyled type="button" className="drawer-sec-pill" onClick={() => scrollToSection("tarot-sec-note")}>
              ✦ 图景
            </ShadcnButton>
          )}
          <ShadcnButton unstyled type="button" className="drawer-sec-pill" onClick={() => scrollToSection("tarot-sec-personal")}>
            ✦ 札记
          </ShadcnButton>
        </nav>

        <div className="tarot-card-detail-body">
          {reading && <section style={cardBoxStyle} aria-label="当前牌阵读法">
            <div style={cardTitleStyle}>当前牌阵读法</div>
            {kv("牌位", reading.positionMeaning)}
            {kv("牌义", reading.meaning)}
            {kv("进阶对应", reading.correspondence)}
            {kv("尊位", reading.dignity)}
            {onOpenReading && <ShadcnButton type="button" size="sm" variant="outline" className="mt-1.5"
              onClick={onOpenReading} aria-label="在透镜中查看此牌">查看牌阵判读</ShadcnButton>}
          </section>}
          {/* 1. 对应复合 */}
          <div id="tarot-sec-corr" style={cardBoxStyle}>
            <div style={cardTitleStyle}>对应复合</div>
            {kv(
              "占象",
              card.arcana !== "blank"
                ? `${astroLine(card, deck, v.variant, v.astroModern, {
                    elementSystem: v.courtElementSystem,
                    zodiacSystem: v.courtZodiacSystem,
                  })}${correspondenceSuffix(card, v.variant)}`
                : null
            )}
            {kv(
              "秘传称号",
              isMajor
                ? (ESOTERIC_TITLE_MAJOR as any)[card.sid]
                : isCourt
                ? (COURT_TITLE as any)[card.suit] &&
                  (COURT_TITLE as any)[card.suit][card.court]
                : card.decanTitle && card.number >= 2
                ? `Lord of ${card.decanTitle}`
                : null
            )}
            {lm
              ? kv(
                  "字母",
                  `${card.hebrew}(${lm.kind}字母)·义「${lm.sense}」·数值 ${lm.value}·天赋「${lm.gift}」·门户 ${lm.gateway}·音 ${lm.note}`
                )
              : null}
            {kv("历史别名", isMajor ? (MAJOR_ALIAS as any)[card.sid] : null)}
            {kv("东方对应人物", easternFigureOf(card))}
            {kv(
              "大牌读小牌",
              dmNames
                ? `${dmNames}${
                    dm.kind === "decan"
                      ? "(旬星二连)"
                      : dm.kind === "span"
                      ? "(跨段二连)"
                      : "(象限三连)"
                  }`
                : null
            )}
            {kv("行星尊贵", dig ? dig.label : null)}
            {kv("计时对应", decanTimingOf(card))}
            {isMajor && card.astro && (SIGN_CN as any)[card.astro]
              ? kv(
                  "星座区间",
                  `${(SIGN_CN as any)[card.astro]}座 ${
                    signDateRange(card.astro) || ""
                  }`
                )
              : null}
            {isMajor && card.astro && (PLANET_CN as any)[card.astro]
              ? kv("行星", (PLANET_CN as any)[card.astro])
              : null}
            {isCourt
              ? kv(
                  "宫廷",
                  `${courtEieOf(card, v.courtElementSystem)} · ${courtZodiacOf(
                    card,
                    v.courtZodiacSystem
                  )} · ${(COURT_AGE as any)[card.court]} · ${
                    (COURT_APPEARANCE as any)[card.suit]
                  }${
                    card.court === "knight"
                      ? ` · ${(KNIGHT_VEHICLE as any)[card.suit]}`
                      : ""
                  }`
                )
              : null}
          </div>

          {/* 2. 牌义四轨 */}
          <div id="tarot-sec-four" style={cardBoxStyle}>
            <div style={cardTitleStyle}>牌义四轨</div>
            {kv("逐牌义", cardMeaning(card, false, "manual", "stored"))}
            {kv(
              "逐牌义·逆",
              card.meaningsManual ? card.meaningsManual.rev : null
            )}
            {kv("Waite 1911", cardMeaning(card, false, "waite", "stored"))}
            {kv("数字度(马赛)", degreesMeaningOf(card))}
            {trad ? kv("传统义(十八九世纪法系)", trad.up) : null}
            {trad ? kv("传统义·逆", trad.rev) : null}
          </div>

          {/* 3. 双轨读法(大体 / 两性) */}
          {dual && (
            <div id="tarot-sec-dual" style={cardBoxStyle}>
              <div style={cardTitleStyle}>双轨读法(大体 / 两性)</div>
              {kv("大体上", dual.general)}
              {kv("两性关系上", dual.relation)}
              {kv("倒立时", dual.reversed)}
              {kv("回退所指", dual.retreatTo)}
            </div>
          )}

          {/* 4. 主题占断 */}
          {domains && (
            <div id="tarot-sec-domains" style={cardBoxStyle}>
              <div style={cardTitleStyle}>主题占断</div>
              {DOMAIN_KEYS.map((k: string) =>
                kv((DOMAIN_CN as any)[k], (domains as any)[k])
              )}
              {domains.health && (
                <div style={{ ...lineStyle, fontSize: 11, opacity: 0.6 }}>
                  健康域为传统占验视角，非医疗建议。
                </div>
              )}
            </div>
          )}

          {/* 5. 逆位多视角 */}
          {(rxHint || heroine || (note && note.reverseImage)) && (
            <div id="tarot-sec-rx" style={cardBoxStyle}>
              <div style={cardTitleStyle}>逆位多视角</div>
              {kv("通则速查", rxHint)}
              {kv("图像演绎", note && note.reverseImage)}
              {kv("旅程叙事", heroine)}
            </div>
          )}

          {/* 6. 可就此牌自问 */}
          {questions && questions.length > 0 && (
            <div id="tarot-sec-questions" style={cardBoxStyle}>
              <div style={cardTitleStyle}>可就此牌自问</div>
              {questions.map((q: string, i: number) => (
                <div style={lineStyle} key={i}>
                  · {q}
                </div>
              ))}
            </div>
          )}

          {/* 7. 牌面笔记 */}
          {note &&
            (note.image ||
              (note.symbols && note.symbols.length) ||
              note.special) && (
              <div id="tarot-sec-note" style={cardBoxStyle}>
                <div style={cardTitleStyle}>牌面笔记</div>
                {kv("图景", note.image)}
                {note.symbols && note.symbols.length
                  ? kv("符号", note.symbols.join("、"))
                  : null}
                {note.special && (
                  <div
                    style={{
                      ...lineStyle,
                      color: "var(--gold-primary)",
                    }}
                  >
                    {note.special}
                  </div>
                )}
              </div>
            )}

          {/* 8. 个人牌义(仅存本机) */}
          <div id="tarot-sec-personal" style={cardBoxStyle}>
            <div style={cardTitleStyle}>个人牌义(仅存本机)</div>
            <ShadcnTextarea unstyled
              className="tarot-personal-textarea"
              aria-label="个人牌义"
              value={personal || ""}
              onChange={(e) => setPersonalDraft(e.target.value)}
              placeholder="写下只属于你的这张牌——三层牌义模型的最外圈(共通→主流→个人)。"
              rows={3}
              maxLength={500}
            />
            <div style={{ marginTop: 6, display: "flex", gap: 8, alignItems: "center" }}>
              <ShadcnButton size="xs"
                type="button"
                onClick={handleSave}
              >
                保存
              </ShadcnButton>
              {personalSaved ? (
                <ShadcnButton variant="outline" size="xs"
                  type="button"
                  onClick={handleClear}
                >
                  清除
                </ShadcnButton>
              ) : null}
              <XQToastNotice message={toastMsg} onConsumed={() => setToastMsg("")} />
            </div>
            <div
              style={{
                ...lineStyle,
                fontSize: 11,
                opacity: 0.6,
                marginTop: 4,
              }}
            >
              个人义只适用于本人；代解他人时以解牌者义库为准。不入快照、不随案例同步。
            </div>
          </div>
        </div>
    </TechniqueGlassDialog>
  );
}
