import { useEffect, useMemo, useState } from "react";
import { Layers, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { OverlayShell } from "@/components/ui/overlay-chrome";
import { Icon } from "@/design/icons";
import type { AiMode, ThinkingLevel } from "../aiModelService";
import type { Chart } from "../types";
import type { AskMode } from "./AiAgentModeMenu";
import type { AiSendContextResult } from "./aiSendContext";
import type { ContextLayerSummary } from "./provenanceContracts";
import {
  WENCE_CASE_PRESETS,
  WENCE_CHART_PRESETS,
  resolveActivePresetId,
  type WenceTechniqueChipInfo,
} from "./wenceTechniquePresets";
import {
  deriveContextInspection,
  formatContextStatusBadge,
  type DerivedContextInspection,
  type DerivedContextLedgerRow,
} from "./contextInspectionDerivation";
import {
  ContextLedgerSection,
  ContextModelSettingsSection,
  ContextRawMessagesSection,
  ContextTechHubSection,
} from "./AiContextInspectorSections";

export { deriveContextInspection, formatContextStatusBadge };
export type { DerivedContextInspection, DerivedContextLedgerRow };

export interface AiContextInspectorDrawerProps {
  open: boolean;
  onClose: () => void;
  context: AiSendContextResult | null;
  error?: string | null;
  contextLayers?: readonly ContextLayerSummary[];
  modelLabel?: string;
  aiMode?: AiMode;
  askMode?: AskMode;
  temperature?: number | null;
  topP?: number | null;
  thinkingLevel?: ThinkingLevel;
  thinkingLabel?: string;
  samplingSummary?: string;
  activeChart?: Chart | null;
  partnerChart?: Chart | null;
  activeProfileName?: string;
  sourceLocked?: boolean;
  quickMounting?: boolean;
  selectedTechniques?: readonly string[];
  techniqueChips?: readonly WenceTechniqueChipInfo[];
  contextCalculating?: boolean;
  sourceContextEnabled?: boolean;
  pending?: boolean;
  onQuickMountProfile?: () => void;
  onOpenSourcePicker?: () => void;
  onOpenTechniqueModal?: () => void;
  onToggleTechnique?: (key: string) => void;
  onApplyPreset?: (keys: readonly string[]) => void;
  onOpenAdvancedSettings?: () => void;
  evidenceGuideCount?: number;
  evidenceGuideChars?: number;
}

/**
 * 本轮实发透视抽屉。
 * 合并升级发送前预览与多技法工作台：按 11 层（含软件帮助与依据索引）透明展示
 * 实发账目、当前模型与采样深度，以及可折叠的完整发送内容原文。
 */
export function AiContextInspectorDrawer({
  open,
  onClose,
  context,
  error,
  contextLayers,
  modelLabel,
  aiMode,
  askMode,
  temperature,
  topP,
  thinkingLevel,
  thinkingLabel,
  activeChart,
  partnerChart,
  activeProfileName,
  sourceLocked = false,
  quickMounting = false,
  selectedTechniques = [],
  techniqueChips = [],
  contextCalculating = false,
  sourceContextEnabled = true,
  pending = false,
  onQuickMountProfile,
  onOpenSourcePicker,
  onOpenTechniqueModal,
  onToggleTechnique,
  onApplyPreset,
  onOpenAdvancedSettings,
  evidenceGuideCount,
  evidenceGuideChars,
}: AiContextInspectorDrawerProps) {
  const [inspectedTechKey, setInspectedTechKey] = useState<string | null>(null);
  const [rawMessagesOpen, setRawMessagesOpen] = useState(false);

  const inspection = useMemo(
    () =>
      deriveContextInspection(context, {
        externalLayers: contextLayers,
        evidenceGuideCount,
        evidenceGuideChars,
      }),
    [context, contextLayers, evidenceGuideCount, evidenceGuideChars],
  );

  useEffect(() => {
    if (inspectedTechKey && !techniqueChips.some((chip) => chip.key === inspectedTechKey)) {
      setInspectedTechKey(null);
    }
  }, [techniqueChips, inspectedTechKey]);

  const modeKind: "chart" | "case" = activeChart?.recordType === "case" ? "case" : "chart";
  const presets = modeKind === "case" ? WENCE_CASE_PRESETS : WENCE_CHART_PRESETS;
  const activePresetId = resolveActivePresetId(selectedTechniques, modeKind);
  const inspectedChip = techniqueChips.find((chip) => chip.key === inspectedTechKey) ?? null;

  const subtitleText = context
    ? `本轮合计 ${context.totalChars.toLocaleString()} 字 · 基础设定 ${context.systemChars.toLocaleString()} 字${pending || contextCalculating ? " · 计算更新中" : ""}`
    : "发送前实时核对本轮发给 AI 的内容";

  const showTechHub = Boolean(
    activeChart !== undefined ||
      techniqueChips.length > 0 ||
      onOpenTechniqueModal ||
      onApplyPreset ||
      onQuickMountProfile,
  );

  return (
    <ResponsiveDialog
      open={open}
      label="本轮发送给 AI 的内容"
      onClose={onClose}
      className="w-full max-w-2xl"
    >
      <OverlayShell
        variant="plain"
        ignoreDrawerSwipe="body-scroll-handoff"
        title={<h2 className="font-serif text-[17px] font-semibold tracking-[0.02em] text-xy-text">本轮发送给 AI 的内容</h2>}
        subtitle={<span className="xy-telemetry-num text-xs text-xy-text-muted">{subtitleText}</span>}
        close={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="关闭本轮发送给 AI 的内容"
            onClick={onClose}
          >
            <Icon name="close" size={16} />
          </Button>
        }
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {onOpenAdvancedSettings && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    onClose();
                    onOpenAdvancedSettings();
                  }}
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  进阶设置
                </Button>
              )}
              {onOpenTechniqueModal && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onClose();
                    onOpenTechniqueModal();
                  }}
                >
                  <Layers size={14} aria-hidden="true" />
                  管理命盘与技法
                </Button>
              )}
            </div>
            <Button type="button" variant="default" size="sm" onClick={onClose}>
              完成查看
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4" data-testid="ai-context-inspector-drawer">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-xy-danger/35 bg-xy-danger/10 px-3 py-2 text-xs text-xy-danger"
            >
              模版错误：{error}（已阻止发送）
            </div>
          )}

          {showTechHub && (
            <ContextTechHubSection
              activeChart={activeChart}
              partnerChart={partnerChart}
              activeProfileName={activeProfileName}
              sourceLocked={sourceLocked}
              quickMounting={quickMounting}
              sourceContextEnabled={sourceContextEnabled}
              presets={presets}
              activePresetId={activePresetId}
              techniqueChips={techniqueChips}
              inspectedTechKey={inspectedTechKey}
              inspectedChip={inspectedChip}
              onInspectTechKey={setInspectedTechKey}
              onQuickMountProfile={onQuickMountProfile}
              onOpenSourcePicker={onOpenSourcePicker}
              onOpenTechniqueModal={onOpenTechniqueModal}
              onToggleTechnique={onToggleTechnique}
              onApplyPreset={onApplyPreset}
            />
          )}

          <ContextLedgerSection context={context} inspection={inspection} />

          <ContextModelSettingsSection
            modelLabel={modelLabel}
            aiMode={aiMode}
            askMode={askMode}
            temperature={temperature}
            topP={topP}
            thinkingLevel={thinkingLevel}
            thinkingLabel={thinkingLabel}
          />

          {context && context.messages.length > 0 && (
            <ContextRawMessagesSection
              context={context}
              open={rawMessagesOpen}
              onOpenChange={setRawMessagesOpen}
            />
          )}
        </div>
      </OverlayShell>
    </ResponsiveDialog>
  );
}
