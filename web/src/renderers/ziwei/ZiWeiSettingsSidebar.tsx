import { TabNavigation } from "@/components/ui/tab-navigation";
import React, { useState } from "react";
import { readZiWeiExtraOptions } from "../../platform/ziwei/ziweiExtraOptions";
import type {
  ChartStarRef,
  SiHuaTable,
  StarLightTable,
} from "./ziweiDisplayOverrides";
import type { ZiWeiDisplayOptions, ZiWeiSchoolOptions } from "./ziweiSettingsConfig";
import {
  ZiWeiSettingsDisplaySection,
  ZiWeiSettingsPlainClarity,
} from "./ZiWeiSettingsDisplaySection";
import { ZiWeiSettingsSchoolSection } from "./ZiWeiSettingsSchoolSection";
import { ZiWeiSettingsTimeSection } from "./ZiWeiSettingsTimeSection";
import type { ZiWeiChartParamsLike } from "./ziweiTypes";

export type { ZiWeiDisplayOptions, ZiWeiSchoolOptions } from "./ziweiSettingsConfig";

/** 本版不提供的项（缺输入/引擎不支持）的统一说明；已接线项不得使用。 */
const NowireHint: React.FC<{ text: string }> = ({ text }) => (
  <small className="ziwei-nowire-hint">本版不提供 · {text}</small>
);

export interface ZiWeiSettingsSidebarProps {
  chartParams?: ZiWeiChartParamsLike | null;
  chartName?: string;
  displayOptions: ZiWeiDisplayOptions;
  onUpdateDisplayOptions: (patch: Partial<ZiWeiDisplayOptions>) => void;
  schoolOptions: ZiWeiSchoolOptions;
  onUpdateSchoolOptions: (patch: Partial<ZiWeiSchoolOptions>) => void;
  onRecalculate?(updatedParams?: ZiWeiChartParamsLike, updatedName?: string): void;
  zeriMode?: boolean;
  sidebarExtra?: React.ReactNode;
  onChooseLocation?: () => void;
  onNow?: () => void;
  /** 已保存的自定义四化表（null = 无有效数据/坏数据已回退）。 */
  customSihuaTable?: SiHuaTable | null;
  /** 本地自定义四化表坏数据/补全提示（显示层已回退）。 */
  customSihuaNotice?: string | null;
  /** 保存自定义四化表；返回是否成功写入 localStorage。 */
  onSaveCustomSihua?: (table: SiHuaTable) => boolean;
  /** 已保存的自定义亮度表（null = 无有效数据/坏数据已回退）。 */
  customBrightnessTable?: StarLightTable | null;
  /** 本地自定义亮度表坏数据/补全提示（显示层已回退）。 */
  customBrightnessNotice?: string | null;
  /** 当前盘出现的星曜/地支，用于自定义亮度编辑器的覆盖模板。 */
  chartStars?: ChartStarRef[];
  /** 保存自定义亮度表；返回是否成功写入 localStorage。 */
  onSaveCustomBrightness?: (table: StarLightTable) => boolean;
  isDrawerMode?: boolean;
  onCloseDrawer?: () => void;
  /** 当前是否有传本参数偏离默认口径、由本地 TS 引擎接管。 */
  localEngineActive?: boolean;
  /** 本地引擎重排失败时的明确原因（失败时回退后端盘，不伪造）。 */
  localEngineError?: string | null;
  /** 存档里非法/不支持的传本参数提示（已按默认口径回显）。 */
  schoolOptionsNotice?: string | null;
  /** 当前工作台模式：简明模式优先展示常用设置，专业模式展示三段式全量面板。 */
  viewMode?: "plain" | "pro";
  /** 简明模式下点击切入专业研盘的可选回调。 */
  onSwitchToPro?: () => void;
}

export const ZiWeiSettingsSidebar: React.FC<ZiWeiSettingsSidebarProps> = ({
  chartParams,
  displayOptions,
  onUpdateDisplayOptions,
  schoolOptions,
  onUpdateSchoolOptions,
  onRecalculate,
  zeriMode = false,
  sidebarExtra,
  onChooseLocation,
  onNow,
  customSihuaTable = null,
  customSihuaNotice = null,
  onSaveCustomSihua,
  customBrightnessTable = null,
  customBrightnessNotice = null,
  chartStars = [],
  onSaveCustomBrightness,
  isDrawerMode = false,
  localEngineActive = false,
  localEngineError = null,
  schoolOptionsNotice = null,
  viewMode = "pro",
  onSwitchToPro,
}) => {
  const [openSections, setOpenSections] = useState({
    timeSpace: true,
    school: true,
  });
  const [plainExpandedPro, setPlainExpandedPro] = useState<boolean>(() =>
    Boolean(customSihuaNotice || customBrightnessNotice || localEngineError || schoolOptionsNotice),
  );
  const showProView = viewMode === "pro" || zeriMode || plainExpandedPro;
  const [activeSegment, setActiveSegment] = useState<"time" | "school" | "display" | "all">(() =>
    customSihuaNotice || customBrightnessNotice ? "school" : "time",
  );
  const showTime = activeSegment === "all" || activeSegment === "time";
  const showSchool = activeSegment === "all" || activeSegment === "school";
  const showDisplay = activeSegment === "all" || activeSegment === "display";

  const overlayExtras = (() => {
    try {
      return readZiWeiExtraOptions({ options: schoolOptions });
    } catch {
      return {} as Record<string, unknown>;
    }
  })();

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const timeSpaceCard = (
    <ZiWeiSettingsTimeSection
      open={openSections.timeSpace}
      onToggle={() => toggleSection("timeSpace")}
      chartParams={chartParams}
      schoolOptions={schoolOptions}
      onUpdateSchoolOptions={onUpdateSchoolOptions}
      onRecalculate={onRecalculate}
      zeriMode={zeriMode}
      onChooseLocation={onChooseLocation}
      onNow={onNow}
      noLongitudeHint={
        <NowireHint text="缺出生地经度，无法计算真太阳时；可选择直接时间。" />
      }
    />
  );

  return (
    <div
      className={`ziwei-settings-sidebar ziwei-settings-v2 ${isDrawerMode ? "is-drawer-mode" : ""} ${
        showProView ? "is-pro-settings" : "is-plain-settings"
      }`}
      data-workbench-settings={isDrawerMode ? "sheet" : undefined}
      data-testid="ziwei-settings-sidebar"
    >
      {!isDrawerMode ? (
        <div className="xuanyu-side-panel-heading ziwei-set-header">
          <div>
            <div className="xuanyu-side-panel-title">{showProView ? "紫微设置" : "常用设置"}</div>
            <div className="xuanyu-side-panel-subtitle">
              {showProView ? "时间步进、流派传本与盘面叠层" : "调整生辰时空与盘面清爽度"}
            </div>
          </div>
          {viewMode === "plain" && plainExpandedPro && (
            <button type="button" className="ziwei-set-back-plain-btn" onClick={() => setPlainExpandedPro(false)}>
              返回常用
            </button>
          )}
        </div>
      ) : viewMode === "plain" && plainExpandedPro ? (
        <div className="ziwei-set-drawer-back-row">
          <button type="button" className="ziwei-set-back-plain-btn" onClick={() => setPlainExpandedPro(false)}>
            返回常用
          </button>
        </div>
      ) : null}

      {showProView && (
        <div className="ziwei-set-segbar">
          <TabNavigation<"time" | "school" | "display" | "all">
            variant="segmented"
            shape="rounded"
            className="w-full"
            aria-label="紫微设置分区"
            value={activeSegment}
            onValueChange={setActiveSegment}
            items={[
              { value: "time", label: "时空" },
              { value: "school", label: "流派" },
              { value: "display", label: "盘面" },
              { value: "all", label: "全部" },
            ]}
          />
        </div>
      )}

      <div className="xuanyu-ziwei-input-stack ziwei-set-stack">
        {sidebarExtra}

        {!showProView ? (
          <>
            {timeSpaceCard}
            <ZiWeiSettingsPlainClarity
              displayOptions={displayOptions}
              onUpdateDisplayOptions={onUpdateDisplayOptions}
              onExpandProSchool={() => {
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
          </>
        ) : (
          <>
            {(localEngineActive || localEngineError || schoolOptionsNotice) && (
              <div className="ziwei-nowire-banner" role="note">
                {localEngineActive && (
                  <span className="ziwei-local-engine-tag">当前：已按本机传本设置重排</span>
                )}
                {localEngineError && (
                  <span className="ziwei-custom-warning" role="alert">
                    {" "}重排失败，已按默认设置显示：{localEngineError}
                  </span>
                )}
                {schoolOptionsNotice && (
                  <span className="ziwei-custom-warning" role="status">
                    {" "}{schoolOptionsNotice}
                  </span>
                )}
              </div>
            )}

            {showTime && timeSpaceCard}

            {showSchool && (
              <ZiWeiSettingsSchoolSection
                open={openSections.school}
                onToggle={() => toggleSection("school")}
                schoolOptions={schoolOptions}
                onUpdateSchoolOptions={onUpdateSchoolOptions}
                customSihuaTable={customSihuaTable}
                customSihuaNotice={customSihuaNotice}
                onSaveCustomSihua={onSaveCustomSihua}
                customBrightnessTable={customBrightnessTable}
                customBrightnessNotice={customBrightnessNotice}
                chartStars={chartStars}
                onSaveCustomBrightness={onSaveCustomBrightness}
              />
            )}

            {showDisplay && (
              <ZiWeiSettingsDisplaySection
                displayOptions={displayOptions}
                onUpdateDisplayOptions={onUpdateDisplayOptions}
                schoolOptions={schoolOptions}
                onUpdateSchoolOptions={onUpdateSchoolOptions}
                overlayExtras={overlayExtras}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
};
