import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  Compass,
  Database,
  MapPin,
  Plus,
  UserCheck,
} from "lucide-react";
import { SlideDrawer } from "@/components/ui/adaptive-dialog";
import { Button as ShadcnButton } from "@/components/ui/button";
import { SearchField } from "@/components/ui/search-field";
import { navigateAppPath } from "../routes/router";
import { triggerHaptic } from "../platform/tauriBridge";
import { ZodiacGlyph } from "../renderers/astro/ZodiacGlyph";
import { type SageCase, filterSageCases } from "./sageCaseData";

export interface SageCasesSectionProps {
  onSelectForChart: (sage: SageCase, preferredKind?: string) => void;
  onSetAsActiveProfile: (sage: SageCase) => void;
  onImportToMyProfiles: (sage: SageCase) => void;
  onSwitchToMyProfiles?: () => void;
  onOpenDatabase?: () => void;
  activeProfileId?: string;
  userProfilesCount?: number;
}

type FilterCategory = "all" | "eastern" | "western" | "emperor" | "sage" | "science" | "art";

const FILTER_OPTIONS: readonly { key: FilterCategory; label: string }[] = [
  { key: "all", label: "全部先贤" },
  { key: "eastern", label: "东方典籍名盘" },
  { key: "western", label: "西方星占泰斗" },
  { key: "emperor", label: "帝王名相" },
  { key: "sage", label: "先贤大儒" },
  { key: "science", label: "科学泰斗" },
  { key: "art", label: "文哲与艺术" },
];

const TECHNIQUE_NAMES: Record<string, string> = {
  bazi: "八字四柱",
  ziwei: "紫微斗数",
  qizheng: "七政四余",
  astrology: "本命星盘",
  vedic: "吠陀占星",
  heLuo: "河洛理数",
};

function getTechniqueName(code: string): string {
  return TECHNIQUE_NAMES[code] || code;
}

export function SageCasesSection({
  onSelectForChart,
  onSetAsActiveProfile,
  onImportToMyProfiles,
  onSwitchToMyProfiles,
  onOpenDatabase,
  activeProfileId,
  userProfilesCount = 0,
}: SageCasesSectionProps) {
  const [selectedFilter, setSelectedFilter] = useState<FilterCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [importedIds, setImportedIds] = useState<Set<string>>(new Set());
  const [inspectedSage, setInspectedSage] = useState<SageCase | null>(null);

  const filteredCases = useMemo(
    () => filterSageCases(selectedFilter, searchQuery),
    [selectedFilter, searchQuery],
  );

  const handleImport = (sage: SageCase) => {
    triggerHaptic("selection");
    setImportedIds((prev) => new Set(prev).add(sage.id));
    onImportToMyProfiles(sage);
  };

  const openDatabase = () => {
    triggerHaptic("selection");
    if (onOpenDatabase) onOpenDatabase();
    else navigateAppPath("/lidian/astrodata");
  };

  return (
    <section
      className="xy-prof-sages-root"
      role="region"
      aria-label="先贤经典案例库"
    >
      {/* 顶部 iOS Inset Grouped 导言与单一 5.9 万名人库入口 */}
      <div className="xy-ios-group xy-ios-glass-surface xy-prof-sages-banner">
        <div className="xy-prof-sages-banner-main">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="m-0 text-base font-semibold text-xy-text">先贤经典案例库</h3>
            <span className="xy-prof-meta-chip">示例命例 · 仅供研习</span>
          </div>
          <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">
            精选《滴天髓》《三命通会》传统格局与中外名家示例命盘（部分生辰时间出处待考），点开任意卡片查看典籍考据并一键入盘。
          </p>
        </div>

        <div className="xy-prof-sages-banner-actions">
          <ShadcnButton variant="outline" size="sm" type="button" onClick={openDatabase}>
            <Database size={14} aria-hidden="true" />
            <span>5.9万+ 名人星盘库</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </ShadcnButton>
          {onSwitchToMyProfiles && (
            <ShadcnButton
              variant="ghost"
              size="sm"
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                onSwitchToMyProfiles();
              }}
            >
              <span>返回关系册 ({userProfilesCount})</span>
            </ShadcnButton>
          )}
        </div>
      </div>

      {/* 筛选胶囊 + iOS 搜索栏 */}
      <div className="xy-prof-sages-controls">
        <div className="xy-prof-sages-pills" role="radiogroup" aria-label="先贤案例分类筛选">
          {FILTER_OPTIONS.map((opt) => {
            const active = selectedFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                role="radio"
                aria-checked={active}
                className={`xy-prof-filter-pill${active ? " is-active" : ""}`}
                onClick={() => {
                  triggerHaptic("selection");
                  setSelectedFilter(opt.key);
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <SearchField
          size="sm"
          wrapperClassName="xy-prof-sages-search"
          aria-label="搜索先贤案例"
          clearLabel="清空搜索"
          placeholder="检索先贤姓名、朝代、典籍或星座…"
          value={searchQuery}
          onValueChange={setSearchQuery}
        />
      </div>

      <div className="xy-aw-meta-strip">
        <span>
          共匹配 <strong className="xy-telemetry-num">{filteredCases.length}</strong> 位先贤名例
          {selectedFilter !== "all"
            ? ` · ${FILTER_OPTIONS.find((f) => f.key === selectedFilter)?.label}`
            : ""}
        </span>
        {(selectedFilter !== "all" || searchQuery) && (
          <button
            type="button"
            className="xy-aw-clear-filters"
            onClick={() => {
              setSelectedFilter("all");
              setSearchQuery("");
            }}
          >
            重置筛选
          </button>
        )}
      </div>

      {/* 先贤卡片网格 */}
      {filteredCases.length === 0 ? (
        <div className="xy-empty" role="status">
          <strong>未找到相关先贤案例</strong>
          <p>请尝试更换搜索关键词或重置分类筛选。</p>
          <ShadcnButton
            variant="outline"
            size="sm"
            type="button"
            onClick={() => {
              setSelectedFilter("all");
              setSearchQuery("");
            }}
          >
            重置所有筛选
          </ShadcnButton>
        </div>
      ) : (
        <div className="xy-prof-sages-grid">
          {filteredCases.map((sage) => {
            const [signName, signSymbol] = sage.solarSign.split(" ");
            const isCurrentActive = activeProfileId === `sage-${sage.id}` || activeProfileId === sage.id;
            const isImported = importedIds.has(sage.id);

            return (
              <article
                key={sage.id}
                className={`xy-ios-glass-card xy-prof-sage-card${isCurrentActive ? " is-active" : ""}`}
                data-school={sage.school}
              >
                <button
                  type="button"
                  data-slot="card-trigger"
                  className="xy-prof-sage-main"
                  aria-label={`查看先贤 ${sage.nameZh} 格局详情`}
                  onClick={() => {
                    triggerHaptic("selection");
                    setInspectedSage(sage);
                  }}
                >
                  <div className="xy-prof-sage-top">
                    <span className="xy-prof-sage-seal" aria-hidden="true">
                      {sage.nameZh.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1 text-left">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-sm font-semibold text-xy-text">{sage.nameZh}</strong>
                        <span className="xy-prof-meta-chip">{sage.era}</span>
                        <span className="xy-prof-meta-chip">{sage.categoryLabel}</span>
                        {isCurrentActive && <span className="xy-aw-badge-active">当前主盘</span>}
                      </div>
                      <p className="m-0 mt-0.5 truncate text-xs text-xy-text-muted">{sage.title}</p>
                    </div>
                    <ChevronRight size={15} className="text-xy-text-muted shrink-0" aria-hidden="true" />
                  </div>

                  <div className="xy-prof-sage-telemetry">
                    {sage.bazi ? (
                      <span className="xy-aw-bazi-pillars">{sage.bazi}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-xy-accent">
                        <span>{signName}</span>
                        <ZodiacGlyph sign={signSymbol} />
                      </span>
                    )}
                    <span className="xy-telemetry-num text-[11px] text-xy-text-muted">
                      {sage.date} {sage.time.slice(0, 5)} · {sage.cityName}
                    </span>
                  </div>

                  <p className="xy-prof-sage-desc">{sage.desc}</p>
                </button>

                <div className="xy-prof-sage-footer">
                  <ShadcnButton
                    variant="outline"
                    size="compact"
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      onSelectForChart(sage);
                    }}
                  >
                    <Compass size={13} aria-hidden="true" />
                    <span>以此排盘</span>
                  </ShadcnButton>
                  <ShadcnButton
                    variant="ghost"
                    size="compact"
                    type="button"
                    disabled={isImported}
                    onClick={() => handleImport(sage)}
                  >
                    {isImported ? (
                      <>
                        <Check size={13} aria-hidden="true" />
                        <span>已导入</span>
                      </>
                    ) : (
                      <>
                        <Plus size={13} aria-hidden="true" />
                        <span>导入关系册</span>
                      </>
                    )}
                  </ShadcnButton>
                  <ShadcnButton
                    variant="ghost"
                    size="compact"
                    type="button"
                    className="ms-auto"
                    onClick={() => {
                      triggerHaptic("selection");
                      setInspectedSage(sage);
                    }}
                  >
                    <span>格局详情</span>
                  </ShadcnButton>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* iOS 先贤格局详情抽屉 */}
      <SlideDrawer
        open={Boolean(inspectedSage)}
        onClose={() => setInspectedSage(null)}
        placement="right"
        width={460}
        aria-label={inspectedSage ? `${inspectedSage.nameZh} 格局与典籍详情` : "先贤格局详情"}
        title={inspectedSage ? `${inspectedSage.nameZh} · ${inspectedSage.title}` : ""}
        subtitle={inspectedSage ? `${inspectedSage.era} · ${inspectedSage.categoryLabel}` : undefined}
        className="xy-prof-sage-sheet"
      >
        {inspectedSage ? (
          <div className="xy-prof-person-body" data-testid="sage-detail-drawer">
            <div className="xy-ios-group xy-prof-person-summary">
              {inspectedSage.bazi ? (
                <div className="xy-prof-person-pillars">
                  {inspectedSage.bazi.split(/\s+/).slice(0, 4).map((pillar, idx) => (
                    <div key={idx} className="xy-prof-pillar-pill">
                      <span className="xy-prof-pillar-k">{["年柱", "月柱", "日柱", "时柱"][idx]}</span>
                      <strong className="xy-prof-pillar-v">{pillar}</strong>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="xy-ios-kv-grid">
                <div className="xy-ios-kv-tile">
                  <span className="xy-ios-kv-tile-label">历法生辰</span>
                  <span className="xy-ios-kv-tile-value xy-telemetry-num">
                    {inspectedSage.date} {inspectedSage.time.slice(0, 5)}
                  </span>
                </div>
                <div className="xy-ios-kv-tile">
                  <span className="xy-ios-kv-tile-label">太阳星度</span>
                  <span className="xy-ios-kv-tile-value">
                    {inspectedSage.solarSign.split(" ")[0]}{" "}
                    <ZodiacGlyph sign={inspectedSage.solarSign.split(" ")[1]} />
                  </span>
                </div>
                <div className="xy-ios-kv-tile">
                  <span className="xy-ios-kv-tile-label">
                    <MapPin size={11} aria-hidden="true" />
                    <span>出生地点</span>
                  </span>
                  <span className="xy-ios-kv-tile-value">{inspectedSage.cityName}</span>
                </div>
                <div className="xy-ios-kv-tile">
                  <span className="xy-ios-kv-tile-label">参考时区</span>
                  <span className="xy-ios-kv-tile-value xy-telemetry-num">UTC{inspectedSage.zone}</span>
                </div>
              </div>
            </div>

            <div className="xy-ios-section">
              <div className="xy-ios-group-header">
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen size={13} className="text-xy-accent" aria-hidden="true" />
                  <span>格局解析与典籍出处</span>
                </span>
              </div>
              <div className="xy-ios-group">
                <div className="px-3.5 py-3 space-y-2">
                  <p className="m-0 text-xs leading-relaxed text-xy-text">{inspectedSage.desc}</p>
                  <p className="m-0 text-[11.5px] text-xy-text-muted">出处：{inspectedSage.classicSource}</p>
                </div>
              </div>
            </div>

            <div className="xy-ios-section">
              <div className="xy-ios-group-header">推荐技法一键入盘</div>
              <div className="xy-prof-quick-tech-row">
                {inspectedSage.recommendedTechniques.map((code) => (
                  <button
                    key={code}
                    type="button"
                    className="xy-prof-quick-tech-chip"
                    onClick={() => {
                      triggerHaptic("selection");
                      onSelectForChart(inspectedSage, code);
                      setInspectedSage(null);
                    }}
                  >
                    <span>排{getTechniqueName(code)}</span>
                    <ChevronRight size={12} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>

            <div className="xy-prof-person-actions">
              <ShadcnButton
                variant="default"
                size="sm"
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  onSelectForChart(inspectedSage);
                  setInspectedSage(null);
                }}
              >
                <Compass size={14} aria-hidden="true" />
                <span>以此先贤排盘</span>
              </ShadcnButton>
              <ShadcnButton
                variant="outline"
                size="sm"
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  onSetAsActiveProfile(inspectedSage);
                  setInspectedSage(null);
                }}
              >
                <UserCheck size={14} aria-hidden="true" />
                <span>设为主盘</span>
              </ShadcnButton>
              <ShadcnButton
                variant="ghost"
                size="sm"
                type="button"
                disabled={importedIds.has(inspectedSage.id)}
                onClick={() => handleImport(inspectedSage)}
              >
                {importedIds.has(inspectedSage.id) ? (
                  <>
                    <Check size={14} aria-hidden="true" />
                    <span>已导入关系册</span>
                  </>
                ) : (
                  <>
                    <Plus size={14} aria-hidden="true" />
                    <span>导入关系册</span>
                  </>
                )}
              </ShadcnButton>
            </div>
          </div>
        ) : null}
      </SlideDrawer>
    </section>
  );
}
