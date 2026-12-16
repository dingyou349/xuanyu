import { Button as ShadcnButton } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Check, Plus, SlidersHorizontal, UserCheck, X } from "lucide-react";
import type { ReactNode } from "react";
import {
  OBSERVATION_FOCUS_TOPICS,
  OBSERVATION_READING_TONES,
  type ObservationFocusTopic,
  type ObservationPreferences,
  type ObservationReadingTone,
} from "../../pages/home/observation/observationPrefs";
import type { Chart } from "../../types";
import type { PairSourceOption } from "../pairSources";
import type { WenceTechniqueChipInfo, WenceTechniquePreset } from "../wenceTechniquePresets";
import { OracleToolOverlay } from "./OracleCommandEngine";

export interface OracleAttachMenuProps {
  compactDrawer: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contextTab: "mount" | "techniques" | "tone";
  onContextTabChange: (tab: "mount" | "techniques" | "tone") => void;
  activeChart: Chart | null;
  mountDisplayName: string;
  activeProfileName?: string;
  sourceLocked: boolean;
  quickMounting: boolean;
  mountChoices: readonly PairSourceOption[];
  mountPreviewSlot?: ReactNode;
  selectedTechniques: readonly string[];
  techniqueChips: readonly WenceTechniqueChipInfo[];
  presets: readonly WenceTechniquePreset[];
  activePreset?: WenceTechniquePreset;
  activePresetId?: string;
  prefs: ObservationPreferences;
  toneDef: { id: ObservationReadingTone; label: string; hint: string };
  hasCustomPrefs: boolean;
  onQuickMountProfile: () => void;
  onSelectMountChoice?: (choiceKey: string) => void;
  onClearMount?: () => void;
  onOpenFullMountSheet: () => void;
  onApplyPreset: (keys: readonly string[]) => void;
  onToggleTechnique: (key: string) => void;
  onSelectTone: (tone: ObservationReadingTone) => void;
  onToggleTopic: (topic: ObservationFocusTopic) => void;
}

export function OracleAttachMenu({
  compactDrawer,
  open,
  onOpenChange,
  contextTab,
  onContextTabChange,
  activeChart,
  mountDisplayName,
  activeProfileName,
  sourceLocked,
  quickMounting,
  mountChoices,
  mountPreviewSlot,
  selectedTechniques,
  techniqueChips,
  presets,
  activePreset,
  activePresetId,
  prefs,
  toneDef,
  hasCustomPrefs,
  onQuickMountProfile,
  onSelectMountChoice,
  onClearMount,
  onOpenFullMountSheet,
  onApplyPreset,
  onToggleTechnique,
  onSelectTone,
  onToggleTopic,
}: OracleAttachMenuProps) {
  return (
    <OracleToolOverlay
      compact={compactDrawer}
      open={open}
      onOpenChange={onOpenChange}
      align="start"
      label="添加参考资料与偏好"
      popoverClassName="xy-oracle-popover xy-oracle-popover-attach"
      renderTrigger={(extraProps) => (
        <ShadcnButton
          type="button"
          variant="ghost"
          size="icon-xs"
          className={`xy-oracle-ghost-btn is-icon${activeChart || hasCustomPrefs ? " has-context" : ""}`}
          aria-label="添加参考资料与偏好"
          title={
            activeChart
              ? `已关联 ${mountDisplayName} · ${activePreset ? activePreset.label : `${selectedTechniques.length} 项技法`} · ${toneDef.label}`
              : "关联命盘、选择术数技法与解读口径"
          }
          {...extraProps}
        >
          <Plus size={15} strokeWidth={2} aria-hidden="true" />
        </ShadcnButton>
      )}
    >
      <div className="xy-oracle-attach-tabs">
        <SegmentedControl
          ariaLabel="参考资料与偏好分类"
          value={contextTab}
          onValueChange={(value) => onContextTabChange(value as "mount" | "techniques" | "tone")}
          options={[
            { value: "mount", label: activeChart ? "命盘 · 已选" : "命盘" },
            { value: "techniques", label: `技法 (${selectedTechniques.length})` },
            { value: "tone", label: `口径 · ${toneDef.label}` },
          ]}
        />
      </div>

      {contextTab === "mount" && (
        <div className="xy-oracle-attach-panel">
          <div className="xy-oracle-pop-head">
            <span className="xy-oracle-pop-kicker">命盘</span>
            {activeChart && onClearMount && !sourceLocked && (
              <ShadcnButton
                type="button"
                variant="ghost"
                size="xs"
                className="xy-oracle-pop-link"
                onClick={() => {
                  onClearMount();
                  onOpenChange(false);
                }}
              >
                取消关联
              </ShadcnButton>
            )}
          </div>

          {!activeChart && !sourceLocked && (
            <ShadcnButton
              type="button"
              variant="ghost"
              size="xs"
              className="xy-oracle-pop-primary-action"
              disabled={quickMounting}
              onClick={() => {
                onQuickMountProfile();
                onOpenChange(false);
              }}
            >
              <UserCheck size={14} aria-hidden="true" />
              <span>{quickMounting ? "关联中…" : `关联「${activeProfileName || "我的命盘"}」`}</span>
            </ShadcnButton>
          )}

          {mountChoices.length > 0 && onSelectMountChoice && (
            <div className="xy-oracle-pop-section">
              <span className="xy-oracle-pop-label">最近档案</span>
              <div className="xy-oracle-pop-list">
                {mountChoices.slice(0, 6).map((choice) => {
                  const isSelected = Boolean(activeChart && choice.label.includes(activeChart.name || "\0"));
                  return (
                    <ShadcnButton
                      key={choice.key}
                      type="button"
                      variant="ghost"
                      size="xs"
                      className={`xy-oracle-pop-item${isSelected ? " is-selected" : ""}`}
                      onClick={() => {
                        onSelectMountChoice(choice.key);
                        onOpenChange(false);
                      }}
                    >
                      <span className="xy-oracle-pop-item-title">{choice.label}</span>
                      {isSelected && <Check size={13} aria-hidden="true" />}
                    </ShadcnButton>
                  );
                })}
              </div>
            </div>
          )}

          {mountPreviewSlot && <div className="xy-oracle-pop-preview">{mountPreviewSlot}</div>}

          <div className="xy-oracle-pop-foot">
            <ShadcnButton
              type="button"
              variant="outline"
              size="xs"
              onClick={() => {
                onOpenChange(false);
                onOpenFullMountSheet();
              }}
            >
              <SlidersHorizontal size={12} aria-hidden="true" />
              合盘与更多
            </ShadcnButton>
          </div>
        </div>
      )}

      {contextTab === "techniques" && (
        <div className="xy-oracle-attach-panel">
          <div className="xy-oracle-pop-head">
            <span className="xy-oracle-pop-kicker">技法</span>
            <ShadcnButton
              type="button"
              variant="ghost"
              size="xs"
              className="xy-oracle-pop-link"
              onClick={() => {
                onOpenChange(false);
                onOpenFullMountSheet();
              }}
            >
              全部技法
            </ShadcnButton>
          </div>

          <div className="xy-oracle-pop-presets">
            {presets.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <ShadcnButton
                  key={preset.id}
                  type="button"
                  variant="ghost"
                  size="xs"
                  className={`xy-oracle-preset-row${active ? " is-selected" : ""}`}
                  onClick={() => onApplyPreset(preset.keys)}
                >
                  <div className="xy-oracle-preset-copy">
                    <strong>{preset.label}</strong>
                    <span>{preset.description}</span>
                  </div>
                  {active && <Check size={14} aria-hidden="true" />}
                </ShadcnButton>
              );
            })}
          </div>

          {techniqueChips.length > 0 && (
            <div className="xy-oracle-pop-section">
              <span className="xy-oracle-pop-label">已选</span>
              <div className="xy-oracle-pop-chips">
                {techniqueChips.map((chip) => (
                  <ShadcnButton
                    key={chip.key}
                    type="button"
                    variant="ghost"
                    size="xs"
                    className={`xy-oracle-mini-chip is-${chip.status}`}
                    onClick={() => onToggleTechnique(chip.key)}
                    title={`${chip.label}（${chip.status === "ready" ? "已就绪" : "待算盘"}）· 点击移除`}
                  >
                    <span className={`xy-oracle-chip-dot is-${chip.status}`} aria-hidden="true" />
                    <span>{chip.label}</span>
                    <X size={11} aria-hidden="true" />
                  </ShadcnButton>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {contextTab === "tone" && (
        <div className="xy-oracle-attach-panel">
          <div className="xy-oracle-pop-head">
            <span className="xy-oracle-pop-kicker">解读口径</span>
          </div>

          <div className="xy-oracle-pop-section">
            <span className="xy-oracle-pop-label">风格</span>
            <SegmentedControl
              ariaLabel="解读风格"
              value={prefs.readingTone}
              onValueChange={onSelectTone}
              options={OBSERVATION_READING_TONES.map((t) => ({
                value: t.id,
                label: t.label,
                title: t.hint,
              }))}
            />
          </div>

          <div className="xy-oracle-pop-section">
            <span className="xy-oracle-pop-label">关注方向</span>
            <div className="xy-oracle-pop-chips">
              {OBSERVATION_FOCUS_TOPICS.map((topic) => {
                const active = prefs.focusTopics.includes(topic.id);
                return (
                  <ShadcnButton
                    key={topic.id}
                    type="button"
                    variant="ghost"
                    size="xs"
                    className={`xy-oracle-mini-chip${active ? " is-picked" : ""}`}
                    aria-pressed={active}
                    onClick={() => onToggleTopic(topic.id)}
                  >
                    <span>{topic.label}</span>
                  </ShadcnButton>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </OracleToolOverlay>
  );
}
