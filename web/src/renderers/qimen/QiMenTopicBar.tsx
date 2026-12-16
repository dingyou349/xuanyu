import React, { useId } from "react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Input } from "@/components/ui/input";
import { Compass, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QIMEN_TOPICS, type QimenTopicFocus, type QimenTopicId } from "./qimenGuide";

export interface QiMenTopicBarProps {
  topic: QimenTopicId;
  onTopicChange: (next: QimenTopicId) => void;
  topicFocus: QimenTopicFocus;
  reportDigits: string;
  onReportDigitsChange: (next: string) => void;
  onAskTopicAi?: () => void;
  compact?: boolean;
}

export const QiMenTopicBar: React.FC<QiMenTopicBarProps> = ({
  topic,
  onTopicChange,
  topicFocus,
  reportDigits,
  onReportDigitsChange,
  onAskTopicAi,
  compact = false,
}) => {
  const inputId = useId();

  return (
    <section className="qimen-topic-dock" aria-label="问事用神聚焦">
      <div className="qimen-topic-rail">
        <span className="qimen-topic-lead">
          <Compass size={13} aria-hidden="true" />
          <span>用神</span>
        </span>
        <RadioGroup<QimenTopicId>
          aria-label="所测事项用神聚焦"
          className="qimen-topic-group"
          value={topic}
          onValueChange={(value) => onTopicChange(value)}
        >
          {QIMEN_TOPICS.map((item) => (
            <RadioGroupItem
              key={item.id}
              value={item.id}
              nativeButton
              variant="segment"
              className="qimen-topic-pill"
              title={item.hint}
              render={<button type="button" />}
            >
              {compact ? item.shortLabel : item.shortLabel}
            </RadioGroupItem>
          ))}
        </RadioGroup>
      </div>

      {topic === "number" && (
        <div className="qimen-number-bar">
          <label htmlFor={inputId} className="qimen-number-lbl">
            报数定宫
          </label>
          <Input
            id={inputId}
            value={reportDigits}
            inputMode="numeric"
            autoComplete="off"
            placeholder="输入任意数字（各位求和 ÷ 9 定用神宫）"
            className="qimen-number-input"
            onChange={(e) => onReportDigitsChange(e.target.value)}
          />
          {topicFocus.numberReport ? (
            <span className="qimen-number-result" role="status">
              <strong>
                {topicFocus.numberReport.gua}
                {topicFocus.numberReport.gong}宫 · {topicFocus.numberReport.direction}
              </strong>
              <small>数和 {topicFocus.numberReport.sum}</small>
            </span>
          ) : null}
        </div>
      )}

      {topicFocus.active && topicFocus.relation && (
        <div
          className={`qimen-relation-banner is-${topicFocus.relation.tone}`}
          role="status"
          aria-label="主客用神生克速断"
        >
          <span className="qimen-relation-tag">{topicFocus.relation.relationTag}</span>
          <div className="qimen-relation-copy">
            <strong>{topicFocus.relation.headline}</strong>
            <span>{topicFocus.relation.detail}</span>
          </div>
          {onAskTopicAi ? (
            <Button type="button" size="xs" variant="secondary" onClick={onAskTopicAi} className="qimen-relation-ai">
              <Sparkles size={12} aria-hidden="true" />
              <span>AI 详断</span>
            </Button>
          ) : null}
        </div>
      )}
    </section>
  );
};
