import React from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { StudioReadingCard, StudioReadingDeck, type StudioReadingTabItem } from "../../components/workbench/StudioReadingDeck";
import { buildQimenFuShiYiGua, buildQimenOverviewSummary } from "../../platform/qimen/DunJiaBaGongRules";
import type { GlobalPattern, PalaceEvaluation } from "./qimenEvaluator";
import {
  buildQimenPlainVerdict,
  QIMEN_TOPICS,
  type QimenGlobalAlert,
  type QimenTopicFocus,
  type QimenTopicId,
} from "./qimenGuide";
import { QiMenPalaceInspectorCard } from "./QiMenPalaceInspectorCard";
import { QiMenYongShenPanel, type QimenReadingTopic } from "./QiMenYongShenPanel";
import { asQimenPan, type QimenPanInput } from "./qimenTypes";

export type QimenPlainTab = "verdict" | "topic" | "palace" | "ai";

const PLAIN_TABS: readonly StudioReadingTabItem<QimenPlainTab>[] = [
  { value: "verdict", label: "局势总断" },
  { value: "topic", label: "问事用神" },
  { value: "palace", label: "八宫精读" },
  { value: "ai", label: "AI 问策" },
];

const AI_SCENARIO_CARDS = [
  {
    key: "decision",
    title: "这件事能不能成？",
    desc: "结合日干、时干主客生克与值使门路直判成败节奏与卡点。",
    prompt: "请结合本奇门盘的日干、时干主客生克、值符值使与吉凶格局，直接告诉我所问之事能否做成、最关键的卡点与时机建议。",
  },
  {
    key: "wealth",
    title: "财运与合作投入评估",
    desc: "对照生门利润、戊仪本金与六合合作宫位，评估投入产出比。",
    prompt: "请按奇门求财法则，重点分析本盘生门、戊仪、日干与值符的旺衰生克，给出合作与资金投入的实操建议。",
  },
  {
    key: "career",
    title: "工作变动 / 职场机会",
    desc: "剖析开门职权、值符贵人与月令旺衰，判断进退与最佳窗口。",
    prompt: "请结合本盘开门、值符与日干落宫情况，分析近期事业发展、岗位变动或谈判晋升的利弊与推进策略。",
  },
  {
    key: "action",
    title: "趋吉避凶与化解方案",
    desc: "针对本盘真实命中的空亡、击刑、入墓或门迫，给出清晰避坑清单。",
    prompt: "请盘点本奇门盘的吉门方位与实际命中的六害（击刑/入墓/门迫/空亡），给我一份清晰可执行的趋吉避凶清单。",
  },
] as const;

export interface QiMenPlainDeckProps {
  activeTab: QimenPlainTab;
  onTabChange: (tab: QimenPlainTab) => void;
  pan: QimenPanInput;
  chartCategory?: unknown;
  palaceEvaluations: PalaceEvaluation[];
  activeEvaluation: PalaceEvaluation;
  globalPatterns: GlobalPattern[];
  globalAlerts: QimenGlobalAlert[];
  topic: QimenTopicId;
  onTopicChange: (next: QimenTopicId) => void;
  topicFocus: QimenTopicFocus;
  reportDigits: string;
  onReportDigitsChange: (next: string) => void;
  readingTopic: QimenReadingTopic;
  onReadingTopicChange: (next: QimenReadingTopic) => void;
  showInterpretations: boolean;
  jiGongLabel?: string;
  onSelectPalace: (pKey: string) => void;
  onSwitchToPro: () => void;
  onAskAiPrompt: (prompt: string) => void;
}

export const QiMenPlainDeck: React.FC<QiMenPlainDeckProps> = ({
  activeTab,
  onTabChange,
  pan,
  chartCategory,
  palaceEvaluations,
  activeEvaluation,
  globalPatterns,
  globalAlerts,
  topic,
  onTopicChange,
  topicFocus,
  reportDigits,
  onReportDigitsChange,
  readingTopic,
  onReadingTopicChange,
  showInterpretations,
  jiGongLabel,
  onSelectPalace,
  onSwitchToPro,
  onAskAiPrompt,
}) => {
  const panData = asQimenPan(pan);
  const overviewSummary = panData && !panData.isJinhan ? buildQimenOverviewSummary(panData) : null;
  const fushiYiGua = panData && !panData.isJinhan ? buildQimenFuShiYiGua(panData) : null;

  const goodCount = overviewSummary
    ? overviewSummary.ji.length + overviewSummary.dun.length + (overviewSummary.sanQiDeshi ? 1 : 0)
    : globalPatterns.filter((p) => p.type === "auspicious").length;
  const xiongCount = overviewSummary
    ? overviewSummary.xiong.length
    : globalPatterns.filter((p) => p.type === "inauspicious").length;

  const verdict = buildQimenPlainVerdict({
    evaluations: palaceEvaluations,
    topicFocus,
    alerts: globalAlerts,
    goodCount,
    xiongCount,
  });

  const activeTopicMeta = QIMEN_TOPICS.find((t) => t.id === topic) || QIMEN_TOPICS[0];

  return (
    <StudioReadingDeck<QimenPlainTab>
      ariaLabel="奇门简明断事判读舱"
      tabs={PLAIN_TABS}
      activeTab={activeTab}
      onTabChange={onTabChange}
      proSwitchPrompt={{
        text: "查看完整 30+ 神煞、旬空排盘清单、荀爽法奇门与原典全文导出",
        buttonLabel: "切换专业研局",
        onSwitch: onSwitchToPro,
      }}
    >
      {activeTab === "verdict" && (
        <div className="qimen-plain-stack">
          <StudioReadingCard
            title="本局核心判断"
            className={`qimen-verdict-card is-${verdict.tone}`}
            extra={<span className={`qimen-verdict-badge is-${verdict.tone}`}>{verdict.badge}</span>}
          >
            <h4 className="qimen-verdict-headline">{verdict.headline}</h4>
            <p className="qimen-verdict-summary">{verdict.summary}</p>
            <div className="qimen-verdict-actions">
              <Button
                type="button"
                size="xs"
                variant="secondary"
                onClick={() =>
                  onAskAiPrompt(`请结合本奇门盘（聚焦：${activeTopicMeta.label}），用通俗易懂的语言剖析${activeTopicMeta.aiPromptFocus}。`)
                }
              >
                <Sparkles size={12} aria-hidden="true" />
                <span>让 AI 结合本局直断</span>
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => onTabChange("topic")}
              >
                按所测事项精准取用
              </Button>
            </div>
          </StudioReadingCard>

          {verdict.highlights.length > 0 && (
            <StudioReadingCard title="有利契机与吉方">
              <ul className="qimen-bullet-list is-good">
                {verdict.highlights.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </StudioReadingCard>
          )}

          {verdict.cautions.length > 0 && (
            <StudioReadingCard title="风险提示与避坑" className="qimen-caution-card">
              <ul className="qimen-bullet-list is-warn">
                {verdict.cautions.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </StudioReadingCard>
          )}

          {fushiYiGua?.text && (
            <StudioReadingCard title="奇门演卦（符使定象）">
              <p className="qimen-plain-copy">{fushiYiGua.text}</p>
            </StudioReadingCard>
          )}
        </div>
      )}

      {activeTab === "topic" && (
        <div className="qimen-plain-stack">
          <StudioReadingCard
            title="第一步：选择你最想问的事"
            extra={<span className="qimen-verdict-badge">{activeTopicMeta.shortLabel}</span>}
          >
            <div className="qimen-topic-grid">
              {QIMEN_TOPICS.filter((t) => t.id !== "all").map((item) => {
                const active = topic === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`qimen-topic-card${active ? " is-active" : ""}`}
                    aria-pressed={active}
                    onClick={() => onTopicChange(item.id)}
                  >
                    <strong>{item.label}</strong>
                    <span>{item.hint}</span>
                  </button>
                );
              })}
            </div>
          </StudioReadingCard>

          <QiMenYongShenPanel
            pan={pan}
            chartCategory={chartCategory}
            digits={reportDigits}
            onDigitsChange={onReportDigitsChange}
            topic={readingTopic}
            onTopicChange={onReadingTopicChange}
          />
        </div>
      )}

      {activeTab === "palace" && (
        <div className="qimen-plain-stack">
          <RadioGroup<string>
            className="qimen-palace-chip-grid"
            aria-label="选择剖析宫位"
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
            onAskAi={(ev) =>
              onAskAiPrompt(
                `请结合本奇门盘详细解读${ev.pm.name}（${ev.shen} · ${ev.xing} · ${ev.men} · 天${ev.tian}地${ev.di}）的吉凶象意与应对建议。`,
              )
            }
          />
        </div>
      )}

      {activeTab === "ai" && (
        <div className="qimen-plain-stack">
          <StudioReadingCard
            title="带盘直问灵枢 AI"
            extra={<span className="qimen-verdict-badge">自动附带九宫实算快照</span>}
          >
            <div className="qimen-ai-card-list">
              {AI_SCENARIO_CARDS.map((card) => (
                <button
                  key={card.key}
                  type="button"
                  className="qimen-ai-prompt-card"
                  onClick={() => onAskAiPrompt(card.prompt)}
                >
                  <div className="qimen-ai-prompt-head">
                    <strong>{card.title}</strong>
                    <Sparkles size={13} aria-hidden="true" />
                  </div>
                  <span>{card.desc}</span>
                </button>
              ))}
            </div>
          </StudioReadingCard>
        </div>
      )}
    </StudioReadingDeck>
  );
};
