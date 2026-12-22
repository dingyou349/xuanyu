import { Button as ShadcnButton } from "@/components/ui/button";
import { ChevronDown, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import type { Chart } from "../types";
import {
  SUPPORTED_TECHNIQUES,
  type TechniqueDefinition,
} from "../aiTechniqueContext";
import { resolveTechniqueSnapshotForChart } from "./techniqueSnapshots";
import { AiCard } from "./AiCard";
import { AiMiniButton } from "./AiMiniButton";
import type { PairContextLayer } from "./pairContext";
import { AiTechniqueMenu } from "./AiMountToolbar";
import { mountTechniqueDisplayName } from "./mountTechniqueNames";
import { resolveTechniqueDisplayLabel } from "./wenceTechniquePresets";
import type { MountLayerBudgetStat } from "./mountBudget";
import {
  dynamicTechniqueSectionsStore,
  techniqueContentStore,
} from "./techniqueContentSettings";
import type { AiTechniqueMountSettingsTarget } from "./AiTechniqueMountSettingsDrawer";
import {
  AiTechniqueDropdownBody,
  baseTechniqueKeyOf,
  TechniquePreviewItem,
  useTechniqueSelectorState,
  type TechniqueCategoryFilter,
} from "./AiTechniqueSelectorParts";

export type TechniquePreviewLayer = Omit<PairContextLayer, "status"> & {
  status: PairContextLayer["status"] | "loading";
};

export interface AiTechniqueSelectorProps {
  techniqueContext: { summary: string; fullText: string };
  currentChart?: Chart | null;
  selectedTechniques: string[];
  techniqueCategory: TechniqueCategoryFilter;
  setTechniqueCategory: (cat: TechniqueCategoryFilter) => void;
  displayedTechniques: TechniqueDefinition[];
  onToggleTechnique: (key: string) => void;
  onSelectAll: () => void;
  onSelectRecommended: () => void;
  onClearAll: () => void;
  onLoadCurrentChart: () => void;
  onApplyPreset?: (preset: "default" | "western" | "eastern" | "vedic" | "divination") => void;
  directedStatus?: Record<string, "loading" | "ready" | "missing">;
  previewLayers?: TechniquePreviewLayer[];
  previewSourceText?: string;
  previewEnabled?: boolean;
  previewLoading?: boolean;
  sourceLoading?: boolean;
  onRetryPreview?: () => void;
  budgetLayerStats?: Record<string, MountLayerBudgetStat>;
  onOpenTechniqueSettings?: (target: AiTechniqueMountSettingsTarget) => void;
}

type PreviewProps = Pick<
  AiTechniqueSelectorProps,
  | "techniqueContext"
  | "currentChart"
  | "selectedTechniques"
  | "previewLayers"
  | "previewSourceText"
  | "previewEnabled"
  | "previewLoading"
  | "sourceLoading"
  | "onRetryPreview"
  | "budgetLayerStats"
  | "onOpenTechniqueSettings"
> & { defaultCollapsed?: boolean };

export function AiTechniqueContextPreview({
  techniqueContext,
  currentChart,
  selectedTechniques,
  previewLayers = [],
  previewSourceText,
  previewEnabled = true,
  previewLoading = false,
  sourceLoading = false,
  onRetryPreview,
  budgetLayerStats,
  onOpenTechniqueSettings,
  defaultCollapsed = false,
}: PreviewProps) {
  useSyncExternalStore(
    techniqueContentStore.subscribe,
    techniqueContentStore.serialized,
    techniqueContentStore.serialized,
  );
  useSyncExternalStore(
    dynamicTechniqueSectionsStore.subscribe,
    dynamicTechniqueSectionsStore.serialized,
    dynamicTechniqueSectionsStore.serialized,
  );
  const compact = defaultCollapsed || previewLayers.length > 8;
  return (
    <section
      className="ai-technique-context-preview"
      role="region"
      aria-label="本轮参考资料预览"
      aria-busy={previewLoading}
    >
      <h4>本轮参考资料（预览）</h4>
      {!previewEnabled ? (
        <p>已关闭自动附带命盘与技法资料，本轮不会发送这些内容。</p>
      ) : sourceLoading ? (
        <p>正在读取所选档案…</p>
      ) : !currentChart ? (
        <p>请选择命盘或事盘，选择技法后可在此查看对应结果。</p>
      ) : selectedTechniques.length === 0 ? (
        <p>请选择要合参的技法。</p>
      ) : (
        <>
          {previewSourceText && (
            <details className="ai-technique-preview-item" open={!defaultCollapsed}>
              <summary>
                <span className="ai-technique-preview-title">案例前提</span>
                <span className="ai-technique-preview-badges">
                  <span className="ai-technique-preview-status">已载入</span>
                </span>
              </summary>
              <pre className="ai-context-preview-pre">{previewSourceText}</pre>
            </details>
          )}
          {previewLayers.length ? (
            previewLayers.map((layer) => {
              const baseKey = baseTechniqueKeyOf(layer.key);
              const clipStat = budgetLayerStats?.[layer.key] ?? budgetLayerStats?.[baseKey];
              return (
                <TechniquePreviewItem
                  layer={layer}
                  compact={compact}
                  currentChart={currentChart}
                  clipStat={clipStat}
                  onOpenTechniqueSettings={onOpenTechniqueSettings}
                  key={`${layer.key}:${compact ? "many" : "few"}`}
                />
              );
            })
          ) : (
            <details className="ai-technique-preview-item" open={!defaultCollapsed}>
              <summary>
                <span className="ai-technique-preview-title">合参资料</span>
                <span className="ai-technique-preview-badges">
                  <span className="ai-technique-preview-status">{previewLoading ? "计算中" : "已载入"}</span>
                </span>
              </summary>
              <pre className="ai-context-preview-pre">
                {techniqueContext.fullText || (previewLoading ? "正在计算当前盘的技法资料…" : "当前没有可展示的资料。")}
              </pre>
            </details>
          )}
          {!previewLoading && onRetryPreview && previewLayers.some((layer) => layer.status === "missing") && (
            <ShadcnButton
              unstyled
              type="button"
              className="ai-technique-preview-retry"
              onClick={onRetryPreview}
            >
              重试未完成技法
            </ShadcnButton>
          )}
        </>
      )}
    </section>
  );
}

export function AiTechniqueSelector({
  techniqueContext,
  currentChart,
  selectedTechniques,
  techniqueCategory,
  setTechniqueCategory,
  displayedTechniques,
  onToggleTechnique,
  onSelectAll,
  onSelectRecommended,
  onClearAll,
  onLoadCurrentChart,
  onApplyPreset,
  directedStatus,
  previewLayers = [],
  previewSourceText,
  previewEnabled = true,
  previewLoading = false,
  sourceLoading = false,
  onRetryPreview,
  budgetLayerStats,
  onOpenTechniqueSettings,
}: AiTechniqueSelectorProps) {
  const {
    isDropdownOpen,
    setIsDropdownOpen,
    detailSearch,
    setDetailSearch,
    dropdownRef,
    dropdownId,
    filteredDisplayedTechniques,
    mountedTechniques,
    originalEntries,
    previewStatus,
    originalReady,
    isDefaultPreset,
  } = useTechniqueSelectorState({
    displayedTechniques,
    selectedTechniques,
    previewLayers,
    directedStatus,
    currentChart,
  });

  return (
    <AiCard
      className="ai-technique-workspace-card"
      title="合参技法选择"
      actions={
        <span
          className="ai-mounted-count-badge"
          title={`已选 ${selectedTechniques.length} 门技法；补充技法 ${originalReady}/${originalEntries.length} 门已真实成盘（未成盘会如实提示，不会伪造数据）`}
        >
          已选 {selectedTechniques.length} / {SUPPORTED_TECHNIQUES.length} 门
          {originalEntries.length > 0 ? ` · 成盘 ${originalReady}/${originalEntries.length}` : ""}
        </span>
      }
    >
      {currentChart ? (
        <div className="ai-chart-badge-row">
          <div className="ai-chart-badge-info">
            <span className="ai-chart-badge-name">
              已关联{currentChart.recordType === "case" ? "事盘" : "命盘"}：{currentChart.name || "当前排盘"} ·{" "}
              {resolveTechniqueDisplayLabel(currentChart.kind)}
            </span>
            <span className="ai-chart-badge-sub">
              {currentChart.params?.date
                ? `${currentChart.recordType === "case" ? "起盘时间" : "公历"} ${currentChart.params.date} ${currentChart.params.time || ""} · 经纬坐标与节气`
                : "已载入精密天象坐标与四柱神煞数据源"}
            </span>
          </div>
          <ShadcnButton
            unstyled
            type="button"
            className="ai-chart-reload-btn"
            onClick={onLoadCurrentChart}
            title="重新同步当前主工作台命盘数据至灵枢问策"
          >
            同步
          </ShadcnButton>
        </div>
      ) : (
        <div className="ai-chart-unbound-note">
          <div className="unbound-text">
            <strong>全景学术研判模式</strong>
            <span>未绑定实体排盘，将基于命理学典籍全景理论进行多流派综合探讨。</span>
          </div>
        </div>
      )}

      <div className="ai-mounted-deck-container">
        <div className="ai-mounted-deck-header">
          <span className="deck-title">当前已选核心 ({mountedTechniques.length})</span>
          {mountedTechniques.length > 0 && (
            <ShadcnButton
              unstyled
              type="button"
              className="deck-clear-link"
              onClick={onClearAll}
              title="一键移除所有已选技法"
            >
              全部取消
            </ShadcnButton>
          )}
        </div>
        <div className="ai-mounted-pills-deck">
          {mountedTechniques.length > 0 ? (
            mountedTechniques.map((t) => {
              const name = mountTechniqueDisplayName(t);
              const layerStatus = previewStatus.get(t.key) ?? (t.originalKey ? directedStatus?.[t.originalKey] : undefined);
              const pillState = !currentChart
                ? "idle"
                : layerStatus === "loading"
                  ? "loading"
                  : layerStatus === "ready" ||
                      (!t.originalKey && Boolean(currentChart)) ||
                      Boolean(t.originalKey && resolveTechniqueSnapshotForChart(t.originalKey, currentChart))
                    ? "ready"
                    : "missing";
              return (
                <ShadcnButton
                  unstyled
                  key={t.key}
                  type="button"
                  className={`ai-mounted-pill is-${pillState}`}
                  onClick={() => onToggleTechnique(t.key)}
                  title={`点击移除【${name}】`}
                  aria-label={`移除技法 ${name}`}
                >
                  <span className={`pill-status-dot is-${pillState}`} aria-hidden="true" />
                  <span className="pill-name">{name}</span>
                  <span className="pill-close" aria-hidden="true">
                    <X size={11} />
                  </span>
                </ShadcnButton>
              );
            })
          ) : (
            <div className="ai-mounted-empty-note">
              <span>暂未选用任何技法，请点击下方快捷预设或列表勾选</span>
            </div>
          )}
        </div>
      </div>

      <div className="ai-preset-pills-row">
        <ShadcnButton
          unstyled
          type="button"
          className={`ai-preset-chip ${isDefaultPreset ? "is-active-preset" : ""}`}
          aria-current={isDefaultPreset ? "true" : undefined}
          onClick={onSelectRecommended}
          title="默认选用：占星 + 八字 + 紫微斗数 + 七政四余 + 印度占星"
        >
          <span>默认五维合参 (占星+八字+紫微+七政+印占)</span>
        </ShadcnButton>

        {onApplyPreset && (
          <>
            <AiMiniButton onClick={() => onApplyPreset("western")} title="仅选用西洋占星全套技法">
              全量西洋
            </AiMiniButton>
            <AiMiniButton onClick={() => onApplyPreset("eastern")} title="仅选用东方命理术数技法">
              全量东方
            </AiMiniButton>
            <AiMiniButton onClick={() => onApplyPreset("vedic")} title="仅选用印度吠陀占星技法">
              吠陀印占
            </AiMiniButton>
          </>
        )}

        <AiMiniButton
          onClick={onSelectAll}
          title={`全选全部 ${SUPPORTED_TECHNIQUES.length} 门技法（未成盘者会如实标注）`}
        >
          全选技法
        </AiMiniButton>
      </div>

      <div className="ai-reference-mount-techniques">
        <strong>使用技法</strong>
        {currentChart ? (
          <AiTechniqueMenu
            chart={currentChart}
            disabled={sourceLoading}
            selectedTechniques={selectedTechniques}
            onToggleTechnique={onToggleTechnique}
            onClearTechniques={onClearAll}
          />
        ) : (
          <span>请选择命盘或事盘后选择技法。</span>
        )}
      </div>

      <div className="ai-technique-dropdown-container" ref={dropdownRef}>
        <ShadcnButton
          unstyled
          type="button"
          className={`ai-technique-dropdown-trigger ${isDropdownOpen ? "is-open" : ""}`}
          onClick={() => setIsDropdownOpen((prev) => !prev)}
          aria-expanded={isDropdownOpen}
          aria-controls={dropdownId}
          aria-label="选择技法详情与扩展选项"
        >
          <div className="trigger-left">
            <span className="trigger-title">全部技法详情（含扩展）</span>
            <span className="trigger-badge">已勾选 {selectedTechniques.length} 门</span>
          </div>
          <div className="trigger-right">
            <span className="trigger-hint">{isDropdownOpen ? "收起列表" : "展开勾选列表"}</span>
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={`trigger-chevron ${isDropdownOpen ? "is-open" : ""}`}
            />
          </div>
        </ShadcnButton>

        <div
          className={`ai-technique-dropdown-menu ${isDropdownOpen ? "is-open" : ""}`}
          id={dropdownId}
          role="group"
          aria-label="技法详情与扩展选项"
          hidden={!isDropdownOpen}
        >
          <AiTechniqueDropdownBody
            techniqueCategory={techniqueCategory}
            setTechniqueCategory={setTechniqueCategory}
            detailSearch={detailSearch}
            setDetailSearch={setDetailSearch}
            filteredDisplayedTechniques={filteredDisplayedTechniques}
            selectedTechniques={selectedTechniques}
            currentChart={currentChart}
            previewStatus={previewStatus}
            directedStatus={directedStatus}
            onToggleTechnique={onToggleTechnique}
          />

          <div className="dropdown-footer-bar">
            <span className="dropdown-count-info">
              展示 {filteredDisplayedTechniques.length}/{displayedTechniques.length} 门 · 已选 {selectedTechniques.length} 门
            </span>
            <ShadcnButton
              unstyled
              type="button"
              className="dropdown-close-btn"
              onClick={() => setIsDropdownOpen(false)}
            >
              收起下拉列表 ✕
            </ShadcnButton>
          </div>
        </div>
      </div>

      <AiTechniqueContextPreview
        techniqueContext={techniqueContext}
        currentChart={currentChart}
        selectedTechniques={selectedTechniques}
        previewLayers={previewLayers}
        previewSourceText={previewSourceText}
        previewEnabled={previewEnabled}
        previewLoading={previewLoading}
        sourceLoading={sourceLoading}
        onRetryPreview={onRetryPreview}
        budgetLayerStats={budgetLayerStats}
        onOpenTechniqueSettings={onOpenTechniqueSettings}
      />

      <div className="ai-technique-context-summary-row">
        <span className="summary-dot" />
        <span className="summary-text">
          {techniqueContext.summary || "已选技法将在提问时自动带入"}
        </span>
      </div>
    </AiCard>
  );
}
