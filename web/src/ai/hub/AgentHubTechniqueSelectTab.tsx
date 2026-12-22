import { useMemo, useState, useSyncExternalStore } from "react";
import { ChevronDown, Search, Settings2, X } from "lucide-react";
import { CheckboxField, RadioSegmentedControl } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SUPPORTED_TECHNIQUES, type TechniqueDefinition } from "../../aiTechniqueContext";
import { matchesUserQuery } from "../../locale/scriptMode";
import { haptic } from "../../mobile/mobileHaptics";
import type { Chart } from "../../types";
import type { AiTechniqueMountSettingsTarget } from "../AiTechniqueMountSettingsDrawer";
import type { TechniquePreviewLayer } from "../AiTechniqueSelector";
import type { TechniqueCategoryFilter } from "../AiTechniqueSelectorParts";
import { hasCaseTechniqueCalculation } from "../caseTechniqueComputation";
import { mountTechniqueDisplayName } from "../mountTechniqueNames";
import { hasCustomTechniqueContent, techniqueContentStore } from "../techniqueContentSettings";
import { resolveTechniqueSnapshotForChart } from "../techniqueSnapshots";
import { WENCE_CASE_PRESETS, WENCE_CHART_PRESETS } from "../wenceTechniquePresets";

const CATEGORY_SHORT: Record<TechniqueDefinition["category"], string> = {
  western: "西洋",
  eastern: "东方",
  vedic: "印占",
  divination: "数算",
};

const CATEGORY_OPTIONS: readonly { value: TechniqueCategoryFilter; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "western", label: "西洋" },
  { value: "eastern", label: "东方" },
  { value: "vedic", label: "印占" },
  { value: "divination", label: "数算" },
];

export interface AgentHubTechniqueSelectTabProps {
  currentChart: Chart | null;
  selectedTechniques: string[];
  policyMode: "auto" | "custom";
  previewLayers: TechniquePreviewLayer[];
  directedStatus?: Record<string, "loading" | "ready" | "missing">;
  onToggleTechnique: (key: string) => void;
  onApplyTechniques: (keys: string[]) => void;
  onClearAll: () => void;
  onOpenTechniqueSettings: (target: AiTechniqueMountSettingsTarget) => void;
}

function sameKeySet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((k) => set.has(k));
}

export function AgentHubTechniqueSelectTab({
  currentChart,
  selectedTechniques,
  policyMode,
  previewLayers,
  directedStatus,
  onToggleTechnique,
  onApplyTechniques,
  onClearAll,
  onOpenTechniqueSettings,
}: AgentHubTechniqueSelectTabProps) {
  useSyncExternalStore(techniqueContentStore.subscribe, techniqueContentStore.serialized, techniqueContentStore.serialized);
  const [category, setCategory] = useState<TechniqueCategoryFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [listExpanded, setListExpanded] = useState(true);

  const previewByKey = useMemo(() => {
    const map = new Map<string, TechniquePreviewLayer>();
    for (const layer of previewLayers) {
      map.set(layer.key, layer);
    }
    return map;
  }, [previewLayers]);

  const selectedSet = useMemo(() => new Set(selectedTechniques), [selectedTechniques]);

  const mountedTechniques = useMemo(
    () => SUPPORTED_TECHNIQUES.filter((t) => selectedSet.has(t.key)),
    [selectedSet],
  );

  const displayedByCategory = useMemo(() => {
    if (category === "all") return SUPPORTED_TECHNIQUES;
    return SUPPORTED_TECHNIQUES.filter((t) => t.category === category);
  }, [category]);

  const filteredTechniques = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return displayedByCategory;
    return displayedByCategory.filter((t) => {
      const displayName = mountTechniqueDisplayName(t);
      return (
        matchesUserQuery(displayName, q, { ci: true }) ||
        matchesUserQuery(t.name, q, { ci: true }) ||
        matchesUserQuery(t.description, q, { ci: true })
      );
    });
  }, [displayedByCategory, searchQuery]);

  const isCase = currentChart?.recordType === "case";
  const presets = isCase ? WENCE_CASE_PRESETS : WENCE_CHART_PRESETS;

  const resolveDotState = (t: TechniqueDefinition): "ready" | "loading" | "missing" | "idle" => {
    if (!currentChart) return "idle";
    const layer = previewByKey.get(t.key) ?? previewByKey.get(`technique:${t.key}`);
    const status = layer?.status ?? (t.originalKey ? directedStatus?.[t.originalKey] : undefined);
    if (status === "loading") return "loading";
    if (status === "ready") return "ready";
    if (!t.originalKey) return "ready";
    if (resolveTechniqueSnapshotForChart(t.originalKey, currentChart)) return "ready";
    return "missing";
  };

  return (
    <div className="xy-tech-dlg-panel">
      {/* 已选横向胶囊栏 */}
      <section className="xy-tech-dlg-section" aria-label="当前已选合参技法">
        <div className="xy-tech-dlg-sec-head">
          <span className="xy-tech-dlg-sec-title">当前已选（{mountedTechniques.length}）</span>
          {mountedTechniques.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="h-6 px-1.5 text-xy-seal"
              onClick={() => {
                haptic("light");
                onClearAll();
              }}
            >
              全部取消
            </Button>
          )}
        </div>
        {mountedTechniques.length > 0 ? (
          <div className="xy-tech-dlg-rail">
            {mountedTechniques.map((t) => {
              const name = mountTechniqueDisplayName(t);
              const state = resolveDotState(t);
              return (
                <button
                  key={t.key}
                  type="button"
                  className={`xy-tech-dlg-selected-pill${state === "ready" ? " is-ready" : ""}`}
                  aria-label={`移除技法 ${name}`}
                  title={`点击移除「${name}」`}
                  onClick={() => {
                    haptic("selection");
                    onToggleTechnique(t.key);
                  }}
                >
                  <span className={`xy-tech-dlg-dot is-${state}`} aria-hidden="true" />
                  <span>{name}</span>
                  <X className="size-3 text-xy-text-muted" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        ) : (
          <p className="xy-tech-dlg-sec-hint">暂未勾选技法，点选下方预设或卡片即可加入；直接完成将保持智能自动。</p>
        )}
        {policyMode === "auto" && (
          <p className="xy-tech-dlg-sec-hint">智能自动按问题补充，点选任意项即切为手动固定。</p>
        )}
      </section>

      {/* 场景化一键预设 */}
      <section className="xy-tech-dlg-section" aria-label="快捷场景预设">
        <span className="xy-tech-dlg-sec-title">{isCase ? "事盘常用组合" : "场景一键预设"}</span>
        <div className="xy-tech-dlg-rail">
          {presets.map((preset) => {
            const active = sameKeySet(selectedTechniques, preset.keys);
            return (
              <button
                key={preset.id}
                type="button"
                className={`xy-tech-dlg-preset${active ? " is-active" : ""}`}
                aria-pressed={active}
                title={preset.description}
                onClick={() => {
                  haptic("selection");
                  onApplyTechniques([...preset.keys]);
                }}
              >
                <span>{preset.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            className={`xy-tech-dlg-preset${selectedTechniques.length === SUPPORTED_TECHNIQUES.length ? " is-active" : ""}`}
            onClick={() => {
              haptic("selection");
              onApplyTechniques(SUPPORTED_TECHNIQUES.map((t) => t.key));
            }}
          >
            全选技法
          </button>
        </div>
      </section>

      {/* 搜索与流派分类 + 平铺勾选卡片 */}
      <section className="xy-tech-dlg-filter-wrap" aria-label="全部技法目录">
        <div className="xy-tech-dlg-search-row">
          <Search className="size-4 shrink-0 text-xy-text-muted" aria-hidden="true" />
          <Input
            unstyled
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索技法名称或关键词…"
            aria-label="筛选全部技法"
            className="xy-tech-dlg-search-input"
          />
          {searchQuery && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="清空技法筛选"
              onClick={() => setSearchQuery("")}
            >
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>

        <div className="xy-tech-dlg-filter-meta">
          <RadioSegmentedControl
            value={category}
            onChange={(val) => setCategory(val as TechniqueCategoryFilter)}
            options={[...CATEGORY_OPTIONS]}
            ariaLabel="技法流派分类"
          />
          <button
            type="button"
            className="xy-tech-dlg-collapse-btn"
            aria-expanded={listExpanded}
            aria-label="选择技法详情与扩展选项"
            onClick={() => setListExpanded((prev) => !prev)}
          >
            <span>
              展示 {filteredTechniques.length}/{displayedByCategory.length} 门
            </span>
            <ChevronDown
              className={`size-3.5 transition-transform${listExpanded ? " rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
        </div>

        <div className="xy-tech-dlg-grid" role="group" aria-label="技法详情与扩展选项" hidden={!listExpanded}>
          {filteredTechniques.length === 0 ? (
            <div className="xy-tech-dlg-empty col-span-full">没有找到匹配「{searchQuery}」的技法</div>
          ) : (
            filteredTechniques.map((t) => {
              const name = mountTechniqueDisplayName(t);
              const isSelected = selectedSet.has(t.key);
              const layer = previewByKey.get(t.key) ?? previewByKey.get(`technique:${t.key}`);
              const status = layer?.status ?? (t.originalKey ? directedStatus?.[t.originalKey] : undefined);
              const canComputeCase = hasCaseTechniqueCalculation(currentChart, [t.key]);
              const snapshotReady = t.originalKey
                ? status
                  ? status === "ready"
                  : Boolean(resolveTechniqueSnapshotForChart(t.originalKey, currentChart))
                : null;
              const available = canComputeCase && !isSelected && !status && !snapshotReady;
              const dotState =
                status === "loading"
                  ? "loading"
                  : snapshotReady === true || (snapshotReady === null && Boolean(currentChart))
                    ? "ready"
                    : snapshotReady === false && !available
                      ? "missing"
                      : "idle";
              const customized = hasCustomTechniqueContent(t.key);

              return (
                <div
                  key={t.key}
                  className={`xy-tech-dlg-card${isSelected ? " is-selected" : ""}`}
                  onClick={() => {
                    haptic("selection");
                    onToggleTechnique(t.key);
                  }}
                >
                  <div
                    className="xy-tech-dlg-card-check"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <CheckboxField
                      checked={isSelected}
                      aria-label={name}
                      onChange={() => onToggleTechnique(t.key)}
                    />
                  </div>
                  <div className="xy-tech-dlg-card-body">
                    <div className="xy-tech-dlg-card-title-row">
                      <span className="xy-tech-dlg-card-heading">
                        <span className={`xy-tech-dlg-dot is-${dotState}`} aria-hidden="true" />
                        <span className="xy-tech-dlg-card-name">{name}</span>
                      </span>
                      <span className="xy-tech-dlg-card-tag">{CATEGORY_SHORT[t.category]}</span>
                      {snapshotReady !== null && (
                        <span
                          className={`xy-tech-dlg-card-tag${snapshotReady ? " is-ready" : available ? "" : status === "loading" ? "" : " is-missing"}`}
                        >
                          {status === "loading"
                            ? "计算中"
                            : snapshotReady
                              ? "已就绪"
                              : available
                                ? "可计算"
                                : "未成盘"}
                        </span>
                      )}
                      {customized && <span className="xy-tech-dlg-card-tag is-custom">已改</span>}
                    </div>
                    <p className="xy-tech-dlg-card-desc">
                      {canComputeCase ? "按当前事盘自动计算或读取存档结果，选中后可查看依据" : t.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`xy-tech-dlg-card-gear${customized ? " is-custom" : ""}`}
                    aria-label={`设置技法 ${name}`}
                    title={`设置「${name}」参数与纳入分段`}
                    onClick={(e) => {
                      e.stopPropagation();
                      haptic("light");
                      onOpenTechniqueSettings({
                        key: t.key,
                        title: name,
                        content: layer?.content ?? "",
                      });
                    }}
                  >
                    <Settings2 className="size-4 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
