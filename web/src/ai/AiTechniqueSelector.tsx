import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useState, useRef, useEffect, useId } from "react";
import type { Chart } from "../types";
import {
  SUPPORTED_TECHNIQUES,
  DEFAULT_TECHNIQUE_KEYS,
  type TechniqueDefinition,
} from "../aiTechniqueContext";
import { resolveTechniqueSnapshotForChart } from "./techniqueSnapshots";
import { hasCaseTechniqueCalculation } from './caseTechniqueComputation';
import { XQSegmentedControl, XQCheckbox } from "../components/xq-ui";
import { AiCard } from "./AiCard";
import { AiMiniButton } from "./AiMiniButton";
import type { PairContextLayer } from './pairContext';
import { AiTechniqueMenu } from './AiMountToolbar';
import { mountTechniqueDisplayName } from './mountTechniqueNames';

export type TechniquePreviewLayer = Omit<PairContextLayer, 'status'> & { status: PairContextLayer['status'] | 'loading' };

export interface AiTechniqueSelectorProps {
  techniqueContext: { summary: string; fullText: string };
  currentChart?: Chart | null;
  selectedTechniques: string[];
  techniqueCategory: "all" | "western" | "eastern" | "vedic" | "divination";
  setTechniqueCategory: (cat: "all" | "western" | "eastern" | "vedic" | "divination") => void;
  displayedTechniques: TechniqueDefinition[];
  onToggleTechnique: (key: string) => void;
  onSelectAll: () => void;
  onSelectRecommended: () => void;
  onClearAll: () => void;
  onLoadCurrentChart: () => void;
  onApplyPreset?: (preset: "default" | "western" | "eastern" | "vedic" | "divination") => void;
  directedStatus?: Record<string, 'loading' | 'ready' | 'missing'>;
  previewLayers?: TechniquePreviewLayer[];
  previewSourceText?: string;
  previewEnabled?: boolean;
  previewLoading?: boolean;
  sourceLoading?: boolean;
  onRetryPreview?: () => void;
}

type PreviewProps = Pick<AiTechniqueSelectorProps, 'techniqueContext' | 'currentChart' | 'selectedTechniques' | 'previewLayers' | 'previewSourceText' | 'previewEnabled' | 'previewLoading' | 'sourceLoading' | 'onRetryPreview'>;

function TechniquePreviewItem({ layer, compact }: { layer: TechniquePreviewLayer; compact: boolean }) {
  const [expanded, setExpanded] = useState(!compact);
  return <details className="ai-technique-preview-item" open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary><span>{layer.title}</span><span className={`ai-technique-preview-status is-${layer.status}`}>
      {layer.status === 'loading' ? '计算中' : layer.status === 'ready' ? '已就绪' : layer.partial ? '部分就绪' : '未提供'}
    </span></summary>
    {expanded && <pre>{layer.status === 'loading' ? '正在计算当前盘的技法上下文…'
      : [layer.detail, layer.sourceNote, layer.content].filter(Boolean).join('\n\n')}</pre>}
  </details>;
}

export function AiTechniqueContextPreview({ techniqueContext, currentChart, selectedTechniques, previewLayers = [], previewSourceText, previewEnabled = true, previewLoading = false, sourceLoading = false, onRetryPreview }: PreviewProps) {
  const compact = previewLayers.length > 8;
  return <section className="ai-technique-context-preview" role="region" aria-label="本轮挂载上下文预览" aria-busy={previewLoading}>
    <h4>本轮挂载上下文（预览）</h4>
    {!previewEnabled ? <p>命盘与技法上下文注入已关闭，本轮不会发送这些内容。</p>
      : sourceLoading ? <p>正在读取所选档案…</p>
      : !currentChart ? <p>请选择命盘或事盘，选择技法后可在此查看对应结果。</p>
      : selectedTechniques.length === 0 ? <p>请选择要挂载的技法。</p>
      : <>
        {previewSourceText && <details className="ai-technique-preview-item" open>
          <summary><span>案例前提</span><span className="ai-technique-preview-status">已载入</span></summary>
          <pre>{previewSourceText}</pre>
        </details>}
        {previewLayers.length ? previewLayers.map(layer => <TechniquePreviewItem layer={layer} compact={compact}
          key={`${layer.key}:${compact ? 'many' : 'few'}`} />) : <details className="ai-technique-preview-item" open>
          <summary><span>挂载上下文</span><span className="ai-technique-preview-status">{previewLoading ? '计算中' : '已载入'}</span></summary>
          <pre>{techniqueContext.fullText || (previewLoading ? '正在计算当前盘的技法上下文…' : '当前没有可展示的上下文。')}</pre>
        </details>}
        {!previewLoading && onRetryPreview && previewLayers.some(layer => layer.status === 'missing') &&
          <ShadcnButton unstyled type="button" className="ai-technique-preview-retry" onClick={onRetryPreview}>重试未完成技法</ShadcnButton>}
      </>}
  </section>;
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
}: AiTechniqueSelectorProps) {
  // 下拉列表展开/折叠状态
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const dropdownId = useId();

  // 点击外部或按 Esc 自动收起下拉列表
  useEffect(() => {
    if (!isDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsDropdownOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isDropdownOpen]);

  // 当前处于已挂载状态的技法对象列表
  const mountedTechniques = SUPPORTED_TECHNIQUES.filter((t) =>
    selectedTechniques.includes(t.key),
  );

  // 当前来源的实时结果优先于历史模块快照。
  const originalEntries = SUPPORTED_TECHNIQUES.filter((t) => t.originalKey);
  const previewStatus = new Map(previewLayers.map(layer => [layer.key, layer.status]));
  const originalReady = originalEntries.filter((t) => {
    const status = previewStatus.get(t.key) ?? (t.originalKey ? directedStatus?.[t.originalKey] : undefined);
    return status ? status === 'ready' : Boolean(t.originalKey && resolveTechniqueSnapshotForChart(t.originalKey, currentChart));
  }).length;

  const isDefaultPreset =
    selectedTechniques.length === DEFAULT_TECHNIQUE_KEYS.length &&
    DEFAULT_TECHNIQUE_KEYS.every((k) => selectedTechniques.includes(k));

  return (
    <AiCard
      className="ai-technique-workspace-card"
      title="技法挂载工作台"
      actions={
        <span
          className="ai-mounted-count-badge"
          title={`已挂载 ${selectedTechniques.length} 门技法；补充技法 ${originalReady}/${originalEntries.length} 门已真实成盘（未成盘会如实提示，不会伪造数据）`}
        >
          已挂载 {selectedTechniques.length} / {SUPPORTED_TECHNIQUES.length} 门
          {originalEntries.length > 0 ? ` · 成盘 ${originalReady}/${originalEntries.length}` : ""}
        </span>
      }
    >

      {/* ── 命盘挂载上下文联动条 ── */}
      {currentChart ? (
        <div className="ai-chart-badge-row">
          <div className="ai-chart-badge-info">
            <span className="ai-chart-badge-name">
              已挂载{currentChart.recordType === 'case' ? '事盘' : '命盘'}：{currentChart.name || "当前排盘"} · {currentChart.kind}
            </span>
            <span className="ai-chart-badge-sub">
              {currentChart.params?.date
                ? `${currentChart.recordType === 'case' ? '起盘时间' : '公历'} ${currentChart.params.date} ${currentChart.params.time || ""} · 经纬坐标与节气`
                : "已载入精密天象坐标与四柱神煞数据源"}
            </span>
          </div>
          <ShadcnButton unstyled
            type="button"
            className="ai-chart-reload-btn"
            onClick={onLoadCurrentChart}
            title="重新同步当前主工作台命盘数据至 AI 上下文"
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

      {/* ── 当前已挂载技法快速检视与卸载 Deck ── */}
      <div className="ai-mounted-deck-container">
        <div className="ai-mounted-deck-header">
          <span className="deck-title">当前挂载核心 ({mountedTechniques.length})</span>
          {mountedTechniques.length > 0 && (
            <ShadcnButton unstyled
              type="button"
              className="deck-clear-link"
              onClick={onClearAll}
              title="一键卸载所有技法"
            >
              清空挂载
            </ShadcnButton>
          )}
        </div>
        <div className="ai-mounted-pills-deck">
          {mountedTechniques.length > 0 ? (
            mountedTechniques.map((t) => {
              const name = mountTechniqueDisplayName(t);
              return (
                <ShadcnButton unstyled
                  key={t.key}
                  type="button"
                  className="ai-mounted-pill"
                  onClick={() => onToggleTechnique(t.key)}
                  title={`点击卸载【${name}】`}
                  aria-label={`卸载技法 ${name}`}
                >
                  <span className="pill-icon">{name.slice(0, 1)}</span>
                  <span className="pill-name">{name}</span>
                  <span className="pill-close">✕</span>
                </ShadcnButton>
              );
            })
          ) : (
            <div className="ai-mounted-empty-note">
              <span>暂未挂载任何技法，请点击下方快捷预设或卡片挂载</span>
            </div>
          )}
        </div>
      </div>

      {/* ── 快捷预设操作条 ── */}
      <div className="ai-preset-pills-row">
        <ShadcnButton unstyled
          type="button"
          className={`ai-preset-chip ${isDefaultPreset ? "is-active-preset" : ""}`}
          aria-current={isDefaultPreset ? "true" : undefined}
          onClick={onSelectRecommended}
          title="默认挂载：占星 + 八字 + 紫微斗数 + 印度占星"
        >
          <span>默认四相合参 (占星+八字+紫微+印占)</span>
        </ShadcnButton>

        {onApplyPreset && (
          <>
            <AiMiniButton onClick={() => onApplyPreset("western")} title="仅挂载西洋占星全套技法">
              全量西洋
            </AiMiniButton>
            <AiMiniButton onClick={() => onApplyPreset("eastern")} title="仅挂载东方命理术数技法">
              全量东方
            </AiMiniButton>
            <AiMiniButton onClick={() => onApplyPreset("vedic")} title="仅挂载印度吠陀占星技法">
              吠陀印占
            </AiMiniButton>
          </>
        )}

        <AiMiniButton
          onClick={onSelectAll}
          title={`挂载全部 ${SUPPORTED_TECHNIQUES.length} 门技法（未成盘者会如实标注）`}
        >
          全选挂载
        </AiMiniButton>
      </div>

      {/* 与分析页及挂载设置共用参考端的来源目录。 */}
      <div className="ai-reference-mount-techniques">
        <strong>使用技法</strong>
        {currentChart ? <AiTechniqueMenu chart={currentChart} disabled={sourceLoading} selectedTechniques={selectedTechniques}
          onToggleTechnique={onToggleTechnique} onClearTechniques={onClearAll} />
          : <span>请选择命盘或事盘后选择技法。</span>}
      </div>

      {/* 保留本项目的完整状态和扩展技法详情。 */}
      <div className="ai-technique-dropdown-container" ref={dropdownRef}>
        <ShadcnButton unstyled
          type="button"
          className={`ai-technique-dropdown-trigger ${isDropdownOpen ? "is-open" : ""}`}
          onClick={() => setIsDropdownOpen((prev) => !prev)}
          aria-expanded={isDropdownOpen}
          aria-controls={dropdownId}
          aria-label="选择技法详情与扩展选项"
        >
          <div className="trigger-left">
            <span className="trigger-title">全部技法详情（含扩展）</span>
            <span className="trigger-badge">
              已勾选 {selectedTechniques.length} 门
            </span>
          </div>
          <div className="trigger-right">
            <span className="trigger-hint">
              {isDropdownOpen ? "收起列表" : "展开勾选列表"}
            </span>
            <svg
              className={`trigger-chevron ${isDropdownOpen ? "is-open" : ""}`}
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </div>
        </ShadcnButton>

        {/* 下拉面板 */}
        <div
          className={`ai-technique-dropdown-menu ${isDropdownOpen ? "is-open" : ""}`}
          id={dropdownId}
          role="group"
          aria-label="技法详情与扩展选项"
          hidden={!isDropdownOpen}
        >
          {/* 流派分类切换 (Apple Segmented Control) */}
          <div className="dropdown-filter-bar">
            <XQSegmentedControl
              value={techniqueCategory}
              onChange={(val) => setTechniqueCategory(val as any)}
              options={[
                { value: "all", label: "全部" },
                { value: "western", label: "西洋" },
                { value: "eastern", label: "东方" },
                { value: "vedic", label: "印占" },
                { value: "divination", label: "数算" },
              ]}
              ariaLabel="技法流派分类"
            />
          </div>

          {/* 选项勾选列表 */}
          <div className="dropdown-options-list">
            {displayedTechniques.map((t) => {
              const isSelected = selectedTechniques.includes(t.key);
              const name = mountTechniqueDisplayName(t);
              const automaticStatus = previewStatus.get(t.key) ?? (t.originalKey ? directedStatus?.[t.originalKey] : undefined);
              const canComputeCase = hasCaseTechniqueCalculation(currentChart, [t.key]);
              const snapshotReady = t.originalKey
                ? automaticStatus ? automaticStatus==='ready' : Boolean(resolveTechniqueSnapshotForChart(t.originalKey, currentChart))
                : null;
              const available = canComputeCase && !isSelected && !automaticStatus && !snapshotReady;
              return (
                <label
                  key={t.key}
                  className={`dropdown-option-row ${isSelected ? "is-checked" : ""}`}
                >
                  <div className="option-icon-wrap" aria-hidden="true">
                    <span>{name.slice(0, 1)}</span>
                  </div>

                  <div className="option-text-wrap">
                    <div className="option-title-row">
                      <span className="option-name">{name}</span>
                      <span className="option-category-tag">
                        {t.category === "western"
                          ? "西洋"
                          : t.category === "eastern"
                          ? "东方"
                          : t.category === "vedic"
                          ? "印占"
                          : "数算"}
                      </span>
                      {snapshotReady !== null && (
                        <span
                          className={`option-ready-tag ${snapshotReady ? "is-ready" : ""}`}
                          title={
                            automaticStatus==='loading' ? "正在根据当前盘与设置计算" : snapshotReady
                              ? "已取得该命盘的真实计算结果，可供 AI 挂载"
                              : available ? "选择后按当前事盘计算或读取存档结果"
                              : "未取得该命盘的有效结果；挂载会如实标记为未成盘"
                          }
                        >
                          {automaticStatus==='loading' ? '计算中' : snapshotReady ? "已就绪" : available ? '可计算' : "未成盘"}
                        </span>
                      )}
                    </div>
                    <span className="option-desc">{canComputeCase ? '按当前事盘自动计算或读取存档结果，选中后显示上下文' : t.description}</span>
                  </div>

                  <div className="option-checkbox-wrap">
                    <span
                      className={`option-status-badge ${isSelected ? "active" : ""}`}
                    >
                      {isSelected ? "已挂载" : "未挂载"}
                    </span>
                    <XQCheckbox
                      checked={isSelected}
                      aria-label={name}
                      onChange={() => onToggleTechnique(t.key)}
                    />
                  </div>
                </label>
              );
            })}
          </div>

          {/* 下拉列表底部栏 */}
          <div className="dropdown-footer-bar">
            <span className="dropdown-count-info">
              当前分类已展示 {displayedTechniques.length} 门 · 共挂载 {selectedTechniques.length} 门
            </span>
            <ShadcnButton unstyled
              type="button"
              className="dropdown-close-btn"
              onClick={() => setIsDropdownOpen(false)}
            >
              收起下拉列表 ✕
            </ShadcnButton>
          </div>
        </div>
      </div>

      <AiTechniqueContextPreview techniqueContext={techniqueContext} currentChart={currentChart} selectedTechniques={selectedTechniques}
        previewLayers={previewLayers} previewSourceText={previewSourceText} previewEnabled={previewEnabled}
        previewLoading={previewLoading} sourceLoading={sourceLoading} onRetryPreview={onRetryPreview} />

      {/* ── 底部实时注入摘要 ── */}
      <div className="ai-technique-context-summary-row">
        <span className="summary-dot" />
        <span className="summary-text">
          {techniqueContext.summary || "实时注入系统 Prompt 上下文"}
        </span>
      </div>
    </AiCard>
  );
}
