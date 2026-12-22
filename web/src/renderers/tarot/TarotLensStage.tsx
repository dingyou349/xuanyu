import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTabScrollFades } from "@/components/ui/useTabScrollFades";
import React from "react";
import { Copy, Download } from "lucide-react";
import type {
  SpreadPosition,
  TarotCardRecord,
  TarotDraw,
  TarotSchoolVariant,
  TarotStats,
} from "./tarotTypes";
import {
  SOURCE_TABS,
  STARQUE_SPREADS,
  isReadingOnlyDeck,
  sourceDeck,
  sourceTabsFor,
  type NativeStarqueResult,
  type NativeStarqueTab,
  type StarqueSettings,
} from "./starqueNativeContract";
import { drawOrientation } from "./tarotCardFields";
import { TarotCardInspectorCard } from "./TarotCardInspectorCard";
import { TarotPlainDeck, type TarotPlainTab } from "./TarotPlainDeck";
import { TarotLegacyLensStage, type LegacyTarotLensTab } from "./TarotLegacyLensStage";
import { parseReportSections, TarotLensNativeTabBody } from "./TarotLensNativePanels";
import type { StudioViewMode } from "../../hooks/useStudioPreferences";

export interface TarotLensStageProps {
  activeTab: LegacyTarotLensTab;
  setActiveTab: (tab: LegacyTarotLensTab) => void;
  stats?: TarotStats;
  activeCardPos?: SpreadPosition;
  activeSchoolVariant?: Partial<TarotSchoolVariant>;
  school: string;
  spread: SpreadPosition[];
  /** 日课(本机确定性今日牌)的牌组与生辰种子;缺省 rws/anon(原版 TarotMain.renderDaily 口径) */
  dailyDeckId?: string;
  dailySeed?: string;
  /** Current useReversals, passed through to the deterministic daily drawing. */
  dailyReversals?: boolean;
  native?: {
    result: NativeStarqueResult | null;
    previousResult?: NativeStarqueResult;
    selectedIdx: number;
    spreadId?: string;
    setSelectedIdx?: (idx: number) => void;
    tab: NativeStarqueTab;
    setTab: (v: NativeStarqueTab) => void;
    plainTab?: TarotPlainTab;
    setPlainTab?: (v: TarotPlainTab) => void;
    viewMode?: StudioViewMode;
    onSwitchToPro?: () => void;
    cardStyle?: "symbol" | "real";
    revealedIndices?: ReadonlySet<number> | null;
    onRevealCard?: (idx: number) => void;
    onRevealAll?: () => void;
    soundEnabled?: boolean;
    dailyInteractiveFlip?: boolean;
    settings: StarqueSettings;
    changeSetting: <K extends keyof StarqueSettings>(key: K, value: StarqueSettings[K]) => void;
    clarifier: boolean;
    setClarifier: (v: boolean) => void;
    busy?: boolean;
    exportTxt: () => void;
    copyReport: () => void;
    onOpenCardDetail?: (card: TarotCardRecord, opener?: HTMLButtonElement) => void;
    onAskAiPrompt?: (prompt: string) => void;
  };
}

export function TarotLensStage({
  activeTab,
  setActiveTab,
  stats,
  activeCardPos,
  activeSchoolVariant,
  school,
  spread,
  dailyDeckId,
  dailySeed,
  dailyReversals,
  native,
}: TarotLensStageProps) {
  const tabsListRef = React.useRef<HTMLDivElement>(null);
  const { fadeStart: tabFadeStart, fadeEnd: tabFadeEnd } = useTabScrollFades({
    listRef: tabsListRef,
    activeKey: native?.tab ?? activeTab,
    itemSignature: `${native?.spreadId ?? ""}:${school}`,
  });

  if (!native) {
    if (!stats || !activeCardPos) return null;
    return (
      <TarotLegacyLensStage
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        stats={stats}
        activeCardPos={activeCardPos}
        activeSchoolVariant={activeSchoolVariant ?? {}}
        school={school}
        spread={spread}
        tabsListRef={tabsListRef}
        tabFadeStart={tabFadeStart}
        tabFadeEnd={tabFadeEnd}
      />
    );
  }

  // Keep the prior same-spread view mounted during a recalculation so that
  // editable fields retain focus and the scroll container retains its size.
  const pendingResult = native.result ? undefined : native.previousResult;
  const viewResult = native.result || pendingResult;
  const reading = viewResult?.reading;
  const draws: TarotDraw[] = Array.isArray(reading?.draws) ? reading.draws : [];
  const selected = draws[native.selectedIdx] || draws[0];
  const sourceReport = viewResult?.reportPreview;
  const { sections, tail } = parseReportSections(sourceReport);

  let tabDeck = null;
  try {
    tabDeck = sourceDeck(reading?.deckId || school);
  } catch {
    tabDeck = null;
  }
  const currentReading = reading && reading.deckId === tabDeck?.id ? reading : null;
  const visibleTabs = tabDeck ? sourceTabsFor(tabDeck, currentReading, native.spreadId) : SOURCE_TABS;
  const tab: NativeStarqueTab = visibleTabs.some((item) => item.key === native.tab) ? native.tab : "overview";
  const readingOnly = tabDeck ? isReadingOnlyDeck(tabDeck.id) : false;
  const isTarot = tabDeck?.caps.readingMethod === "tarot";
  const canExport = Boolean(native.result?.reportPreview) && !native.busy;
  const showReversals = tabDeck ? tabDeck.caps.reversals !== false : true;
  const showDignities = tabDeck?.caps.dignities === true;
  const selectedRevealed = !native.revealedIndices || native.revealedIndices.has(native.selectedIdx);
  const selectedDisplayRow = viewResult?.displayRows?.[native.selectedIdx];

  const inspectorNode =
    tabDeck && selected && selectedRevealed ? (
      <TarotCardInspectorCard
        draw={selected}
        displayRow={selectedDisplayRow}
        deck={tabDeck}
        cardStyle={native.cardStyle ?? "real"}
        index={native.selectedIdx}
        total={draws.length}
        showCorrespondences={Boolean(native.settings.showCorrespondences)}
        showDignities={showDignities && Boolean(native.settings.dignities)}
        onOpenDetail={native.onOpenCardDetail}
        onAskAi={native.onAskAiPrompt}
      />
    ) : null;

  if (native.viewMode === "plain" && tabDeck) {
    const spreadLabel =
      (native.spreadId && STARQUE_SPREADS[native.spreadId]?.label) || native.spreadId || "塔罗牌阵";
    return (
      <aside
        className={`tarot-lens-stage tarot-native-lens${native.busy ? " is-calculating" : ""}`}
        data-workbench-inspector="pane"
        aria-label="牌阵研算透镜"
      >
        <TarotPlainDeck
          deck={tabDeck}
          spreadLabel={spreadLabel}
          question={native.settings.question || ""}
          result={native.result}
          previousResult={pendingResult}
          cardStyle={native.cardStyle ?? "real"}
          selectedIdx={native.selectedIdx}
          onSelectCard={(idx) => native.setSelectedIdx?.(idx)}
          activeTab={native.plainTab ?? "summary"}
          onTabChange={(next) => native.setPlainTab?.(next)}
          clarifier={native.clarifier}
          onToggleClarifier={native.setClarifier}
          busy={Boolean(native.busy)}
          dailySeed={dailySeed}
          dailyReversals={dailyReversals}
          dailyReversalMode={native.settings.reversalMode}
          onOpenCardDetail={native.onOpenCardDetail}
          onAskAiPrompt={(prompt) => native.onAskAiPrompt?.(prompt)}
          onSwitchToPro={() => native.onSwitchToPro?.()}
          revealedIndices={native.revealedIndices}
          onRevealCard={native.onRevealCard}
          onRevealAll={native.onRevealAll}
          soundEnabled={native.soundEnabled}
          dailyInteractiveFlip={native.dailyInteractiveFlip}
          inspector={inspectorNode}
        />
      </aside>
    );
  }

  return (
    <Tabs
      unstyled
      render={<aside />}
      className={"tarot-lens-stage tarot-native-lens" + (native.busy ? " is-calculating" : "")}
      data-workbench-inspector="pane"
      aria-label="牌阵研算透镜"
      value={tab}
      onValueChange={(value) => native.setTab(value as NativeStarqueTab)}
    >
      <div className="tarot-lens-top-bar">
        <div className="tarot-reader-toolbar flex flex-wrap items-center justify-between gap-1">
          <h3 className="tarot-reader-title">牌阵判读</h3>
          <div className="tarot-lens-actions-bar">
            <ShadcnButton variant="ghost" size="xs" type="button" disabled={!canExport} onClick={native.copyReport}>
              <Copy aria-hidden="true" data-icon="inline-start" />复制报告
            </ShadcnButton>
            <ShadcnButton variant="ghost" size="xs" type="button" disabled={!canExport} onClick={native.exportTxt}>
              <Download aria-hidden="true" data-icon="inline-start" />导出 TXT
            </ShadcnButton>
          </div>
        </div>
        <TabsList
          ref={tabsListRef}
          unstyled
          fill={false}
          variant="line"
          fadeStart={tabFadeStart}
          fadeEnd={tabFadeEnd}
          activateOnFocus
          className="tarot-lens-tabs"
          aria-label="透镜视角切换"
        >
          {visibleTabs.map((item) => (
            <TabsTrigger
              unstyled
              key={item.key}
              value={item.key}
              className={"lens-tab-btn" + (tab === item.key ? " active" : "")}
            >
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {inspectorNode}
      {pendingResult && (
        <p role="status" className="tarot-native-empty">
          {native.busy ? "正在更新，当前显示上次结果。" : "更新未完成，当前显示上次结果。"}
        </p>
      )}

      {draws.length > 1 && (tab === "overview" || tab === "positions" || tab === "meanings") && (
        <RadioGroup<number>
          className="tarot-lens-draws-strip flex"
          aria-label="已抽牌位快速切换"
          value={native.selectedIdx}
          onValueChange={(value) => native.setSelectedIdx?.(value)}
        >
          {draws.map((d, i) => {
            const isSel = native.selectedIdx === i;
            const pLabel = d.position?.label || `牌位${i + 1}`;
            const cName = d.card?.name_cn || d.card?.name_en || "";
            const orientMark = d.crossed ? "×" : d.isReversed ? "↓" : "↑";
            return (
              <RadioGroupItem
                variant="segment"
                nativeButton
                render={<button type="button" />}
                key={`lens-draw-${i}`}
                value={i}
                aria-label={`${i + 1} ${pLabel}，${cName}（${drawOrientation(d)}）`}
                className={`lens-draw-chip ${isSel ? "is-active" : ""}`}
              >
                {`${i + 1} ${pLabel} ${orientMark}`}
              </RadioGroupItem>
            );
          })}
        </RadioGroup>
      )}

      {visibleTabs.map((item) => (
        <TabsContent unstyled key={item.key} value={item.key} keepMounted className="tarot-lens-content">
          {item.key === tab && (
            <div key={tab} className="tarot-pane-swap">
              <TarotLensNativeTabBody
                tab={tab}
                reading={reading}
                viewResult={viewResult}
                draws={draws}
                selected={selected}
                sections={sections}
                tail={tail}
                sourceReport={sourceReport}
                spreadId={native.spreadId}
                readingOnly={readingOnly}
                isTarot={isTarot}
                showReversals={showReversals}
                showDignities={showDignities}
                settings={native.settings}
                changeSetting={native.changeSetting}
                clarifier={native.clarifier}
                setClarifier={native.setClarifier}
                busy={native.busy}
                dailyDeckId={dailyDeckId}
                dailySeed={dailySeed}
                dailyReversals={dailyReversals}
                onOpenCardDetail={native.onOpenCardDetail}
              />
              {sourceReport && !pendingResult ? (
                <details className="tarot-raw-report-drawer">
                  <summary className="tarot-raw-report-summary">
                    <span>查看完整报告文本</span>
                  </summary>
                  <div className="tarot-raw-report-body">
                    <ShadcnTextarea unstyled readOnly aria-label="完整报告" rows={4} value={sourceReport} />
                  </div>
                </details>
              ) : native.result ? (
                <p className="tarot-native-empty">此牌阵没有完整报告。</p>
              ) : null}
            </div>
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}
