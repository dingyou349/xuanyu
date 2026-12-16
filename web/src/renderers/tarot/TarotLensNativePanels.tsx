import React from "react";
import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import type {
  NativeStarqueResult,
  NativeStarqueTab,
  StarqueSettings,
} from "./starqueNativeContract";
import {
  StarqueBirthCards,
  StarqueLenormand,
  StarqueMeanings,
  StarqueOpening,
  StarquePairs,
  StarqueSpecialDraws,
  StarqueSynthesis,
} from "./StarqueNativeInsights";
import { drawOrientation, nativeCardKeywords, nativeCardName } from "./tarotCardFields";
import { TarotDailyCard } from "./TarotDailyCard";
import {
  supportsCore78FineGrained,
  supportsOpeningOfKeyFineGrained,
} from "../../platform/tarot/nativeFineGrained";
import { renderMarkdownTable, summaryOverview } from "./tarotReportParsing";
import { TarotLensVerdictTab } from "./TarotLensVerdictTab";
import type { TarotCardRecord, TarotDraw, TarotReadingRecord } from "./tarotTypes";

export { parseReportSections } from "./tarotReportParsing";

export interface TarotLensNativeTabBodyProps {
  tab: NativeStarqueTab;
  reading: TarotReadingRecord | undefined;
  viewResult: NativeStarqueResult | undefined;
  draws: TarotDraw[];
  selected: TarotDraw | undefined;
  sections: Record<string, string>;
  tail: string;
  sourceReport: string | null | undefined;
  spreadId?: string;
  readingOnly: boolean;
  isTarot: boolean;
  showReversals: boolean;
  showDignities: boolean;
  settings: StarqueSettings;
  changeSetting: <K extends keyof StarqueSettings>(key: K, value: StarqueSettings[K]) => void;
  clarifier: boolean;
  setClarifier: (v: boolean) => void;
  busy?: boolean;
  dailyDeckId?: string;
  dailySeed?: string;
  dailyReversals?: boolean;
  onOpenCardDetail?: (card: TarotCardRecord, opener?: HTMLButtonElement) => void;
}

export function TarotLensNativeTabBody({
  tab,
  reading,
  viewResult,
  draws,
  selected,
  sections,
  tail,
  sourceReport,
  spreadId,
  readingOnly,
  isTarot,
  showReversals,
  showDignities,
  settings,
  changeSetting,
  clarifier: clarifierEnabled,
  setClarifier,
  busy,
  dailyDeckId,
  dailySeed,
  dailyReversals,
  onOpenCardDetail,
}: TarotLensNativeTabBodyProps) {
  const nativeSection = (name: string) => {
    const i = sourceReport?.indexOf("[" + name + "]") ?? -1;
    if (i < 0 || !sourceReport) return null;
    const next = sourceReport.indexOf("\n[", i + 1);
    return sourceReport.slice(i, next < 0 ? undefined : next);
  };

  if (tab === "daily") {
    return (
      <div className="lens-pane xuanyu-tab-pane-transition">
        <TarotDailyCard
          deckId={dailyDeckId || "rws"}
          baseSeed={dailySeed}
          reversals={dailyReversals}
          reversalMode={settings.reversalMode}
        />
        {(sections["日课"] || nativeSection("日课")) && (
          <div className="tarot-integrated-report-card">
            <div className="tarot-integrated-header">✦ 今日牌义解读</div>
            <div className="tarot-integrated-body">
              {String(sections["日课"] || nativeSection("日课"))
                .split("\n")
                .map((line, idx) => (
                  <p key={idx} className="tarot-integrated-line">{line}</p>
                ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!reading) {
    return <p className="tarot-native-empty">正在进行排盘与牌意解析…</p>;
  }

  const structured = viewResult?.structured || null;
  const structuredSummary = reading.summary || structured?.summary || null;
  const structuredBirth = reading.birthCards || structured?.birthCards || null;
  const deckIdStr = reading.deckId || "";
  const effectiveSettings = (reading.settings || settings) as Record<string, unknown>;
  const readingQuestion = typeof reading.settings?.question === "string" ? reading.settings.question : "";

  return (
    <div className="lens-pane tarot-native-reading xuanyu-tab-pane-transition" key={tab}>
      {tab === "overview" && (
        <>
          <h5 className="lens-sub-title">牌阵直断 · {draws.length} 张</h5>
          {readingQuestion && <p>所问：{readingQuestion}</p>}
          {draws.length ? (
            <div className="starque-overview-draws">
              {draws.map((draw, index) => {
                const row = viewResult?.displayRows?.[index];
                const keywords = (
                  row && row.cardId === draw.cardId
                    ? row.meaning.split("、")
                    : nativeCardKeywords(draw.card, draw.isReversed === true)
                )
                  .slice(0, 4)
                  .join("、");
                return (
                  <p key={`overview-draw-${index}`}>
                    <b>{draw.position?.label || index + 1}</b>：
                    <ShadcnButton
                      unstyled
                      type="button"
                      className="tarot-card-name-link"
                      onClick={() => draw.card && onOpenCardDetail?.(draw.card)}
                    >
                      {row && row.cardId === draw.cardId ? row.nameCn : nativeCardName(draw.card)}
                    </ShadcnButton>
                    （{drawOrientation(draw)}）{keywords ? `— ${keywords}` : ""}
                  </p>
                );
              })}
            </div>
          ) : (
            <p className="tarot-native-empty">尚未抽牌</p>
          )}
          <StarqueSpecialDraws reading={reading} />
          <section className="starque-overview-summary" aria-label="综合断语">
            <h5 className="lens-sub-title">综合断语</h5>
            {sections["综合断语"] ? (
              <ul>
                {sections["综合断语"]
                  .split(/[；\n]/)
                  .filter(Boolean)
                  .map((line, idx) => (
                    <li key={idx}>{line}</li>
                  ))}
              </ul>
            ) : (
              <p>{summaryOverview(structuredSummary)}</p>
            )}
          </section>
          {sections["牌阵综览"] && (
            <div className="tarot-integrated-report-card">
              <div className="tarot-integrated-header">✦ 牌阵综览</div>
              <div className="tarot-integrated-body">
                {sections["牌阵综览"].split("\n").map((line, idx) => (
                  <p key={idx} className="tarot-integrated-line">{line}</p>
                ))}
              </div>
            </div>
          )}
          {tail && <div className="tarot-integrated-tail-note">{tail}</div>}
        </>
      )}

      {tab === "positions" && (
        <div>
          <h5 className="lens-sub-title">牌位象征与时空流转</h5>
          <SharedTable
            density="compact"
            containerProps={{ className: "starque-positions-table-wrap" }}
            className="starque-positions-table"
          >
            <thead>
              <tr>
                <th>位置</th>
                <th>牌</th>
                <th>正逆</th>
                <th>含义</th>
              </tr>
            </thead>
            <tbody>
              {draws.map((draw, index) => (
                <tr key={`position-${index}`}>
                  <td>
                    {draw.position?.i ?? index + 1}. {draw.position?.label || `牌位${index + 1}`}
                  </td>
                  <td>
                    <ShadcnButton
                      unstyled
                      type="button"
                      className="tarot-card-name-link"
                      onClick={() => draw.card && onOpenCardDetail?.(draw.card)}
                    >
                      {nativeCardName(draw.card)}
                      {draw.card?.symbol ? ` ${draw.card.symbol}` : ""}
                    </ShadcnButton>
                    {draw.overlay?.card ? (
                      <div className="starque-overlay-row">
                        盖：{nativeCardName(draw.overlay.card)}（{drawOrientation(draw.overlay)}）
                      </div>
                    ) : null}
                  </td>
                  <td className={draw.isReversed ? "is-reversed" : ""}>{drawOrientation(draw)}</td>
                  <td>{draw.position?.meaning || "—"}</td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
          <StarqueSpecialDraws reading={reading} />
          {sections["逐牌详解"] && (
            <div className="tarot-integrated-report-card">
              <div className="tarot-integrated-header">✦ 逐牌详解</div>
              {renderMarkdownTable(sections["逐牌详解"])}
            </div>
          )}
        </div>
      )}

      {tab === "meanings" && (
        <>
          {selected?.card && onOpenCardDetail && (
            <ShadcnButton
              variant="outline"
              size="sm"
              type="button"
              onClick={() => selected.card && onOpenCardDetail(selected.card)}
            >
              单卡百科
            </ShadcnButton>
          )}
          <StarqueMeanings
            key={`meanings-${reading.seed}-${reading.spreadType}`}
            draws={draws}
            deckId={reading.deckId}
            displayRows={viewResult?.displayRows}
            showReversals={showReversals}
            showCorrespondence={isTarot}
            showDignities={showDignities}
            onOpenDetail={onOpenCardDetail}
            nativeMeaning={supportsCore78FineGrained(deckIdStr) ? { settings: effectiveSettings } : null}
          />
        </>
      )}

      {tab === "synthesis" && (
        <>
          <StarqueSynthesis summary={structuredSummary} readingOnly={readingOnly} deckTitle={reading.deckTitle} />
          {sections["综合断语"] && (
            <div className="tarot-integrated-report-card">
              <div className="tarot-integrated-header">✦ 综合断语分析</div>
              <div className="tarot-integrated-body">
                {sections["综合断语"].split("\n").map((line, idx) => (
                  <p key={idx} className="tarot-integrated-line">{line}</p>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {tab === "pairs" && (
        <>
          <StarquePairs pairs={reading.pairs} />
          {sections["对读"] && (
            <div className="tarot-integrated-report-card">
              <div className="tarot-integrated-header">✦ 对读断语</div>
              <div className="tarot-integrated-body">
                {sections["对读"].split("\n").map((line, idx) => (
                  <p key={idx} className="tarot-integrated-line">{line}</p>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {tab === "lenormand" && <StarqueLenormand value={reading.lenormand} />}

      {tab === "ook" && (
        <>
          <StarqueOpening
            key={`ook-${reading.seed}-${reading.spreadType}`}
            deckId={reading.deckId}
            value={reading.ook}
            nativeContext={
              supportsOpeningOfKeyFineGrained(deckIdStr) &&
              (reading.spreadType || spreadId) === "opening_of_key"
                ? {
                    deckId: deckIdStr,
                    seed: typeof reading.seed === "string" ? reading.seed : "",
                    sigId:
                      typeof reading.significator?.cardId === "number" ? reading.significator.cardId : null,
                    table: effectiveSettings.ookTable === "sephira" ? "sephira" : "standard",
                    includeBlank: effectiveSettings.includeBlank === true,
                  }
                : undefined
            }
          />
          {sections["开钥"] && (
            <div className="tarot-integrated-report-card">
              <div className="tarot-integrated-header">✦ 开钥推演报告</div>
              <div className="tarot-integrated-body">
                {sections["开钥"].split("\n").map((line, idx) => (
                  <p key={idx} className="tarot-integrated-line">{line}</p>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {tab === "birthcards" && (
        <div className="tarot-native-fields">
          <div className="tarot-report-settings grid grid-cols-2 gap-2">
            {(["year", "month", "day", "refYear"] as const).map((key) => (
              <label className="setting-field" key={key}>
                <span>{({ year: "出生年", month: "出生月", day: "出生日", refYear: "参考流年" })[key]}</span>
                <ShadcnInput
                  unstyled
                  type="number"
                  className="tarot-input-text"
                  value={settings.birth[key]}
                  min={1}
                  max={key === "month" ? 12 : key === "day" ? 31 : 9999}
                  onChange={(e) =>
                    changeSetting("birth", {
                      ...settings.birth,
                      [key]: e.target.value,
                    })
                  }
                />
              </label>
            ))}
          </div>
          {sections["生命牌"] || nativeSection("生命牌") ? (
            <div className="tarot-integrated-report-card">
              <h4 className="tarot-integrated-header">生命牌结果</h4>
              <div className="tarot-integrated-body">
                {String(sections["生命牌"] || nativeSection("生命牌"))
                  .split("\n")
                  .map((line, idx) => (
                    <p key={idx} className="tarot-integrated-line">{line}</p>
                  ))}
              </div>
            </div>
          ) : (
            <StarqueBirthCards value={structuredBirth} />
          )}
        </div>
      )}

      {tab === "verdict" && (
        <TarotLensVerdictTab
          reading={reading}
          structured={structured}
          draws={draws}
          verdictSectionText={sections["定局"] || nativeSection("定局")}
          readingOnly={readingOnly}
          spreadId={spreadId}
          settings={settings}
          effectiveSettings={effectiveSettings}
          changeSetting={changeSetting}
          clarifierEnabled={clarifierEnabled}
          setClarifier={setClarifier}
          busy={busy}
        />
      )}
    </div>
  );
}
