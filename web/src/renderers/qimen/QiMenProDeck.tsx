import React, { useId, useMemo } from "react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { InspectorTabStrip } from "@/components/workbench/InspectorTabStrip";
import { Button } from "@/components/ui/button";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import {
  buildQimenFuShiYiGua,
  buildQimenOverviewSummary,
  formatPatternInterpretation,
} from "../../platform/qimen/DunJiaBaGongRules";
import type { GlobalPattern, PalaceEvaluation } from "./qimenEvaluator";
import type { QimenGlobalAlert } from "./qimenGuide";
import { QiMenFaP1NativePanel } from "./QiMenFaP1NativePanel";
import { QiMenPalaceInspectorCard } from "./QiMenPalaceInspectorCard";
import { QiMenProCodexTab } from "./QiMenProCodexTab";
import { QiMenProOverviewTab } from "./QiMenProOverviewTab";
import { QiMenProShenShaTab } from "./QiMenProShenShaTab";
import { QiMenYongShenPanel, type QimenReadingTopic } from "./QiMenYongShenPanel";
import {
  asOptionalString,
  asQimenPan,
  asRecord,
  readPanGanZhi,
  type QiMenChartParamsInput,
} from "./qimenTypes";

export type QimenProTab = "overview" | "bagong" | "yongshen" | "shensha" | "codex";

const PRO_TAB_ITEMS: Array<{ value: QimenProTab; label: string }> = [
  { value: "overview", label: "总览格局" },
  { value: "bagong", label: "八宫克应" },
  { value: "yongshen", label: "用神法窍" },
  { value: "shensha", label: "神煞化解" },
  { value: "codex", label: "典籍导出" },
];

export interface QiMenProDeckProps {
  activeTab: QimenProTab;
  onTabChange: (tab: QimenProTab) => void;
  showInterpretations: boolean;
  globalPatterns: GlobalPattern[];
  globalAlerts: QimenGlobalAlert[];
  activeEvaluation: PalaceEvaluation;
  palaceEvaluations: PalaceEvaluation[];
  onSelectPalace: (pKey: string) => void;
  chartParams?: QiMenChartParamsInput;
  chartResult?: Record<string, unknown>;
  selected?: Record<string, unknown>;
  jiGongLabel?: string;
  reportNumber: string;
  onReportNumberChange: (value: string) => void;
  readingTopic: QimenReadingTopic;
  onReadingTopicChange: (topic: QimenReadingTopic) => void;
  faSourceOpen: boolean;
  setFaSourceOpen: (open: boolean | ((v: boolean) => boolean)) => void;
  settingsSourceOpen: boolean;
  setSettingsSourceOpen: (open: boolean | ((v: boolean) => boolean)) => void;
  snapshotOpen: boolean;
  setSnapshotOpen: (open: boolean | ((v: boolean) => boolean)) => void;
  fullSnapshot: string;
  exportFullSnapshot?: () => void;
  onAskAiPrompt?: (prompt: string) => void;
  /** Override panels for Jinhan daily family */
  overviewContent?: React.ReactNode;
  palaceDetailContent?: React.ReactNode;
  resolutionContent?: React.ReactNode;
  hideExtensions?: boolean;
  codexExtra?: React.ReactNode;
}

export const QiMenProDeck: React.FC<QiMenProDeckProps> = ({
  activeTab,
  onTabChange,
  showInterpretations,
  globalPatterns,
  globalAlerts,
  activeEvaluation,
  palaceEvaluations,
  onSelectPalace,
  chartParams = {},
  chartResult = {},
  selected = {},
  jiGongLabel,
  reportNumber,
  onReportNumberChange,
  readingTopic,
  onReadingTopicChange,
  faSourceOpen,
  setFaSourceOpen,
  settingsSourceOpen,
  setSettingsSourceOpen,
  snapshotOpen,
  setSnapshotOpen,
  fullSnapshot,
  exportFullSnapshot,
  onAskAiPrompt,
  overviewContent,
  palaceDetailContent,
  resolutionContent,
  hideExtensions = false,
  codexExtra,
}) => {
  const paramsRec = asRecord(chartParams);
  const opts = asRecord(paramsRec.options);
  const pan = asQimenPan(chartResult.pan ?? selected.pan);
  const panGz = readPanGanZhi(pan);

  const overviewSummary = useMemo(
    () => (pan && !pan.isJinhan ? buildQimenOverviewSummary(pan) : null),
    [pan],
  );
  const fushiYiGuaText = useMemo(() => {
    if (!pan || pan.isJinhan) return undefined;
    return asOptionalString(asRecord(buildQimenFuShiYiGua(pan)).text);
  }, [pan]);

  const listedPatterns: GlobalPattern[] = overviewSummary
    ? [
        ...[
          ...overviewSummary.dun,
          ...overviewSummary.ji,
          ...(overviewSummary.sanQiDeshi ? [{ ...overviewSummary.sanQiDeshi, name: "三奇得使" }] : []),
        ].map(({ name, palaceName }) => ({
          name,
          palace: palaceName,
          type: "auspicious" as const,
          desc: formatPatternInterpretation(name),
        })),
        ...overviewSummary.xiong.map(({ name, palaceName }) => ({
          name,
          palace: palaceName,
          type: "inauspicious" as const,
          desc: formatPatternInterpretation(name, "xiong"),
        })),
      ]
    : globalPatterns;

  const juText = String(pan?.juText || selected["排局"] || chartResult.ju || "—");
  const jieqiText = String(pan?.jieqiText || selected["節氣"] || selected["节气"] || "—");
  const xunShou = String(pan?.xunShou || selected["旬首"] || "—");
  const zfzs = asRecord(selected["值符值使"]);
  const rawZf = zfzs["值符星宮"] || zfzs["值符星宫"];
  const rawZs = zfzs["值使門宮"] || zfzs["值使门宫"];
  const zfStarGong: string[] = Array.isArray(rawZf) ? rawZf.map(String) : ["", ""];
  const zsMenGong: string[] = Array.isArray(rawZs) ? rawZs.map(String) : ["", ""];

  const displayJiXing =
    overviewSummary?.sixHarm.jiXing ??
    palaceEvaluations.filter((e) => e.jiXing).map((e) => `${e.tian}击刑 (${e.pm.name})`);
  const displayRuMu =
    overviewSummary?.sixHarm.ruMu ??
    palaceEvaluations.filter((e) => e.ruMu).map((e) => `${e.tian}入墓 (${e.pm.name})`);
  const displayMenPo =
    overviewSummary?.sixHarm.menPo ??
    palaceEvaluations.filter((e) => e.menPo).map((e) => `${e.men}迫 (${e.pm.name})`);
  const displayKongWang =
    overviewSummary?.sixHarm.kongWang ??
    palaceEvaluations.filter((e) => e.isKong).map((e) => `${e.pm.name}空亡`);

  const gzStr = String(selected["干支"] || chartResult.ganzhiStr || "");
  const monthMatch = gzStr.match(/[甲乙丙丁戊己庚辛壬癸]([子丑寅卯辰巳午未申酉戌亥])/g);
  const monthBranch =
    String(panGz?.month || "").slice(1) || (monthMatch && monthMatch[1] ? monthMatch[1].slice(1) : "");

  const zfText = overviewSummary?.zhiFu
    ? `${overviewSummary.zhiFu.star}·${overviewSummary.zhiFu.palaceName}${overviewSummary.zhiFu.dir}`
    : [zfStarGong[0], zfStarGong[1] && `落${zfStarGong[1]}宫`].filter(Boolean).join(" · ") || "—";
  const zsText = overviewSummary?.zhiShi
    ? `${overviewSummary.zhiShi.door}·${overviewSummary.zhiShi.palaceName}${overviewSummary.zhiShi.dir}`
    : [zsMenGong[0], zsMenGong[1] && `落${zsMenGong[1]}宫`].filter(Boolean).join(" · ") || "—";

  const goodCount = overviewSummary
    ? overviewSummary.ji.length + overviewSummary.dun.length + (overviewSummary.sanQiDeshi ? 1 : 0)
    : globalPatterns.filter((p) => p.type === "auspicious").length;
  const xiongCount = overviewSummary
    ? overviewSummary.xiong.length
    : globalPatterns.filter((p) => p.type === "inauspicious").length;

  const tabIdPrefix = useId();
  const proTabItems = PRO_TAB_ITEMS.map((item) => ({
    ...item,
    id: `${tabIdPrefix}-tab-${item.value}`,
    controlsId: `${tabIdPrefix}-panel-${item.value}`,
  }));

  return (
    <div className="qimen-pro-deck" data-workbench-inspector="pane">
      <div className="qimen-pro-tabs-wrap">
        <InspectorTabStrip<QimenProTab>
          aria-label="遁甲信息页签"
          variant="auto"
          shape="rounded"
          value={activeTab}
          onValueChange={onTabChange}
          items={proTabItems}
        />
      </div>

      <div
        className="qimen-pro-body"
        role="tabpanel"
        id={`${tabIdPrefix}-panel-${activeTab}`}
        aria-labelledby={`${tabIdPrefix}-tab-${activeTab}`}
      >
        {activeTab === "overview" &&
          (overviewContent ?? (
            <QiMenProOverviewTab
              pan={pan}
              overviewSummary={overviewSummary}
              fushiYiGuaText={fushiYiGuaText}
              juText={juText}
              zfText={zfText}
              zsText={zsText}
              goodCount={goodCount}
              xiongCount={xiongCount}
              listedPatterns={listedPatterns}
              globalAlerts={globalAlerts}
              palaceEvaluations={palaceEvaluations}
              displayJiXing={displayJiXing}
              displayRuMu={displayRuMu}
              displayMenPo={displayMenPo}
              displayKongWang={displayKongWang}
              monthBranch={monthBranch}
              showInterpretations={showInterpretations}
            />
          ))}

        {activeTab === "bagong" && (
          <div className="qimen-pro-stack">
            <RadioGroup<string>
              className="qimen-palace-chip-grid"
              aria-label="八宫剖析宫位"
              value={activeEvaluation.pKey}
              onValueChange={onSelectPalace}
            >
              {palaceEvaluations.map((e) => (
                <RadioGroupItem
                  key={e.pKey}
                  value={e.pKey}
                  variant="segment"
                  nativeButton
                  className={`qimen-palace-chip${activeEvaluation.pKey === e.pKey ? " is-active" : ""}`}
                  render={<button type="button" />}
                >
                  {e.pm.name}
                </RadioGroupItem>
              ))}
            </RadioGroup>

            <QiMenPalaceInspectorCard
              evaluation={activeEvaluation}
              pan={pan}
              showInterpretations={showInterpretations}
              globalAlerts={globalAlerts}
              jiGongLabel={jiGongLabel}
              onSelectPalace={onSelectPalace}
              customBody={palaceDetailContent}
              onAskAi={
                onAskAiPrompt
                  ? (ev) =>
                      onAskAiPrompt(
                        `请从奇门专业视角深入剖析此盘${ev.pm.name}（${ev.shen} · ${ev.xing} · ${ev.men} · 天${ev.tian}地${ev.di}）的十干克应、门宫生克与应期。`,
                      )
                  : undefined
              }
            />
          </div>
        )}

        {activeTab === "yongshen" && (
          <div className="qimen-pro-stack">
            <QiMenYongShenPanel
              pan={pan}
              chartCategory={opts.chartCategory}
              digits={reportNumber}
              onDigitsChange={onReportNumberChange}
              topic={readingTopic}
              onTopicChange={onReadingTopicChange}
            />

            {!hideExtensions && (
              <InspectorSection
                title="荀爽法奇门"
                action={
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    aria-expanded={faSourceOpen}
                    aria-label="展开荀爽法奇门分析"
                    onClick={() => setFaSourceOpen(!faSourceOpen)}
                  >
                    {faSourceOpen ? "收起" : "展开"}
                  </Button>
                }
              >
                {faSourceOpen ? (
                  <QiMenFaP1NativePanel
                    evaluations={palaceEvaluations}
                    pan={pan?.cells ? pan : undefined}
                  />
                ) : (
                  <p className="qimen-muted-copy">点击展开查看荀爽法奇门专项断法与年命、干支取用。</p>
                )}
              </InspectorSection>
            )}
          </div>
        )}

        {activeTab === "shensha" && (
          <QiMenProShenShaTab
            pan={pan}
            gzStr={gzStr}
            displayJiXing={displayJiXing}
            displayRuMu={displayRuMu}
            displayMenPo={displayMenPo}
            displayKongWang={displayKongWang}
            resolutionContent={resolutionContent}
          />
        )}

        {activeTab === "codex" && (
          <QiMenProCodexTab
            pan={pan}
            opts={opts}
            chartParams={paramsRec}
            chartResult={chartResult}
            palaceEvaluations={palaceEvaluations}
            jieqiText={jieqiText}
            juText={juText}
            xunShou={xunShou}
            gzStr={gzStr}
            displayKongWang={displayKongWang}
            settingsSourceOpen={settingsSourceOpen}
            setSettingsSourceOpen={setSettingsSourceOpen}
            snapshotOpen={snapshotOpen}
            setSnapshotOpen={setSnapshotOpen}
            fullSnapshot={fullSnapshot}
            exportFullSnapshot={exportFullSnapshot}
            hideExtensions={hideExtensions}
            codexExtra={codexExtra}
          />
        )}
      </div>
    </div>
  );
};
