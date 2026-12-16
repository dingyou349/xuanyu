import type { Dispatch, ReactNode, SetStateAction } from "react";
import { DIRECT_TRUE_TIME_OPTIONS } from "../../components/time/civilTimeOptions";
import { Button } from "@/components/ui/button";
import { TextInput, FieldSelect, SidebarSection } from "../../components/shared/index";
import { TimePlaceControls, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { JINKOU_HEZHAN_FOCUS, JINKOU_HEZHAN_TIME, resolveDiFenBySource } from "../../platform/jinkou/JinKouCalc.js";
import { ZHANGSHENG_GANS } from "../../platform/liureng/LRZhangSheng.js";
import { JinKouBirthSection, type JinKouBirth } from "./JinKouBirthSection";
import {
  JINKOU_BRANCHES,
  SCHOOL_CHOICES,
  TOPIC_OPTIONS,
  type JinKouBirthContext,
  type JinKouDraft,
  type JinKouSchools,
  type JinKouTopicSettings,
} from "./jinKouTypes";

interface JinKouSettingsSidebarProps {
  sourceKey: string;
  draft: JinKouDraft;
  setDraft: Dispatch<SetStateAction<JinKouDraft>>;
  schools: JinKouSchools;
  changeSchool: (key: keyof JinKouSchools, value: string) => void;
  wuxingChoice: string;
  onWuxingChoiceChange: (value: string) => void;
  diFenSource: string;
  onDiFenSourceChange: (value: string) => void;
  diFenInput: string;
  onDiFenInputChange: (value: string) => void;
  topic: JinKouTopicSettings;
  changeTopic: (key: keyof JinKouTopicSettings, value: string) => void;
  birth: JinKouBirth | null;
  onBirthConfirm: (value: JinKouBirth | null) => void;
  birthGanZi: string;
  benMing: string;
  xuSui: number | null;
  ageDifference: number | null;
  currentBirth: JinKouBirthContext | null;
  onRetryBirth: () => void;
  changed: boolean;
  draftError: string;
  clearDraftError: () => void;
  calculating: boolean;
  canRecalculate: boolean;
  onCast: (place?: TimePlaceValue) => void;
  onSave?: () => void;
}

export function JinKouSettingsSidebar({
  sourceKey,
  draft,
  setDraft,
  schools,
  changeSchool,
  wuxingChoice,
  onWuxingChoiceChange,
  diFenSource,
  onDiFenSourceChange,
  diFenInput,
  onDiFenInputChange,
  topic,
  changeTopic,
  birth,
  onBirthConfirm,
  birthGanZi,
  benMing,
  xuSui,
  ageDifference,
  currentBirth,
  onRetryBirth,
  changed,
  draftError,
  clearDraftError,
  calculating,
  canRecalculate,
  onCast,
  onSave,
}: JinKouSettingsSidebarProps): ReactNode {
  return (
    <aside data-workbench-settings="" className="jinkou-rail" aria-label="金口参数">
      <h3 className="jinkou-column-title">金口诀设置</h3>
      {canRecalculate && (
        <fieldset className="jinkou-input-group" aria-label="金口诀起课设置">
          <TimePlaceControls
            label="金口诀"
            value={draft.place}
            referenceView
            heading="起课时间与地点"
            onApply={(place) => onCast(place)}
            onChange={(place, action) => {
              setDraft((current) => ({ ...current, place }));
              clearDraftError();
              if (action === "quick" || action === "step" || action === "now" || action === "location" || action === "confirm") {
                onCast(place);
              }
            }}
            className="jinkou-card jinkou-time-place"
          />
          <fieldset disabled={calculating} className="jinkou-input-group">
            <SidebarSection title="流派 / 盘法" storageKey="jinkou.schools">
              <div className="jinkou-controls">
                {SCHOOL_CHOICES.map(({ key, label, choices }) => (
                  <FieldSelect
                    key={key}
                    label={label}
                    ariaLabel={`金口诀${label}`}
                    value={schools[key]}
                    onChange={(value) => changeSchool(key, value)}
                    options={choices.map(([value, text]) => ({ value, label: text }))}
                  />
                ))}
              </div>
            </SidebarSection>
            <SidebarSection title="地分与课式" storageKey="jinkou.course">
              <div className="jinkou-controls">
                {(
                  [
                    ["difen", "地分"],
                    ["yuejiang", "月将"],
                    ["zhanshi", "占时"],
                  ] as const
                ).map(([key, label]) => (
                  <FieldSelect
                    key={key}
                    label={label}
                    ariaLabel={`金口诀${label}`}
                    value={draft[key]}
                    onChange={(value) => setDraft((current) => ({ ...current, [key]: value }))}
                    options={[
                      { value: "auto", label: key === "difen" ? "自动（按占时支）" : "自动" },
                      ...JINKOU_BRANCHES.map((branch) => ({ value: branch, label: branch })),
                    ]}
                  />
                ))}
                <FieldSelect
                  label="时间基准"
                  ariaLabel="金口诀时间基准"
                  value={draft.timeBasis}
                  onChange={(value) => setDraft((current) => ({ ...current, timeBasis: value as JinKouDraft["timeBasis"] }))}
                  options={DIRECT_TRUE_TIME_OPTIONS}
                />
                <FieldSelect
                  label="日界"
                  ariaLabel="金口诀日界"
                  value={draft.after23NewDay ? "1" : "0"}
                  onChange={(value) => setDraft((current) => ({ ...current, after23NewDay: value === "1" }))}
                  options={[
                    { value: "1", label: "23 时换日" },
                    { value: "0", label: "0 时换日" },
                  ]}
                />
                <FieldSelect
                  label="晚子时起干"
                  ariaLabel="金口诀晚子时起干"
                  value={draft.lateZiHourUseNextDay ? "1" : "0"}
                  onChange={(value) => setDraft((current) => ({ ...current, lateZiHourUseNextDay: value === "1" }))}
                  options={[
                    { value: "1", label: "次日干" },
                    { value: "0", label: "当日干" },
                  ]}
                />
                <FieldSelect
                  label="十二长生"
                  ariaLabel="金口诀十二长生"
                  value={wuxingChoice}
                  onChange={onWuxingChoiceChange}
                  options={[
                    { value: "auto", label: "自动（随日干五行）" },
                    ...Array.from("木火土金水", (value) => ({ value, label: value })),
                    { value: "auto_gan", label: "自动（随日干·十干长生）" },
                    ...(ZHANGSHENG_GANS as string[]).map((g, i) => ({
                      value: g,
                      label: `十干·${g}（${i % 2 === 0 ? "阳顺" : "阴逆"}）`,
                    })),
                  ]}
                />
                <FieldSelect
                  label="地分取法"
                  ariaLabel="金口诀地分取法"
                  value={diFenSource}
                  onChange={onDiFenSourceChange}
                  options={[
                    { value: "zhi", label: "直接选支" },
                    { value: "number", label: "报数" },
                    { value: "stroke", label: "笔画" },
                    { value: "color", label: "颜色" },
                    { value: "shengxiao", label: "属相" },
                    { value: "book", label: "翻书页数" },
                  ]}
                />
                {diFenSource !== "zhi" && (
                  <label>
                    取法输入
                    <TextInput
                      aria-label="金口诀取法输入"
                      value={diFenInput}
                      placeholder={diFenSource === "color" ? "如 青/红/白" : diFenSource === "shengxiao" ? "如 兔" : "如 27"}
                      onChange={(event) => {
                        const value = event.target.value;
                        onDiFenInputChange(value);
                        const branch = resolveDiFenBySource(diFenSource, value);
                        if (branch) setDraft((current) => ({ ...current, difen: branch }));
                      }}
                    />
                  </label>
                )}
                {changed && <p className="jinkou-draft-note">参数已变更，当前显示上一课。</p>}
                {draftError && <p role="alert">{draftError}</p>}
              </div>
            </SidebarSection>
            <SidebarSection title="专题起式" storageKey="jinkou.topic">
              <div className="jinkou-topic-controls">
                <FieldSelect label="专题" value={topic.topicKey} onChange={(value) => changeTopic("topicKey", value)} options={TOPIC_OPTIONS} />
                <FieldSelect
                  label="所问类别"
                  value={topic.askKey}
                  onChange={(value) => changeTopic("askKey", value)}
                  options={[
                    { value: "", label: "未限定" },
                    ...Object.entries(JINKOU_HEZHAN_FOCUS as Record<string, { label: string }>).map(([value, item]) => ({
                      value,
                      label: item.label,
                    })),
                  ]}
                />
                <FieldSelect
                  label="问事时段"
                  value={topic.timeScope}
                  onChange={(value) => changeTopic("timeScope", value)}
                  options={Object.entries(JINKOU_HEZHAN_TIME as Record<string, { label: string }>).map(([value, item]) => ({
                    value,
                    label: item.label,
                  }))}
                />
                <FieldSelect
                  label="测年月日"
                  value={topic.shiJianKind}
                  onChange={(value) => changeTopic("shiJianKind", value)}
                  options={[
                    { value: "", label: "不用" },
                    { value: "year", label: "测一年" },
                    { value: "month", label: "测一月" },
                    { value: "day", label: "测一日" },
                  ]}
                />
              </div>
              <p className="jinkou-draft-note">
                {birthGanZi ? `问测人生年 ${birthGanZi}，本命 ${benMing || "—"}，虚岁 ${xuSui ?? "—"}。` : "本命属相和虚岁由确认的问测人出生资料派生。"}
              </p>
              {currentBirth?.status === "loading" && <p role="status">正在取得问测人生年干支…</p>}
              {currentBirth?.status === "error" && (
                <p role="alert">
                  {currentBirth.error}{" "}
                  <Button size="sm" onClick={onRetryBirth} variant="outline" type="button">
                    重试
                  </Button>
                </p>
              )}
              {ageDifference !== null && ageDifference < 0 && <p role="alert">出生年份晚于起课年份，请检查出生资料。</p>}
            </SidebarSection>
            <JinKouBirthSection
              key={sourceKey}
              value={birth}
              defaultPlace={draft.place}
              defaultBoundary={{ after23NewDay: draft.after23NewDay, lateZiHourUseNextDay: draft.lateZiHourUseNextDay }}
              onConfirm={onBirthConfirm}
            />
            <div className="jinkou-actions">
              <Button variant="default" disabled={calculating} onClick={() => onCast()} type="button">
                {calculating ? "起课中…" : "起课"}
              </Button>
              {onSave && (
                <Button disabled={calculating || changed} onClick={onSave} variant="outline" type="button">
                  保存
                </Button>
              )}
            </div>
          </fieldset>
        </fieldset>
      )}
    </aside>
  );
}
