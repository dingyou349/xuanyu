import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { MouseEvent } from "react";
import { ZodiacGlyph } from "../renderers/astro/ZodiacGlyph";
import type { UserProfile } from "./profileManager";
import type { SageCase } from "./sageCaseData";

const SAGE_FILTER_OPTIONS = [
  { key: "全部", label: "全部先贤" },
  { key: "东方", label: "东方典籍" },
  { key: "西方", label: "西方星占" },
  { key: "帝王", label: "帝王名相" },
  { key: "大儒", label: "先贤大儒" },
  { key: "科学", label: "科学泰斗" },
] as const;

export function ProfileSageCasesPane({
  sageCategory,
  sageSearch,
  filteredSages,
  activeId,
  profiles,
  importedSageIds,
  onSageCategoryChange,
  onSageSearchChange,
  onSelectSage,
  onImportSage,
}: {
  sageCategory: string;
  sageSearch: string;
  filteredSages: SageCase[];
  activeId: string;
  profiles: UserProfile[];
  importedSageIds: Set<string>;
  onSageCategoryChange: (category: string) => void;
  onSageSearchChange: (search: string) => void;
  onSelectSage: (sage: SageCase) => void;
  onImportSage: (sage: SageCase, e: MouseEvent) => void;
}) {
  return (
    <div className="sage-modal-view-container">
      <div className="sage-modal-toolbar">
        <RadioGroup
          className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sage-modal-filters"
          aria-label="先贤分类筛选"
          value={sageCategory}
          onValueChange={onSageCategoryChange}
        >
          {SAGE_FILTER_OPTIONS.map((f) => (
            <RadioGroupItem
              variant="segment"
              nativeButton
              render={<button type="button" />}
              value={f.key}
              key={f.key}
              className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors sage-modal-filter-btn ${
                sageCategory === f.key
                  ? "active border-xy-border-strong bg-xy-accent-soft text-xy-accent"
                  : "border-xy-border bg-xy-surface text-xy-text-secondary hover:border-xy-border-strong"
              }`}
            >
              {f.label}
            </RadioGroupItem>
          ))}
        </RadioGroup>
        <div className="sage-modal-search-wrap">
          <ShadcnInput
            type="search"
            className="sage-modal-search-input"
            placeholder="检索先贤（如：朱元璋、王阳明、爱因斯坦、滴天髓）"
            value={sageSearch}
            onChange={(e) => onSageSearchChange(e.target.value)}
            aria-label="检索先贤案例"
          />
          {sageSearch && (
            <ShadcnButton
              variant="ghost"
              size="icon-sm"
              type="button"
              className="sage-search-clear-btn absolute right-1.5"
              onClick={() => onSageSearchChange("")}
              aria-label="清空搜索"
            >
              ✕
            </ShadcnButton>
          )}
        </div>
      </div>

      <div className="profile-cards-list sage-cards-list" role="list">
        {filteredSages.length === 0 ? (
          <div className="sage-modal-empty">
            <span>未找到匹配的先贤案例</span>
            <ShadcnButton
              variant="outline"
              size="sm"
              type="button"
              className="sage-modal-reset-btn"
              onClick={() => {
                onSageCategoryChange("全部");
                onSageSearchChange("");
              }}
            >
              重置筛选
            </ShadcnButton>
          </div>
        ) : (
          filteredSages.map((sage) => {
            const [signName, signSymbol] = sage.solarSign.split(" ");
            const isSelected = activeId === `sage-${sage.id}` || activeId === sage.id;
            const isImported =
              importedSageIds.has(sage.id) ||
              profiles.some((p) => p.id === `sage-${sage.id}` || p.name.includes(sage.nameZh));
            return (
              <div
                key={sage.id}
                className={`profile-card-item sage-item ${isSelected ? "active" : ""}`}
                role="listitem"
                onClick={() => onSelectSage(sage)}
              >
                <div className="profile-card-main-row">
                  <div className="profile-card-left">
                    <div className={`profile-avatar sage-avatar ${sage.school}`} aria-hidden="true">
                      <span>{sage.nameZh.slice(0, 1)}</span>
                    </div>
                    <div className="profile-meta">
                      <div className="profile-title-row">
                        <strong className="profile-name">{sage.nameZh}</strong>
                        <span className="profile-cat-badge">{sage.categoryLabel}</span>
                        <span className="sage-era-tag">{sage.era}</span>
                        <span className="profile-zodiac-tag">
                          {signName} <ZodiacGlyph sign={signSymbol} />
                        </span>
                        <span className="profile-city-tag">{sage.cityName}</span>
                        <span className="sage-modal-source-tag">{sage.classicSource.split("·")[0].trim()}</span>
                      </div>

                      {sage.bazi && (
                        <div className="sage-modal-bazi-line">
                          <span className="bazi-label">四柱干支：</span>
                          <strong className="bazi-val">{sage.bazi}</strong>
                        </div>
                      )}

                      <div className="profile-datetime-row xy-telemetry-num">
                        <span>
                          {sage.date} {sage.time}
                        </span>
                        <span>(UTC {sage.zone})</span>
                      </div>

                      <div className="profile-notes">
                        【{sage.title}】{sage.desc}
                      </div>
                    </div>
                  </div>

                  <div className="profile-card-right">
                    {isSelected ? (
                      <span className="profile-active-tag">✦ 当前使用</span>
                    ) : (
                      <ShadcnButton
                        variant="outline"
                        size="compact"
                        type="button"
                        className="profile-switch-btn sage-select-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectSage(sage);
                        }}
                      >
                        选择
                      </ShadcnButton>
                    )}
                    <div className="profile-item-tools">
                      <ShadcnButton
                        variant="ghost"
                        size="icon-sm"
                        type="button"
                        className={`profile-tool-btn import-btn ${isImported ? "imported" : ""}`}
                        onClick={(e) => onImportSage(sage, e)}
                        title={isImported ? "已导入我的档案" : "导入至我的常用档案"}
                      >
                        {isImported ? "✓" : "＋"}
                      </ShadcnButton>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
