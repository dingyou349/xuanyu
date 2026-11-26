import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React, { useState, useMemo } from "react";
import {
  type SageCase,
  SAGE_CASES,
  sageToUserProfile,
} from "./sageCaseData";
import { triggerHaptic } from "../platform/tauriBridge";
import { ZodiacGlyph } from "../renderers/astro/ZodiacGlyph";

export interface SageCasesSectionProps {
  onSelectForChart: (sage: SageCase) => void;
  onSetAsActiveProfile: (sage: SageCase) => void;
  onImportToMyProfiles: (sage: SageCase) => void;
  onSwitchToMyProfiles?: () => void;
  onOpenDatabase?: () => void;
  activeProfileId?: string;
  userProfilesCount?: number;
}

type FilterCategory = "all" | "eastern" | "western" | "emperor" | "sage" | "science" | "art";

interface FilterOption {
  key: FilterCategory;
  label: string;
}

const FILTER_OPTIONS: FilterOption[] = [
  { key: "all", label: "全部先贤" },
  { key: "eastern", label: "东方典籍名盘" },
  { key: "western", label: "西方星占泰斗" },
  { key: "emperor", label: "帝王名相" },
  { key: "sage", label: "先贤大儒" },
  { key: "science", label: "科学泰斗" },
  { key: "art", label: "文哲与艺术" },
];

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

  const filteredCases = useMemo(() => {
    return SAGE_CASES.filter((c) => {
      // 1. 分类匹配
      let matchCategory = true;
      if (selectedFilter === "eastern") {
        matchCategory = c.school === "eastern";
      } else if (selectedFilter === "western") {
        matchCategory = c.school === "western";
      } else if (selectedFilter === "emperor") {
        matchCategory = c.category === "emperor";
      } else if (selectedFilter === "sage") {
        matchCategory = c.category === "sage";
      } else if (selectedFilter === "science") {
        matchCategory = c.category === "science";
      } else if (selectedFilter === "art") {
        matchCategory = c.category === "art" || c.category === "scholar";
      }

      // 2. 搜索词匹配（匹配名字、尊号、八字、典籍出处、朝代、城市等）
      const query = searchQuery.trim().toLowerCase();
      let matchSearch = true;
      if (query) {
        const text = [
          c.nameZh,
          c.nameEn,
          c.title,
          c.era,
          c.bazi || "",
          c.classicSource,
          c.cityName,
          c.solarSign,
          c.categoryLabel,
          c.desc,
        ]
          .join(" ")
          .toLowerCase();
        matchSearch = text.includes(query);
      }

      return matchCategory && matchSearch;
    });
  }, [selectedFilter, searchQuery]);

  const handleImport = (sage: SageCase) => {
    triggerHaptic("selection");
    setImportedIds((prev) => new Set(prev).add(sage.id));
    onImportToMyProfiles(sage);
  };

  const getTechniqueName = (code: string): string => {
    const map: Record<string, string> = {
      bazi: "八字四柱",
      ziwei: "紫微斗数",
      qizheng: "七政四余",
      astrology: "本命星盘",
      vedic: "吠陀占星",
      heLuo: "河洛理数",
    };
    return map[code] || code;
  };

  return (
    <section
      className="card sage-cases-section-container"
      role="region"
      aria-label="先贤经典案例库"
    >
      {/* 1. 顶部 Header 与说明栏 */}
      <div className="sage-cases-header-row">
        <div className="sage-cases-title-group">
          <div className="sage-cases-badge-tag">
            <span>历代先贤名人示例案卷</span>
            <span className="sage-rodden-seal">示例命例 · 出处待考</span>
          </div>
          <h3 className="sage-cases-heading">先贤经典案例库</h3>
          <p className="sage-cases-subtext">
            精选古籍经典格局（《滴天髓》《三命通会》）与西方名家命例（出生数据未经权威核验，仅供演示），
            支持一键载入排盘与多门派研判。
          </p>
        </div>

        <div className="sage-cases-header-action">
          {onSwitchToMyProfiles && (
            <ShadcnButton unstyled
              type="button"
              className="sage-switch-to-user-btn"
              onClick={() => {
                triggerHaptic("selection");
                onSwitchToMyProfiles();
              }}
              title="切换至常用生辰档案"
            >
              返回我的用户档案 ({userProfilesCount})
            </ShadcnButton>
          )}
          <ShadcnButton unstyled
            type="button"
            className="sage-goto-database-btn"
            onClick={() => {
              triggerHaptic("selection");
              if (onOpenDatabase) {
                onOpenDatabase();
              } else {
                window.location.hash = "#astrodata";
              }
            }}
            title="浏览 59,199 完整名人权威星盘离线数据库"
          >
             5.9万+ 名人星盘数据库 ❯
          </ShadcnButton>
        </div>
      </div>

      {/* 2. 筛选胶囊栏与搜索栏 */}
      <div className="sage-cases-toolbar">
        <RadioGroup
          className="sage-category-pills"
          aria-label="先贤案例分类筛选"
          value={selectedFilter}
          onValueChange={(value) => {
            triggerHaptic("selection");
            setSelectedFilter(value as FilterCategory);
          }}
        >
          {FILTER_OPTIONS.map((opt) => (
            <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
              key={opt.key}
              value={opt.key}
              className={`sage-category-pill ${selectedFilter === opt.key ? "active" : ""}`}
              onClick={() => {
                if (selectedFilter === opt.key) {
                  triggerHaptic("selection");
                  setSelectedFilter(opt.key);
                }
              }}
            >
              {opt.label}
            </RadioGroupItem>
          ))}
        </RadioGroup>

        <div className="sage-search-box">
          <span className="sage-search-icon" aria-hidden="true"></span>
          <ShadcnInput unstyled
            type="search"
            className="sage-search-input"
            placeholder="检索先贤（如：朱元璋、王阳明、爱因斯坦、滴天髓、四正、天蝎座...）"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="搜索先贤案例"
          />
          {searchQuery && (
            <ShadcnButton unstyled
              type="button"
              className="sage-search-clear-btn"
              onClick={() => setSearchQuery("")}
              aria-label="清空搜索"
            >
              ✕
            </ShadcnButton>
          )}
        </div>
      </div>

      {/* 3. 统计计数指示 */}
      <div className="sage-cases-count-bar">
        <span>
          ✦ 共匹配 <strong>{filteredCases.length}</strong> 位先贤名例
          {selectedFilter !== "all" && ` · 当前分类：${FILTER_OPTIONS.find((f) => f.key === selectedFilter)?.label}`}
          {searchQuery && ` · 包含“${searchQuery}”`}
        </span>
      </div>

      {/* 4. 先贤卡片列表 */}
      {filteredCases.length === 0 ? (
        <div className="sage-empty-state">
          <div className="sage-empty-icon"></div>
          <h4>未找到相关先贤案例</h4>
          <p>请尝试更换搜索关键词或重置分类筛选。</p>
          <ShadcnButton unstyled
            type="button"
            className="sage-reset-filter-btn"
            onClick={() => {
              setSelectedFilter("all");
              setSearchQuery("");
            }}
          >
            重置所有筛选
          </ShadcnButton>
        </div>
      ) : (
        <div className="sage-cases-grid">
          {filteredCases.map((sage) => {
            const [signName, signSymbol] = sage.solarSign.split(" ");
            const isCurrentActive =
              activeProfileId === `sage-${sage.id}` ||
              activeProfileId === sage.id;
            const isImported = importedIds.has(sage.id);

            return (
              <article
                key={sage.id}
                className={`sage-card-item ${isCurrentActive ? "is-current-active" : ""}`}
                data-school={sage.school}
              >
                {/* 顶部元信息条：朝代与典籍标签 */}
                <div className="sage-card-header-bar">
                  <div className="sage-era-badge">
                    <span className="sage-era-text">{sage.era}</span>
                  </div>
                  <div className="sage-source-tag-group">
                    <span className="sage-category-badge">{sage.categoryLabel}</span>
                    <span className="sage-rodden-badge">
                      {sage.school === "eastern" ? "典籍考据" : "示例命例"}
                    </span>
                    {isCurrentActive && (
                      <span className="sage-active-marker">✦ 当前主盘</span>
                    )}
                  </div>
                </div>

                {/* 核心名字与称号 */}
                <div className="sage-card-identity-row">
                  <div className="sage-avatar-seal" aria-hidden="true">
                    {sage.nameZh.slice(0, 1)}
                  </div>
                  <div className="sage-title-block">
                    <div className="sage-name-line">
                      <h4 className="sage-name-zh">{sage.nameZh}</h4>
                      <span className="sage-title-honoric">{sage.title}</span>
                    </div>
                    <span className="sage-name-en">{sage.nameEn}</span>
                  </div>
                </div>

                {/* 东方四柱八字特别高光展示 */}
                {sage.bazi && (
                  <div className="sage-bazi-highlight-box">
                    <span className="sage-bazi-label">四柱干支</span>
                    <strong className="sage-bazi-pillars">{sage.bazi}</strong>
                  </div>
                )}

                {/* 天象时空经纬信息 */}
                <div className="sage-celestial-meta-grid">
                  <div className="sage-meta-cell">
                    <span className="cell-label">历法生辰</span>
                    <span className="cell-value">
                      {sage.date} {sage.time.slice(0, 5)}
                    </span>
                  </div>
                  <div className="sage-meta-cell">
                    <span className="cell-label">太阳星度</span>
                    <span className="cell-value">{signName} <ZodiacGlyph sign={signSymbol} /></span>
                  </div>
                  <div className="sage-meta-cell">
                    <span className="cell-label">地理坐标</span>
                    <span className="cell-value" title={`${sage.cityName} (${sage.longitude.toFixed(2)}°E, ${sage.latitude.toFixed(2)}°N)`}>
                      {sage.cityName}
                    </span>
                  </div>
                  <div className="sage-meta-cell">
                    <span className="cell-label">参考时区</span>
                    <span className="cell-value">UTC{sage.zone}</span>
                  </div>
                </div>

                {/* 考据典籍 */}
                <div className="sage-source-row">
                  <span className="sage-source-label">典籍出处：</span>
                  <span className="sage-source-text">{sage.classicSource}</span>
                </div>

                {/* 格局解析与典故 */}
                <p className="sage-description-text">{sage.desc}</p>

                {/* 推荐排盘技法标签 */}
                <div className="sage-tech-tags-strip">
                  <span className="tech-tags-label">推荐技法：</span>
                  {sage.recommendedTechniques.map((code) => (
                    <span key={code} className="sage-tech-tag">
                      {getTechniqueName(code)}
                    </span>
                  ))}
                </div>

                {/* 底部操作按钮 */}
                <div className="sage-actions-toolbar">
                  <ShadcnButton unstyled
                    type="button"
                    className="sage-act-btn primary use-chart-btn"
                    onClick={() => {
                      triggerHaptic("selection");
                      onSelectForChart(sage);
                    }}
                    title="立即载入此时空参数并跳转至排盘界面"
                  >
                    以此先贤排盘 ↗
                  </ShadcnButton>

                  {!isCurrentActive && (
                    <ShadcnButton unstyled
                      type="button"
                      className="sage-act-btn set-active-btn"
                      onClick={() => {
                        triggerHaptic("selection");
                        onSetAsActiveProfile(sage);
                      }}
                      title="将此时空参数设为全站主档案"
                    >
                      设为主档案
                    </ShadcnButton>
                  )}

                  <ShadcnButton unstyled
                    type="button"
                    className={`sage-act-btn import-btn ${isImported ? "imported" : ""}`}
                    onClick={() => handleImport(sage)}
                    disabled={isImported}
                    title="复制此先贤档案至我的个人生辰档案列表"
                  >
                    {isImported ? "✓ 已导入" : "＋ 导入至我的档案"}
                  </ShadcnButton>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
