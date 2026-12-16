import React from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { FieldSelect } from "../../components/shared";
import {
  ANGAN_MODE_OPTIONS,
  KONG_MODE_OPTIONS,
  MA_MODE_OPTIONS,
} from "../../platform/qimen/DunJiaCalc";
import type { QimenOverlayOptions } from "../../platform/qimen/qimenOverlays";
import { QiMenJianChuField } from "./QiMenJianChu";
import { QiMenOverlayControls } from "./QiMenOverlay";
import type { QiMenSettingsOptionValue } from "./useQiMenSettingsState";

export interface QiMenSettingsOverlaySectionProps {
  paiPanType: number;
  school: string;
  anGanMode: string;
  showAnZhi: number;
  kongMode: string;
  kongMarkBoth: number;
  showAllKong: number;
  yimaMode: string;
  overlays: Partial<QimenOverlayOptions>;
  mixLayers: Record<string, string>;
  fullNameTips: number;
  showPatternInterpretation: boolean;
  onOptionChange: (key: string, value: QiMenSettingsOptionValue) => void;
  onTogglePatternInterpretation: () => void;
}

export const QiMenSettingsOverlaySection: React.FC<QiMenSettingsOverlaySectionProps> = ({
  paiPanType,
  school,
  anGanMode,
  showAnZhi,
  kongMode,
  kongMarkBoth,
  showAllKong,
  yimaMode,
  overlays,
  mixLayers,
  fullNameTips,
  showPatternInterpretation,
  onOptionChange,
  onTogglePatternInterpretation,
}) => (
  <section className="qimen-set-card">
    <h4 className="qimen-set-card-title">盘面叠层与标注</h4>
    <div className="qimen-set-grid">
      <FieldSelect
        label="暗干"
        value={anGanMode}
        onChange={(val) => onOptionChange("anGanMode", String(val))}
        options={ANGAN_MODE_OPTIONS}
      />
      <FieldSelect
        label="暗支（随暗干）"
        value={showAnZhi}
        onChange={(val) => onOptionChange("showAnZhi", Number(val))}
        options={[
          { value: 0, label: "不显示" },
          { value: 1, label: "显示" },
        ]}
      />
      <FieldSelect
        label="空亡"
        value={kongMode}
        onChange={(val) => onOptionChange("kongMode", String(val))}
        options={KONG_MODE_OPTIONS}
      />
      <FieldSelect
        label="空亡标注"
        value={kongMarkBoth}
        onChange={(val) => onOptionChange("kongMarkBoth", Number(val))}
        options={[
          { value: 0, label: "单一模式(默认)" },
          { value: 1, label: "日空时空并标" },
        ]}
      />
      <FieldSelect
        label="四柱空亡"
        value={showAllKong}
        onChange={(val) => onOptionChange("showAllKong", Number(val))}
        options={[
          { value: 0, label: "不显示(默认)" },
          { value: 1, label: "显示年月日时空" },
        ]}
      />
      <FieldSelect
        label="驿马"
        value={yimaMode}
        onChange={(val) => onOptionChange("yimaMode", String(val))}
        options={MA_MODE_OPTIONS}
      />
      {paiPanType !== 6 && (
        <QiMenOverlayControls
          options={{ ...overlays, ...mixLayers, school }}
          onOptionChange={onOptionChange}
        />
      )}
      <QiMenJianChuField
        show={Boolean(overlays.showJianChu)}
        onChange={(value) => onOptionChange("showJianChu", value)}
      />
      <FieldSelect
        label="词条标题全名"
        value={fullNameTips}
        onChange={(val) => onOptionChange("fullNameTips", Number(val))}
        options={[
          { value: 0, label: "简称(默认)" },
          { value: 1, label: "带星/门/神全名" },
        ]}
      />
      <div className="qimen-toggle-field">
        <span>格局释义</span>
        <ShadcnButton
          size="sm"
          variant={showPatternInterpretation ? "secondary" : "outline"}
          type="button"
          aria-label="格局释义"
          aria-pressed={showPatternInterpretation}
          onClick={onTogglePatternInterpretation}
        >
          {showPatternInterpretation ? "显示" : "隐藏"}
        </ShadcnButton>
      </div>
    </div>
  </section>
);
