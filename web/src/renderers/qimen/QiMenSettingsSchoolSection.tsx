import React from "react";
import { FieldSelect } from "../../components/shared";
import {
  DAY_SWITCH_OPTIONS,
  GODS_PRESET_OPTIONS,
  godsPresetApplies,
  JIGONG_MODE_OPTIONS,
  YIXING_OPTIONS,
  YUEJIA_QIJU_OPTIONS,
  ZHIRUN_LEAP_OPTIONS,
  ZHISHI_OPTIONS,
} from "../../platform/qimen/DunJiaCalc";
import type { QimenRelatedPerson } from "../../platform/qimen/qimenRelatedPeople";
import { QiMenRelatedPeoplePicker } from "./QiMenRelatedPeoplePicker";
import type { QiMenSettingsOptionValue } from "./useQiMenSettingsState";

export interface QiMenSettingsSchoolSectionProps {
  paiPanType: number;
  school: string;
  zhirunLeapDays: number;
  godsPreset: string;
  jiGongMode: string;
  zhiShiType: number;
  after23NewDay: number;
  lateZiHourUseNextDay: number;
  shiftPalace: number;
  fengJu: number;
  yueJiaQiJuType: number;
  yearJiaJu: string;
  dayJiaJu: string;
  keJiaFenDun: string;
  keZiZhengHuanShi: number;
  jinhanMenPai: string;
  mixLayers: Record<string, string>;
  feiOptions: Record<string, number>;
  relatedPeople: QimenRelatedPerson[];
  relatedPending: boolean;
  canRecalculate: boolean;
  onOptionChange: (key: string, value: QiMenSettingsOptionValue) => void;
  onRelatedPeopleChange: (next: QimenRelatedPerson[]) => void;
}

export const QiMenSettingsSchoolSection: React.FC<QiMenSettingsSchoolSectionProps> = ({
  paiPanType,
  school,
  zhirunLeapDays,
  godsPreset,
  jiGongMode,
  zhiShiType,
  after23NewDay,
  lateZiHourUseNextDay,
  shiftPalace,
  fengJu,
  yueJiaQiJuType,
  yearJiaJu,
  dayJiaJu,
  keJiaFenDun,
  keZiZhengHuanShi,
  jinhanMenPai,
  mixLayers,
  feiOptions,
  relatedPeople,
  relatedPending,
  canRecalculate,
  onOptionChange,
  onRelatedPeopleChange,
}) => (
  <>
    <section className="qimen-set-card">
      <h4 className="qimen-set-card-title">流派与传本规制</h4>
      <div className="qimen-set-grid">
        <FieldSelect
          label="置闰天数"
          value={zhirunLeapDays}
          onChange={(val) => onOptionChange("zhirunLeapDays", Number(val))}
          options={ZHIRUN_LEAP_OPTIONS}
        />
        <FieldSelect
          label="八神取神"
          value={godsPreset}
          disabled={!godsPresetApplies({ school, mixShen: mixLayers.mixShen })}
          onChange={(val) => onOptionChange("godsPreset", String(val))}
          options={GODS_PRESET_OPTIONS}
        />
        <FieldSelect
          label="中宫寄宫"
          value={jiGongMode}
          onChange={(val) => onOptionChange("jiGongMode", String(val))}
          options={JIGONG_MODE_OPTIONS}
        />
        <FieldSelect
          label="值使"
          value={zhiShiType}
          disabled={school === "飞盘" || school === "混合"}
          onChange={(val) => onOptionChange("zhiShiType", Number(val))}
          options={ZHISHI_OPTIONS}
        />
        <FieldSelect
          label="日界"
          value={after23NewDay}
          onChange={(val) => onOptionChange("after23NewDay", Number(val))}
          options={DAY_SWITCH_OPTIONS}
        />
        <FieldSelect
          label="晚子时使用次日时柱"
          value={lateZiHourUseNextDay}
          onChange={(val) => onOptionChange("lateZiHourUseNextDay", Number(val))}
          options={[
            { value: 0, label: "今日干起子时" },
            { value: 1, label: "次日干起子时" },
          ]}
        />
        <FieldSelect
          label="移星"
          value={shiftPalace}
          onChange={(val) => onOptionChange("shiftPalace", Number(val))}
          options={YIXING_OPTIONS}
        />
        <FieldSelect
          label="封局"
          value={fengJu}
          onChange={(val) => onOptionChange("fengJu", Number(val))}
          options={[
            { value: 0, label: "未封局" },
            { value: 1, label: "已封局" },
          ]}
        />
        <FieldSelect
          label="月家"
          value={yueJiaQiJuType}
          disabled={paiPanType !== 1}
          onChange={(val) => onOptionChange("yueJiaQiJuType", Number(val))}
          options={YUEJIA_QIJU_OPTIONS}
        />
        {paiPanType === 0 && (
          <FieldSelect
            label="年家定局法"
            value={yearJiaJu}
            onChange={(v) => onOptionChange("yearJiaJu", String(v))}
            options={[
              { value: "sanyuan", label: "三元起宫" },
              { value: "yinian", label: "逐年换局" },
            ]}
          />
        )}
        {paiPanType === 2 && (
          <FieldSelect
            label="日家定局法"
            value={dayJiaJu}
            onChange={(v) => onOptionChange("dayJiaJu", String(v))}
            options={[
              { value: "yiyuan", label: "六十日一局" },
              { value: "shitian", label: "十日一局" },
            ]}
          />
        )}
        {paiPanType === 4 && (
          <>
            <FieldSelect
              label="刻家分遁法"
              value={keJiaFenDun}
              onChange={(v) => onOptionChange("keJiaFenDun", String(v))}
              options={[
                { value: "zihou", label: "子后阳、午后阴" },
                { value: "jieqi", label: "按节气分阴阳遁" },
              ]}
            />
            <FieldSelect
              label="刻家子正换时"
              value={keZiZhengHuanShi}
              onChange={(v) => onOptionChange("keZiZhengHuanShi", Number(v))}
              options={[
                { value: 0, label: "不开启" },
                { value: 1, label: "子正换时" },
              ]}
            />
          </>
        )}
        {paiPanType === 6 && (
          <FieldSelect
            label="八门排法"
            value={jinhanMenPai}
            onChange={(v) => onOptionChange("jinhanMenPai", String(v))}
            options={[
              { value: "book", label: "书表直录（默认）" },
              { value: "shun", label: "全顺变体（休门北起顺布）" },
            ]}
          />
        )}
      </div>
    </section>

    {(school === "飞盘" || school === "混合") && (
      <section className="qimen-set-card">
        <h4 className="qimen-set-card-title">飞盘与混合层规则</h4>
        <div className="qimen-set-grid">
          {school === "混合" &&
            (
              [
                ["mixTian", "混合天盘"],
                ["mixXing", "混合九星"],
                ["mixMen", "混合八门"],
                ["mixShen", "混合八神"],
              ] as const
            ).map(([name, label]) => (
              <FieldSelect
                key={name}
                label={label}
                value={mixLayers[name]}
                onChange={(v) => onOptionChange(name, String(v))}
                options={[
                  { value: "", label: "按默认" },
                  { value: "zhuan", label: "转盘" },
                  { value: "fei", label: "飞盘" },
                ]}
              />
            ))}
          {(
            [
              ["feiXingShun", "飞星顺飞"],
              ["feiMenShun", "飞门顺飞"],
              ["feiShenShun", "飞神顺飞"],
              ["feiMenZhongCan", "飞门中宫参与"],
              ["feiMenZhongShow", "中门标示"],
            ] as const
          ).map(([name, label]) => (
            <FieldSelect
              key={name}
              label={label}
              value={feiOptions[name]}
              onChange={(v) => onOptionChange(name, Number(v))}
              options={[
                { value: 0, label: "关闭" },
                { value: 1, label: "开启" },
              ]}
            />
          ))}
        </div>
      </section>
    )}

    <section className="qimen-set-card">
      <h4 className="qimen-set-card-title">相关人员（年命同参）</h4>
      <QiMenRelatedPeoplePicker
        people={relatedPeople}
        disabled={!canRecalculate}
        onChange={onRelatedPeopleChange}
      />
      {relatedPending && (
        <span role="status" className="qimen-pending-note">
          相关人员已更改，等待盘面更新后可保存。
        </span>
      )}
    </section>
  </>
);
