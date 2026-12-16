import React, { forwardRef, useImperativeHandle, useState } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TabNavigation } from "@/components/ui/tab-navigation";
import { chartZoneCurrentCivil } from "../../components/time/civilZone";
import { QiMenSettingsOverlaySection } from "./QiMenSettingsOverlaySection";
import { QiMenSettingsSchoolSection } from "./QiMenSettingsSchoolSection";
import { QiMenSettingsTimeSection } from "./QiMenSettingsTimeSection";
import type {
  QiMenChartParamsInput,
  QiMenRecalculateHandler,
  UnknownRecord,
} from "./qimenTypes";
import { useQiMenSettingsState } from "./useQiMenSettingsState";

export type QimenSettingsSegment = "time" | "school" | "overlay" | "all";

export interface QiMenSettingsSidebarProps {
  chartParams?: QiMenChartParamsInput;
  chartResult?: UnknownRecord;
  onRecalculate?: QiMenRecalculateHandler;
  onSave?: () => void;
  isDrawerMode?: boolean;
  onCloseDrawer?: () => void;
  extra?: React.ReactNode;
  onSavePendingChange?: (pending: boolean) => void;
  showInterpretations?: boolean;
  onInterpretationsChange?: (show: boolean) => void;
  viewMode?: "plain" | "pro";
  onSwitchToPro?: () => void;
}

export interface QiMenSettingsHandle {
  plot: () => void;
  plotNow: () => string | undefined;
  setJianChu: (show: boolean) => void;
  save: () => void;
  setPaiPanType: (type: number) => void;
  setSchool: (school: string) => void;
}

export const QiMenSettingsSidebar = forwardRef<QiMenSettingsHandle, QiMenSettingsSidebarProps>(
  function QiMenSettingsSidebar(
    {
      chartParams = {},
      chartResult = {},
      onRecalculate,
      onSave,
      isDrawerMode = false,
      extra,
      onSavePendingChange,
      showInterpretations,
      onInterpretationsChange,
      viewMode = "pro",
      onSwitchToPro,
    }: QiMenSettingsSidebarProps,
    ref,
  ) {
    const [activeSegment, setActiveSegment] = useState<QimenSettingsSegment>("time");
    const [plainExpandedPro, setPlainExpandedPro] = useState(false);

    const state = useQiMenSettingsState({
      chartParams,
      chartResult,
      onRecalculate,
      onSavePendingChange,
      showInterpretations,
      onInterpretationsChange,
    });

    const showProSections = viewMode === "pro" || plainExpandedPro;

    useImperativeHandle(ref, () => ({
      plot: () => state.triggerRecalc(),
      setJianChu: (show) => state.onOptionChange("showJianChu", show),
      setPaiPanType: (type) => state.onOptionChange("paiPanType", type),
      setSchool: (nextSchool) => state.onOptionChange("school", nextSchool),
      plotNow: () => {
        try {
          const now = chartZoneCurrentCivil(new Date(), state.zone);
          state.setDateStr(now.date);
          state.setTimeStr(now.time);
          state.triggerRecalc(now);
        } catch {
          return "时区无效，无法取此刻。请检查时区后重试。";
        }
      },
      save: () => {
        if (!state.relatedPending) onSave?.();
      },
    }));

    const showTimeBlock = !showProSections || activeSegment === "time" || activeSegment === "all";
    const showSchoolBlock = showProSections && (activeSegment === "school" || activeSegment === "all");
    const showOverlayBlock = showProSections && (activeSegment === "overlay" || activeSegment === "all");

    return (
      <div className={`qimen-settings-root${isDrawerMode ? " is-drawer" : ""}`}>
        <div className="qimen-set-head">
          <div>
            <div className="qimen-set-title">{showProSections ? "遁甲参数设置" : "常用起局设置"}</div>
            <div className="qimen-set-subtitle">
              {showProSections ? "时空起局、流派传本与盘面叠层" : "调整时间地点、排盘与盘式"}
            </div>
          </div>
          {viewMode === "plain" && plainExpandedPro && (
            <ShadcnButton type="button" size="xs" variant="ghost" onClick={() => setPlainExpandedPro(false)}>
              返回常用
            </ShadcnButton>
          )}
        </div>

        {showProSections && (
          <div className="qimen-set-segbar">
            <TabNavigation<QimenSettingsSegment>
              variant="segmented"
              shape="rounded"
              aria-label="奇门设置分区"
              value={activeSegment}
              onValueChange={setActiveSegment}
              items={[
                { value: "time", label: "时空" },
                { value: "school", label: "流派" },
                { value: "overlay", label: "叠层" },
                { value: "all", label: "全部" },
              ]}
            />
          </div>
        )}

        <div className="qimen-set-sections">
          {showTimeBlock && (
            <QiMenSettingsTimeSection
              dateStr={state.dateStr}
              timeStr={state.timeStr}
              zone={state.zone}
              lat={state.lat}
              lon={state.lon}
              placeName={state.placeName}
              onTimePlaceApply={(next) => {
                state.setDateStr(next.date);
                state.setTimeStr(next.time);
                state.setZone(next.zone);
                state.setLat(next.lat);
                state.setLon(next.lon);
                state.setPlaceName(next.place);
                state.triggerRecalc(next);
              }}
              paiPanType={state.paiPanType}
              qijuMethod={state.qijuMethod}
              shuziReportNumber={state.shuziReportNumber}
              onShuziReportNumberInput={state.setShuziReportNumber}
              school={state.school}
              chartCategory={state.chartCategory}
              sex={state.sex}
              timeAlg={state.timeAlg}
              onOptionChange={state.onOptionChange}
              triggerRecalc={state.triggerRecalc}
              showProSections={showProSections}
              onExpandPro={() => {
                setPlainExpandedPro(true);
                setActiveSegment("school");
              }}
              onSwitchToPro={
                onSwitchToPro
                  ? () => {
                      onSwitchToPro();
                      setActiveSegment("school");
                    }
                  : undefined
              }
            />
          )}

          {showSchoolBlock && (
            <QiMenSettingsSchoolSection
              paiPanType={state.paiPanType}
              school={state.school}
              zhirunLeapDays={state.zhirunLeapDays}
              godsPreset={state.godsPreset}
              jiGongMode={state.jiGongMode}
              zhiShiType={state.zhiShiType}
              after23NewDay={state.after23NewDay}
              lateZiHourUseNextDay={state.lateZiHourUseNextDay}
              shiftPalace={state.shiftPalace}
              fengJu={state.fengJu}
              yueJiaQiJuType={state.yueJiaQiJuType}
              yearJiaJu={state.yearJiaJu}
              dayJiaJu={state.dayJiaJu}
              keJiaFenDun={state.keJiaFenDun}
              keZiZhengHuanShi={state.keZiZhengHuanShi}
              jinhanMenPai={state.jinhanMenPai}
              mixLayers={state.mixLayers}
              feiOptions={state.feiOptions}
              relatedPeople={state.relatedPeople}
              relatedPending={state.relatedPending}
              canRecalculate={Boolean(onRecalculate)}
              onOptionChange={state.onOptionChange}
              onRelatedPeopleChange={(next) => {
                state.setRelatedPeople(next);
                state.triggerRecalc({ faRelatedPeople: next });
              }}
            />
          )}

          {showOverlayBlock && (
            <QiMenSettingsOverlaySection
              paiPanType={state.paiPanType}
              school={state.school}
              anGanMode={state.anGanMode}
              showAnZhi={state.showAnZhi}
              kongMode={state.kongMode}
              kongMarkBoth={state.kongMarkBoth}
              showAllKong={state.showAllKong}
              yimaMode={state.yimaMode}
              overlays={state.overlays}
              mixLayers={state.mixLayers}
              fullNameTips={state.fullNameTips}
              showPatternInterpretation={state.showPatternInterpretation}
              onOptionChange={state.onOptionChange}
              onTogglePatternInterpretation={state.togglePatternInterpretation}
            />
          )}

          <div className="qimen-set-actions">
            <ShadcnButton type="button" onClick={() => state.triggerRecalc()}>
              起盘
            </ShadcnButton>
            <ShadcnButton
              variant="outline"
              type="button"
              disabled={!onSave || state.relatedPending}
              onClick={() => onSave && !state.relatedPending && onSave()}
            >
              保存
            </ShadcnButton>
          </div>

          {extra}
        </div>
      </div>
    );
  },
);
