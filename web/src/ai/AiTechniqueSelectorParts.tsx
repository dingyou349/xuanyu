import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Search, Settings2, X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import type { Chart } from "../types";
import {
  DEFAULT_TECHNIQUE_KEYS,
  SUPPORTED_TECHNIQUES,
  type TechniqueDefinition,
} from "../aiTechniqueContext";
import { matchesUserQuery } from "../locale/scriptMode";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { CheckboxField, RadioSegmentedControl } from "../components/shared";
import { resolveTechniqueSnapshotForChart } from "./techniqueSnapshots";
import { hasCaseTechniqueCalculation } from "./caseTechniqueComputation";
import { mountTechniqueDisplayName } from "./mountTechniqueNames";
import { detectSnapshotSourceMismatch, type MountLayerBudgetStat } from "./mountBudget";
import { hasCustomTechniqueContent } from "./techniqueContentSettings";
import type { AiTechniqueMountSettingsTarget } from "./AiTechniqueMountSettingsDrawer";
import type { TechniquePreviewLayer } from "./AiTechniqueSelector";

export function baseTechniqueKeyOf(layerKey: string): string {
  const withoutPrefix = layerKey.startsWith("technique:") ? layerKey.slice("technique:".length) : layerKey;
  return withoutPrefix.endsWith("@partner") ? withoutPrefix.slice(0, -"@partner".length) : withoutPrefix;
}

export function TechniquePreviewItem({
  layer,
  compact,
  currentChart,
  clipStat,
  onOpenTechniqueSettings,
}: {
  layer: TechniquePreviewLayer;
  compact: boolean;
  currentChart?: Chart | null;
  clipStat?: MountLayerBudgetStat;
  onOpenTechniqueSettings?: (target: AiTechniqueMountSettingsTarget) => void;
}) {
  const [expanded, setExpanded] = useState(!compact);
  const isTechniqueLayer = !layer.key.startsWith("relationship:");
  const techKey = isTechniqueLayer ? baseTechniqueKeyOf(layer.key) : "";
  const customized = Boolean(techKey && hasCustomTechniqueContent(techKey));
  const mismatch =
    isTechniqueLayer &&
    !layer.key.endsWith("@partner") &&
    layer.status === "ready" &&
    detectSnapshotSourceMismatch(layer.content, currentChart) === "mismatch";

  return (
    <details
      className="ai-technique-preview-item"
      open={expanded}
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary>
        <span className="ai-technique-preview-title">{layer.title}</span>
        <span className="ai-technique-preview-badges">
          <span className={`ai-technique-preview-status is-${layer.status}`}>
            {layer.status === "loading"
              ? "计算中"
              : layer.status === "ready"
                ? "已就绪"
                : layer.partial
                  ? "部分就绪"
                  : "未提供"}
          </span>
          {customized && (
            <span className="ai-technique-preview-status is-custom" title="该技法已自定义纳入分段或参数">
              已自定义
            </span>
          )}
          {mismatch && (
            <span
              className="ai-technique-preview-status is-warn"
              title="排盘记录内的起盘日期时间与当前所选案例不一致，建议重新排盘或重算以刷新。"
            >
              记录或非本盘
            </span>
          )}
          {clipStat?.dropped && (
            <span
              className="ai-technique-preview-status is-danger"
              title="本轮内容超出字数上限，该项整层未附带。可减少选用技法、在「设置」中精简分段，或在进阶设置提高字数上限。"
            >
              超限未附带
            </span>
          )}
          {clipStat && !clipStat.dropped && clipStat.clipped && (
            <span
              className="ai-technique-preview-status is-warn"
              title={`本轮内容超出字数上限，该项按段边界精简为 ${clipStat.keptChars}/${clipStat.rawChars} 字。可在「设置」精简分段或在进阶提高字数上限。`}
            >
              已精简 {clipStat.rawChars}→{clipStat.keptChars}字
            </span>
          )}
          {isTechniqueLayer && onOpenTechniqueSettings && (
            <ShadcnButton
              type="button"
              variant="ghost"
              size="xs"
              className={`ai-technique-preview-gear${customized ? " is-custom" : ""}`}
              aria-label={`设置技法 ${layer.title}`}
              title="打开该技法参数设置与纳入分段勾选"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onOpenTechniqueSettings({ key: techKey, title: layer.title, content: layer.content });
              }}
            >
              <Settings2 size={12} aria-hidden="true" />
              <span>{customized ? "设置·已改" : "设置"}</span>
            </ShadcnButton>
          )}
        </span>
      </summary>
      {expanded && (
        <pre className="ai-context-preview-pre">
          {layer.status === "loading"
            ? "正在计算当前盘的技法资料…"
            : [layer.detail, layer.sourceNote, layer.content].filter(Boolean).join("\n\n")}
        </pre>
      )}
    </details>
  );
}

export type TechniqueCategoryFilter = "all" | "western" | "eastern" | "vedic" | "divination";

export function AiTechniqueDropdownBody({
  techniqueCategory,
  setTechniqueCategory,
  detailSearch,
  setDetailSearch,
  filteredDisplayedTechniques,
  selectedTechniques,
  currentChart,
  previewStatus,
  directedStatus,
  onToggleTechnique,
}: {
  techniqueCategory: TechniqueCategoryFilter;
  setTechniqueCategory: (cat: TechniqueCategoryFilter) => void;
  detailSearch: string;
  setDetailSearch: (q: string) => void;
  filteredDisplayedTechniques: TechniqueDefinition[];
  selectedTechniques: string[];
  currentChart?: Chart | null;
  previewStatus: ReadonlyMap<string, TechniquePreviewLayer["status"]>;
  directedStatus?: Record<string, "loading" | "ready" | "missing">;
  onToggleTechnique: (key: string) => void;
}) {
  return (
    <>
      <div className="dropdown-filter-bar">
        <RadioSegmentedControl
          value={techniqueCategory}
          onChange={(val) => setTechniqueCategory(val as TechniqueCategoryFilter)}
          options={[
            { value: "all", label: "全部" },
            { value: "western", label: "西洋" },
            { value: "eastern", label: "东方" },
            { value: "vedic", label: "印占" },
            { value: "divination", label: "数算" },
          ]}
          ariaLabel="技法流派分类"
        />
        <div className="dropdown-search-row">
          <Search size={13} className="dropdown-search-icon" aria-hidden="true" />
          <ShadcnInput
            type="search"
            value={detailSearch}
            onChange={(event) => setDetailSearch(event.target.value)}
            placeholder="筛选技法名称或关键词…"
            aria-label="筛选全部技法"
            className="dropdown-search-input"
          />
          {detailSearch && (
            <ShadcnButton
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="清空技法筛选"
              onClick={() => setDetailSearch("")}
            >
              <X size={12} aria-hidden="true" />
            </ShadcnButton>
          )}
        </div>
      </div>

      <div className="dropdown-options-list">
        {filteredDisplayedTechniques.length === 0 && (
          <div className="ai-mounted-empty-note">没有找到匹配「{detailSearch}」的技法</div>
        )}
        {filteredDisplayedTechniques.map((t) => {
          const isSelected = selectedTechniques.includes(t.key);
          const name = mountTechniqueDisplayName(t);
          const automaticStatus = previewStatus.get(t.key) ?? (t.originalKey ? directedStatus?.[t.originalKey] : undefined);
          const canComputeCase = hasCaseTechniqueCalculation(currentChart, [t.key]);
          const snapshotReady = t.originalKey
            ? automaticStatus
              ? automaticStatus === "ready"
              : Boolean(resolveTechniqueSnapshotForChart(t.originalKey, currentChart))
            : null;
          const available = canComputeCase && !isSelected && !automaticStatus && !snapshotReady;
          const rowDotState =
            automaticStatus === "loading"
              ? "loading"
              : snapshotReady === true || (snapshotReady === null && Boolean(currentChart))
                ? "ready"
                : snapshotReady === false && !available
                  ? "missing"
                  : "idle";
          return (
            <label key={t.key} className={`dropdown-option-row ${isSelected ? "is-checked" : ""}`}>
              <span className={`option-dot is-${rowDotState}`} aria-hidden="true" />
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
                      className={`option-ready-tag ${automaticStatus === "loading" ? "is-loading" : snapshotReady ? "is-ready" : available ? "is-computable" : ""}`}
                      title={
                        automaticStatus === "loading"
                          ? "正在根据当前盘与设置计算"
                          : snapshotReady
                            ? "已取得该命盘的真实计算结果，可供 AI 参考"
                            : available
                              ? "选择后按当前事盘计算或读取存档结果"
                              : "未取得该命盘的有效结果；选用后会如实标记为未成盘"
                      }
                    >
                      {automaticStatus === "loading" ? "计算中" : snapshotReady ? "已就绪" : available ? "可计算" : "未成盘"}
                    </span>
                  )}
                </div>
                <span className="option-desc">
                  {canComputeCase ? "按当前事盘自动计算或读取存档结果，选中后显示参考资料" : t.description}
                </span>
              </div>
              <div className="option-checkbox-wrap">
                <CheckboxField
                  checked={isSelected}
                  aria-label={name}
                  onChange={() => onToggleTechnique(t.key)}
                />
              </div>
            </label>
          );
        })}
      </div>
    </>
  );
}

export function useTechniqueSelectorState(args: {
  displayedTechniques: TechniqueDefinition[];
  selectedTechniques: string[];
  previewLayers: TechniquePreviewLayer[];
  directedStatus?: Record<string, "loading" | "ready" | "missing">;
  currentChart?: Chart | null;
}) {
  const { displayedTechniques, selectedTechniques, previewLayers, directedStatus, currentChart } = args;
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [detailSearch, setDetailSearch] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);
  const dropdownId = useId();

  const filteredDisplayedTechniques = useMemo(() => {
    const q = detailSearch.trim();
    if (!q) return displayedTechniques;
    return displayedTechniques.filter((t) => {
      const displayName = mountTechniqueDisplayName(t);
      return (
        matchesUserQuery(displayName, q, { ci: false }) ||
        matchesUserQuery(t.name, q, { ci: false }) ||
        matchesUserQuery(t.description, q, { ci: false })
      );
    });
  }, [displayedTechniques, detailSearch]);

  useEscapeKey(isDropdownOpen, () => setIsDropdownOpen(false), { target: "document" });
  useEffect(() => {
    if (!isDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [isDropdownOpen]);

  const mountedTechniques = SUPPORTED_TECHNIQUES.filter((t) => selectedTechniques.includes(t.key));
  const originalEntries = SUPPORTED_TECHNIQUES.filter((t) => t.originalKey);
  const previewStatus = new Map(previewLayers.map((layer) => [layer.key, layer.status]));
  const originalReady = originalEntries.filter((t) => {
    const status = previewStatus.get(t.key) ?? (t.originalKey ? directedStatus?.[t.originalKey] : undefined);
    return status
      ? status === "ready"
      : Boolean(t.originalKey && resolveTechniqueSnapshotForChart(t.originalKey, currentChart));
  }).length;

  const isDefaultPreset =
    selectedTechniques.length === DEFAULT_TECHNIQUE_KEYS.length &&
    DEFAULT_TECHNIQUE_KEYS.every((k) => selectedTechniques.includes(k));

  return {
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
  };
}
