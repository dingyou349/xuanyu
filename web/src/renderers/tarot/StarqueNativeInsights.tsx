import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useState, type ReactNode } from "react";
import { fetchFailed } from "../degradeCopy";
import {
  drawOrientation,
  nativeCardAstro,
  nativeCardKeywords,
  nativeCardManualMeaning,
  nativeCardName,
} from "./tarotCardFields";
import { fetchTarotCardMeaning } from "../../platform/tarot/nativeFineGrained";
import {
  Empty,
  errorText,
  field,
  fieldText,
  Missing,
  nameForDeck,
  nativeDeck,
  Panel,
  respectingMissing,
  StarqueReadingOnlyNotice,
} from "./starqueInsightPrimitives";
import type {
  TarotCardRecord,
  TarotDisplayRow,
  TarotDraw,
  TarotElementInteraction,
  TarotPlanetGroup,
  TarotReadingSummary,
  TarotSignGroup,
} from "./tarotTypes";

export {
  StarqueLenormand,
  StarqueOpening,
  StarquePairs,
  StarqueSpecialDraws,
  type StarqueOpeningNativeContext,
} from "./StarqueSpreadInsights";
export {
  StarqueBirthCards,
  StarqueTimingProbe,
  StarqueVerdict,
  StarqueVerdictProbe,
  YESNO_MODE_LABEL,
} from "./StarqueVerdictInsights";

function elementInteractionText(value: TarotElementInteraction | null | undefined): ReactNode {
  if (value === undefined || value === null) return <Missing />;
  const cn: Record<string, string> = { fire: "火", water: "水", air: "风", earth: "土" };
  const parts: string[] = [];
  const improve = Array.isArray(value.improve) ? value.improve : [];
  const worsen = Array.isArray(value.worsen) ? value.worsen : [];
  const missing = Array.isArray(value.missing) ? value.missing : [];
  if (improve.length) parts.push(`同类同现 ${improve.join("/")}=气机相生`);
  if (worsen.length) parts.push(`异类同现 ${worsen.join("/")}=相制费力`);
  if (missing.length && missing.length < 4) {
    parts.push(`缺${missing.map((item) => cn[item] || item).join("、")}=缺该性质`);
  }
  return parts.length ? parts.join("；") : "—";
}

export function StarqueSynthesis({
  summary,
  readingOnly = false,
  deckTitle,
}: {
  summary: TarotReadingSummary | null | undefined;
  readingOnly?: boolean;
  deckTitle?: string;
}) {
  if (!summary) {
    return (
      <div className="starque-insight-stack">
        {readingOnly ? (
          <StarqueReadingOnlyNotice what="综合" deckTitle={deckTitle} />
        ) : (
          <Empty message="当前牌组暂不提供综合分析。" />
        )}
      </div>
    );
  }

  const suits = summary.suitCount;
  const elems = summary.elemCount;
  const total = typeof summary.total === "number" ? summary.total : null;
  const majors = typeof summary.majors === "number" ? summary.majors : null;
  const pct = total !== null && total > 0 && majors !== null ? Math.round((100 * majors) / total) : null;
  const repMap = summary.repeats && typeof summary.repeats === "object" ? summary.repeats : null;
  const repKeys = repMap ? Object.keys(repMap) : null;
  const mode = summary.modeCount;
  const planetGroups = summary.planetGroups;
  const signGroups = summary.signGroups;
  const oddEven = summary.oddEven;
  const phase = summary.phaseTally;
  const activePassive = summary.activePassive;
  const reversalDiagnosis = summary.reversalDiagnosis;

  return (
    <div className="starque-insight-stack">
      <Panel title="花色 / 元素分布">
        <p>
          权杖 {field(suits?.wands)} · 圣杯 {field(suits?.cups)} · 宝剑 {field(suits?.swords)} · 钱币{" "}
          {field(suits?.pentacles)}
        </p>
        <p>
          大牌 {field(summary.majors)} · 宫廷 {field(summary.courts)} · 逆位 {field(summary.reversed)}
        </p>
        <p>
          火 {field(elems?.fire)} · 水 {field(elems?.water)} · 风 {field(elems?.air)} · 土 {field(elems?.earth)}
        </p>
        <p>总牌数 {field(summary.total)}</p>
      </Panel>

      <Panel title="主导与重点">
        <p>
          主导元素：
          {summary.domElement
            ? `${fieldText(summary.domElementCn || summary.domElement)}（${
                ({
                  fire: "行动/意志",
                  water: "情感/关系",
                  air: "思维/沟通",
                  earth: "物质/现实",
                } as Record<string, string>)[summary.domElement] || "暂无数据"
              }）`
            : field(summary.domElement)}
        </p>
        <p>
          大牌占比：
          {pct !== null
            ? `${pct}%${pct >= 50 ? "（命运/重大主题）" : ""}`
            : respectingMissing(summary.total, summary.majors)}
        </p>
        <p>大牌比例注：{field(summary.majorRatioNote)}</p>
        <p>
          正位 {total !== null && typeof summary.reversed === "number" ? total - summary.reversed : field(undefined)}
          {" · "}逆位 {field(summary.reversed)}
        </p>
        <p>逆位诊断：{field(reversalDiagnosis?.note)}</p>
        <p>
          极性：
          {activePassive
            ? `阳(火风) ${fieldText(activePassive.yang)} · 阴(水土) ${fieldText(activePassive.yin)} → ${fieldText(activePassive.verdict)}`
            : field(activePassive)}
        </p>
        <p>
          重复数字：
          {repKeys === null || !repMap
            ? field(summary.repeats)
            : repKeys.length
              ? `${repKeys.map((key) => `${key}×${fieldText(repMap[key])}`).join("、")}（该数字原型被强调）`
              : "—"}
        </p>
      </Panel>

      <Panel title="占星与四要素判定">
        <p>
          三态：
          {mode
            ? `本位(发起) ${fieldText(mode["本位"])} · 固定(坚持) ${fieldText(mode["固定"])} · 变动(变通) ${fieldText(mode["变动"])}`
            : field(mode)}
        </p>
        <p>
          行星主题线：
          {planetGroups === undefined ? (
            <Missing />
          ) : Array.isArray(planetGroups) ? (
            planetGroups.length ? (
              (planetGroups as TarotPlanetGroup[])
                .map((group) => `${fieldText(group.cn)}×${fieldText(group.count)}（${fieldText(group.theme)}）`)
                .join("、")
            ) : (
              "—"
            )
          ) : (
            field(planetGroups)
          )}
        </p>
        <p>
          星座聚集：
          {signGroups === undefined ? (
            <Missing />
          ) : Array.isArray(signGroups) ? (
            signGroups.length ? (
              (signGroups as TarotSignGroup[])
                .map((group) => `${fieldText(group.cn)}×${fieldText(group.count)}（${fieldText(group.brief)}）`)
                .join("、")
            ) : (
              "—"
            )
          ) : (
            field(signGroups)
          )}
        </p>
        <p>
          奇偶：
          {oddEven ? `奇(行动) ${fieldText(oddEven.odd)} · 偶(承受) ${fieldText(oddEven.even)}` : field(oddEven)}
        </p>
        <p>
          旬相：
          {phase
            ? `初发 ${fieldText(phase["上升(初发)"])} · 全盛 ${fieldText(phase["续座(全盛)"])} · 收变 ${fieldText(phase["下降(收变)"])}`
            : field(phase)}
        </p>
        <p>四要素互动(简法)：{elementInteractionText(summary.elementInteraction)}</p>
      </Panel>
    </div>
  );
}

type MeaningProbeRow = { status: "pending" | "ok" | "error"; meaning?: string; error?: string };
const WAITE_REFERENCE_DECKS = new Set([
  "rws", "tdm", "thoth", "golden_dawn", "bota", "wirth", "egyptian", "etteilla", "visconti", "minchiate",
]);

/** 牌义页：展示全部抽牌，字段严格取原生 keywords_* / meaningsManual / astro。
 *  nativeMeaning 存在时额外提供 tarot/card-meaning 的「当前系统 + 逆位读法」逐牌释义；
 *  该数据 full-report 只以文本表格出现、没有结构化字段，故不属于重复请求。 */
export function StarqueMeanings({
  draws,
  showReversals = true,
  showCorrespondence = true,
  showDignities = false,
  onOpenDetail,
  nativeMeaning,
  displayRows,
  deckId,
}: {
  draws: TarotDraw[];
  deckId?: string;
  showReversals?: boolean;
  showCorrespondence?: boolean;
  showDignities?: boolean;
  onOpenDetail?: (card: TarotCardRecord) => void;
  nativeMeaning?: { settings: Record<string, unknown> } | null;
  displayRows?: TarotDisplayRow[];
}) {
  const [meaningProbe, setMeaningProbe] = useState<Record<number, MeaningProbeRow>>({});
  const [meaningBusy, setMeaningBusy] = useState(false);
  if (!Array.isArray(draws) || draws.length === 0) {
    return <Empty message="尚未抽牌。" />;
  }
  const effective = nativeMeaning?.settings || {};
  const system = typeof effective.meaningSystem === "string" ? effective.meaningSystem : "manual";
  const reversalMode = typeof effective.reversalMode === "string" ? effective.reversalMode : "stored";
  const runMeanings = async () => {
    if (!nativeMeaning || meaningBusy) return;
    setMeaningBusy(true);
    setMeaningProbe(Object.fromEntries(draws.map((_, index) => [index, { status: "pending" as const }])));
    await Promise.all(
      draws.map(async (draw, index) => {
        const cardId = Number(draw?.cardId ?? draw?.card?.id);
        if (!Number.isInteger(cardId)) {
          setMeaningProbe((prev) => ({ ...prev, [index]: { status: "error", error: "牌面数据异常" } }));
          return;
        }
        try {
          const result = await fetchTarotCardMeaning({
            cardId,
            system,
            reversalMode,
            reversed: draw?.isReversed === true,
          });
          setMeaningProbe((prev) => ({ ...prev, [index]: { status: "ok", meaning: result.meaning } }));
        } catch (error) {
          setMeaningProbe((prev) => ({
            ...prev,
            [index]: { status: "error", error: errorText(error) },
          }));
        }
      }),
    );
    setMeaningBusy(false);
  };
  return (
    <div className="starque-meanings">
      <SharedTable
        density="compact"
        containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }}
        className="starque-meanings-table"
      >
        <thead>
          <tr>
            <th>牌</th>
            {showReversals ? <th>正逆</th> : null}
            {showCorrespondence ? <th>对应</th> : null}
            {showDignities ? <th>尊位</th> : null}
            <th>关键义</th>
          </tr>
        </thead>
        <tbody>
          {draws.map((draw, index) => {
            const card: TarotCardRecord = draw?.card || {};
            const reversed = draw?.isReversed === true;
            const keywords = nativeCardKeywords(card, reversed);
            const manual = nativeCardManualMeaning(card, reversed);
            const astro = nativeCardAstro(card);
            const orientation = drawOrientation(draw);
            const overlay = draw?.overlay;
            const row = displayRows?.[index];
            const display = row && row.cardId === card.id ? row : undefined;
            return (
              <tr key={`native-meaning-${index}-${draw?.cardId ?? card.id ?? index}`}>
                <td>
                  <ShadcnButton
                    unstyled
                    type="button"
                    className="tarot-card-name-link"
                    onClick={() => onOpenDetail?.(card)}
                    title="打开此牌全景档案"
                  >
                    {display?.nameCn || nativeCardName(card)}
                    {card.symbol ? ` ${card.symbol}` : ""}
                  </ShadcnButton>
                  {overlay?.card ? (
                    <div className="starque-overlay-row">
                      盖：{nameForDeck(overlay.card, nativeDeck(deckId))}（{drawOrientation(overlay)}）—{" "}
                      {display?.overlayMeaning ||
                        nativeCardKeywords(overlay.card, overlay.isReversed === true).join("、") ||
                        nativeCardManualMeaning(overlay.card, overlay.isReversed === true) ||
                        "暂无数据"}
                    </div>
                  ) : null}
                </td>
                {showReversals ? <td className={reversed ? "is-reversed" : ""}>{orientation}</td> : null}
                {showCorrespondence ? (
                  <td>
                    {display ? (
                      display.correspondence
                    ) : (
                      <>
                        {astro || <Missing />}
                        {card.element ? ` · ${card.element}` : ""}
                      </>
                    )}
                  </td>
                ) : null}
                {showDignities ? <td>{field(draw?.dignity?.strength)}</td> : null}
                <td>
                  <div className="starque-meaning-kws">
                    {display ? display.meaning || "—" : keywords.length ? keywords.join("、") : <Missing />}
                  </div>
                  {!display && (
                    <div className="starque-meaning-manual">逐牌义：{manual || <Missing />}</div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </SharedTable>
      {nativeMeaning ? (
        <div className="starque-insight-stack" aria-label="逐牌释义" style={{ marginTop: 10 }}>
          <Panel title="逐牌释义">
            <p>
              当前读法：{fieldText(system)} · {fieldText(reversalMode)}
              （含 13 种逆位读法，按实际正逆位实时解析）
            </p>
            <ShadcnButton
              unstyled
              type="button"
              className="pd-btn"
              disabled={meaningBusy}
              onClick={() => void runMeanings()}
            >
              {meaningBusy ? "推算中…" : "查看逐牌释义（当前读法）"}
            </ShadcnButton>
            {draws.map((draw, index) => {
              const row = meaningProbe[index];
              const name = `${nameForDeck(draw?.card, nativeDeck(deckId))}（${drawOrientation(draw)}）`;
              if (!row) return null;
              return (
                <p key={`native-meaning-probe-${index}-${draw?.cardId ?? index}`}>
                  <b>{name}</b>：
                  {row.status === "pending" ? "推算中…" : null}
                  {row.status === "error" ? fetchFailed(row.error) : null}
                  {row.status === "ok" ? row.meaning || "暂无数据" : null}
                </p>
              );
            })}
          </Panel>
        </div>
      ) : null}
      {deckId && (
        <p className="tarot-meaning-source">
          {WAITE_REFERENCE_DECKS.has(deckId)
            ? "牌义来自本项目内置牌库。部分基础释义参考 A.E. Waite《The Pictorial Key to the Tarot》(1911)。"
            : "牌义来自本项目内置牌库。"}
        </p>
      )}
    </div>
  );
}
