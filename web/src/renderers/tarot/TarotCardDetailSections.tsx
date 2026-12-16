import React from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { ToastNotice } from "../../components/shared/ToastHost";
import {
  astroLine,
  cardMeaning,
  correspondenceSuffix,
} from "./engine/cardSchema.js";
import {
  minorScaleColor,
  SCALE_META,
  SCALE_ORDER,
  scaleColor,
} from "./engine/colorScales.js";
import {
  COURT_TITLE,
  decanMajors,
  ESOTERIC_TITLE_MAJOR,
  LETTER_META,
  MAJOR_ALIAS,
  MAJORS_CORR,
  pipDignity,
  PLANET_CN,
  SIGN_CN,
  signDateRange,
} from "./decks/correspondences.js";
import { traditionalMeaningOf } from "./decks/traditionalMeanings.js";
import { DOMAIN_CN, DOMAIN_KEYS, domainsOf, easternFigureOf } from "./decks/domainMeanings.js";
import { noteOf } from "./decks/cardNotes.js";
import { dualTrackOf } from "./decks/dualTrackMeanings.js";
import { questionsOf } from "./decks/questions22.js";
import { heroineOf } from "./decks/heroineNarrative.js";
import { reversalHintOf } from "./decks/reversalHints.js";
import { degreesMeaningOf } from "./decks/marseilleMeanings.js";
import {
  COURT_AGE,
  COURT_APPEARANCE,
  courtEieOf,
  courtZodiacOf,
  KNIGHT_VEHICLE,
} from "./decks/courtSystems.js";
import { decanTimingOf } from "./engine/timingMethods.js";
import type { SourceDeck } from "./starqueNativeContract";
import type { TarotCardRecord } from "./tarotTypes";
import { lookupRecord } from "./tarotRecordHelpers";

interface MajorCorrEntry {
  id: string;
  cn: string;
}

interface LetterMetaEntry {
  kind: string;
  sense: string;
  value: number | string;
  gift: string;
  gateway: string;
  note: string;
}

interface ScaleColorValue {
  hex: string;
  name?: string;
}

interface ScaleMetaEntry {
  label?: string;
}

export interface TarotDetailScaleEntry {
  sk: string;
  meta: ScaleMetaEntry | undefined;
  c: ScaleColorValue;
}

export interface TarotDetailReadingContext {
  positionMeaning?: string;
  meaning?: string;
  correspondence?: string;
  dignity?: string;
}

export interface TarotDetailViewOptions {
  variant?: string;
  astroModern?: boolean;
  courtElementSystem?: string;
  courtZodiacSystem?: string;
}

const MAJOR_BY_SID: Record<string, MajorCorrEntry> = {};
(MAJORS_CORR as MajorCorrEntry[]).forEach((m) => {
  MAJOR_BY_SID[m.id] = m;
});

export function computeCardScaleRow(card: TarotCardRecord, isMajor: boolean): TarotDetailScaleEntry[] {
  const scaleMetaMap = SCALE_META as Record<string, ScaleMetaEntry | undefined>;
  const rows: TarotDetailScaleEntry[] = [];
  for (const sk of SCALE_ORDER as string[]) {
    const color = (isMajor ? scaleColor(card, sk) : minorScaleColor(card, sk)) as ScaleColorValue | null | undefined;
    if (color) {
      rows.push({ sk, meta: scaleMetaMap[sk], c: color });
    }
  }
  return rows;
}

function kv(k: string, v: React.ReactNode) {
  if (!v) return null;
  return (
    <div className="tarot-detail-line" key={k}>
      <span className="tarot-detail-kv-key">{k}</span>
      <span className="tarot-detail-kv-val">{v}</span>
    </div>
  );
}

export function TarotDetailReadingSection({
  card,
  isMajor,
  reading,
  onOpenReading,
}: {
  card: TarotCardRecord;
  isMajor: boolean;
  reading?: TarotDetailReadingContext;
  onOpenReading?: () => void;
}) {
  const trad = traditionalMeaningOf(card) as { up?: string; rev?: string } | null;
  const dual = dualTrackOf(card) as { general?: string; relation?: string; reversed?: string; retreatTo?: string } | null;
  const rxHint = reversalHintOf(card) as string | null;
  const heroine = isMajor ? (heroineOf(card) as string | null) : null;
  const note = noteOf(card) as { reverseImage?: string } | null;

  return (
    <>
      {reading && (
        <section className="tarot-detail-card-box is-featured" aria-label="当前牌阵读法">
          <div className="tarot-detail-card-title">当前牌阵读法</div>
          {kv("牌位", reading.positionMeaning)}
          {kv("牌义", reading.meaning)}
          {kv("进阶对应", reading.correspondence)}
          {kv("尊位", reading.dignity)}
          {onOpenReading && (
            <div className="pt-2">
              <ShadcnButton
                type="button"
                size="xs"
                variant="outline"
                onClick={onOpenReading}
                aria-label="在透镜中查看此牌"
              >
                查看牌阵判读
              </ShadcnButton>
            </div>
          )}
        </section>
      )}

      <section id="tarot-sec-four" className="tarot-detail-card-box">
        <div className="tarot-detail-card-title">牌义四轨</div>
        {kv("逐牌义", cardMeaning(card, false, "manual", "stored") as string | null)}
        {kv("逐牌义·逆", card.meaningsManual ? card.meaningsManual.rev : null)}
        {kv("Waite 1911", cardMeaning(card, false, "waite", "stored") as string | null)}
        {kv("数字度(马赛)", degreesMeaningOf(card) as string | null)}
        {trad ? kv("传统义(十八九世纪法系)", trad.up) : null}
        {trad ? kv("传统义·逆", trad.rev) : null}
      </section>

      {dual && (
        <section id="tarot-sec-dual" className="tarot-detail-card-box">
          <div className="tarot-detail-card-title">双轨读法(大体 / 两性)</div>
          {kv("大体上", dual.general)}
          {kv("两性关系上", dual.relation)}
          {kv("倒立时", dual.reversed)}
          {kv("回退所指", dual.retreatTo)}
        </section>
      )}

      {(rxHint || heroine || (note && note.reverseImage)) && (
        <section id="tarot-sec-rx" className="tarot-detail-card-box">
          <div className="tarot-detail-card-title">逆位多视角</div>
          {kv("通则速查", rxHint)}
          {kv("图像演绎", note && note.reverseImage)}
          {kv("旅程叙事", heroine)}
        </section>
      )}
    </>
  );
}

export function TarotDetailEsotericSection({
  card,
  deck,
  isMajor,
  isCourt,
  view,
  scaleRow,
}: {
  card: TarotCardRecord;
  deck: SourceDeck | null | undefined;
  isMajor: boolean;
  isCourt: boolean;
  view: TarotDetailViewOptions;
  scaleRow: TarotDetailScaleEntry[];
}) {
  const lm = isMajor ? lookupRecord<LetterMetaEntry>(LETTER_META, card.sid) : undefined;
  const dm = decanMajors(card) as { majors?: string[]; kind?: string } | null;
  const dig = pipDignity(card) as { label?: string } | null;
  const dmNames =
    dm && dm.majors && dm.majors.length
      ? dm.majors
          .map((sid) => MAJOR_BY_SID[sid]?.cn ?? sid)
          .join(" + ")
      : null;
  const courtSuitTitles = lookupRecord<Record<string, string>>(COURT_TITLE, card.suit);
  const esotericTitle = isMajor
    ? lookupRecord<string>(ESOTERIC_TITLE_MAJOR, card.sid)
    : isCourt
      ? lookupRecord<string>(courtSuitTitles, card.court)
      : card.decanTitle && typeof card.number === "number" && card.number >= 2
        ? `Lord of ${card.decanTitle}`
        : null;
  const astroSignCn = isMajor ? lookupRecord<string>(SIGN_CN, card.astro) : undefined;
  const astroPlanetCn = isMajor ? lookupRecord<string>(PLANET_CN, card.astro) : undefined;
  const courtAge = lookupRecord<string>(COURT_AGE, card.court);
  const courtAppearance = lookupRecord<string>(COURT_APPEARANCE, card.suit);
  const knightVehicle = card.court === "knight" ? lookupRecord<string>(KNIGHT_VEHICLE, card.suit) : undefined;

  return (
    <section id="tarot-sec-corr" className="tarot-detail-card-box">
      <div className="tarot-detail-card-title">对应复合</div>
      {kv(
        "占象",
        card.arcana !== "blank"
          ? `${astroLine(card, deck, view.variant, view.astroModern, {
              elementSystem: view.courtElementSystem,
              zodiacSystem: view.courtZodiacSystem,
            })}${correspondenceSuffix(card, view.variant)}`
          : null,
      )}
      {kv("秘传称号", esotericTitle)}
      {lm
        ? kv(
            "字母",
            `${card.hebrew}(${lm.kind}字母)·义「${lm.sense}」·数值 ${lm.value}·天赋「${lm.gift}」·门户 ${lm.gateway}·音 ${lm.note}`,
          )
        : null}
      {kv("历史别名", isMajor ? lookupRecord<string>(MAJOR_ALIAS, card.sid) : null)}
      {kv("东方对应人物", easternFigureOf(card) as string | null)}
      {kv(
        "大牌读小牌",
        dmNames
          ? `${dmNames}${
              dm?.kind === "decan"
                ? "(旬星二连)"
                : dm?.kind === "span"
                  ? "(跨段二连)"
                  : "(象限三连)"
            }`
          : null,
      )}
      {kv("行星尊贵", dig ? dig.label : null)}
      {kv("计时对应", decanTimingOf(card) as string | null)}
      {astroSignCn
        ? kv("星座区间", `${astroSignCn}座 ${signDateRange(card.astro) || ""}`)
        : null}
      {astroPlanetCn ? kv("行星", astroPlanetCn) : null}
      {isCourt
        ? kv(
            "宫廷",
            `${courtEieOf(card, view.courtElementSystem)} · ${courtZodiacOf(
              card,
              view.courtZodiacSystem,
            )} · ${courtAge} · ${courtAppearance}${knightVehicle ? ` · ${knightVehicle}` : ""}`,
          )
        : null}
      {scaleRow.length > 0 ? (
        <div className="tarot-detail-scale-grid" aria-label="金色黎明四色阶">
          {scaleRow.map((x) => (
            <div key={x.sk} className="tarot-detail-scale-row">
              <span className="scale-color-chip" style={{ background: x.c.hex }} />
              <span className="tarot-detail-scale-label">{x.meta?.label}</span>
              <span className="tarot-detail-scale-name">{x.c.name}</span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function TarotDetailGuidanceSection({ card }: { card: TarotCardRecord }) {
  const domains = domainsOf(card) as Record<string, string | undefined> | null;
  const domainLabels = DOMAIN_CN as Record<string, string>;
  const questions = questionsOf(card) as string[] | null;

  return (
    <>
      {domains ? (
        <section id="tarot-sec-domains" className="tarot-detail-card-box">
          <div className="tarot-detail-card-title">主题占断</div>
          <div className="tarot-detail-domain-grid">
            {(DOMAIN_KEYS as string[]).map((k) =>
              domains[k] ? (
                <div key={k} className="tarot-detail-domain-cell">
                  <span className="tarot-detail-domain-key">{domainLabels[k]}</span>
                  <p className="tarot-detail-domain-val">{domains[k]}</p>
                </div>
              ) : null,
            )}
          </div>
          {domains.health && (
            <div className="tarot-detail-note-muted">健康域为传统占验视角，非医疗建议。</div>
          )}
        </section>
      ) : null}

      {questions && questions.length > 0 ? (
        <section id="tarot-sec-questions" className="tarot-detail-card-box">
          <div className="tarot-detail-card-title">可就此牌自问</div>
          <ul className="tarot-detail-question-list">
            {questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {!domains && (!questions || questions.length === 0) ? (
        <section className="tarot-detail-card-box">
          <div className="tarot-detail-card-title">主题与自问</div>
          <p className="tarot-detail-note-muted">
            当前神谕牌系未配置独立分域词条，可结合「本阵与牌义」或「✦ 问 AI 此牌」深入延展。
          </p>
        </section>
      ) : null}
    </>
  );
}

export function TarotDetailNotesSection({
  card,
  personal,
  personalSaved,
  toastMsg,
  onPersonalChange,
  onSave,
  onClear,
  onConsumeToast,
}: {
  card: TarotCardRecord;
  personal: string;
  personalSaved: string;
  toastMsg: string;
  onPersonalChange: (value: string) => void;
  onSave: () => void;
  onClear: () => void;
  onConsumeToast: () => void;
}) {
  const note = noteOf(card) as { image?: string; symbols?: string[]; special?: string } | null;

  return (
    <>
      {note && (note.image || (note.symbols && note.symbols.length) || note.special) ? (
        <section id="tarot-sec-note" className="tarot-detail-card-box">
          <div className="tarot-detail-card-title">牌面笔记</div>
          {kv("图景", note.image)}
          {note.symbols && note.symbols.length ? kv("符号", note.symbols.join("、")) : null}
          {note.special ? <div className="tarot-detail-special">{note.special}</div> : null}
        </section>
      ) : null}

      <section id="tarot-sec-personal" className="tarot-detail-card-box">
        <div className="tarot-detail-card-title">个人牌义(仅存本机)</div>
        <ShadcnTextarea
          unstyled
          className="tarot-personal-textarea"
          aria-label="个人牌义"
          value={personal || ""}
          onChange={(e) => onPersonalChange(e.target.value)}
          placeholder="写下只属于你的这张牌——三层牌义模型的最外圈(共通→主流→个人)。"
          rows={3}
          maxLength={500}
        />
        <div className="tarot-detail-personal-actions">
          <ShadcnButton size="xs" type="button" onClick={onSave}>
            保存
          </ShadcnButton>
          {personalSaved ? (
            <ShadcnButton variant="outline" size="xs" type="button" onClick={onClear}>
              清除
            </ShadcnButton>
          ) : null}
          <ToastNotice message={toastMsg} onConsumed={onConsumeToast} />
        </div>
        <div className="tarot-detail-note-muted">
          个人义只适用于本人；代解他人时以解牌者义库为准。不入快照、不随案例同步。
        </div>
      </section>
    </>
  );
}
