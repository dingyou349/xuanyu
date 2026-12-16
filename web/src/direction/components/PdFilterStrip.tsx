import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Input as ShadcnInput } from "@/components/ui/input";
import React from 'react';

export interface PdFilterStripProps {
  aspectFilter: string;
  setAspectFilter: (filter: string) => void;
  setPage: (page: number) => void;
  handleJumpAge: (age: number) => void;
  searchKeyword: string;
  setSearchKeyword: (keyword: string) => void;
  currentAge?: number | null;
  activeFilterCount?: number;
  onResetFilters?: () => void;
  filteredCount?: number;
  totalCount?: number;
  mobileCollapsed?: boolean;
}

export function PdFilterStrip({
  aspectFilter,
  setAspectFilter,
  setPage,
  handleJumpAge,
  searchKeyword,
  setSearchKeyword,
  currentAge = null,
  activeFilterCount = 0,
  onResetFilters,
  filteredCount,
  totalCount,
  mobileCollapsed = false,
}: PdFilterStripProps) {
  const hasCurrentAge = currentAge !== null && Number.isFinite(currentAge) && currentAge >= 0;
  return (
    <div
      id="pd-quick-filter-strip"
      className="xuanyu-pd-filter-strip"
      data-mobile-collapsed={mobileCollapsed ? "true" : undefined}
    >
      <RadioGroup<string> className="filter-pills-row flex" aria-label="主限相位筛选" value={aspectFilter}
        onValueChange={value => { setAspectFilter(value); setPage(1); }}>
        <span className="filter-title" aria-hidden="true">相位：</span>
        {[
          { key: 'all', label: '全部' },
          { key: '0', label: '☌ 合相' },
          { key: '60', label: '✶ 六合' },
          { key: '90', label: '□ 刑相' },
          { key: '120', label: '△ 拱相' },
          { key: '180', label: '☍ 冲相' },
          { key: 'dexter', label: '右相位' },
          { key: 'sinister', label: '左相位' },
          { key: 'antiscia', label: '映点' },
        ].map((item) => (
          <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
            key={item.key}
            value={item.key}
            className={`filter-pill ${aspectFilter === item.key ? 'active' : ''}`}
            onClick={() => { if (aspectFilter === item.key) setPage(1); }}
          >
            {item.label}
          </RadioGroupItem>
        ))}
      </RadioGroup>

      {/* 年龄段快捷滑轨 + 即时搜索 */}
      <div className="age-jumper-row">
        <span className="filter-title">年龄跳跃：</span>
        {hasCurrentAge && (
          <ShadcnButton
            unstyled
            type="button"
            className="age-jump-btn is-current-age xy-telemetry-num"
            title={`跳到当前实岁（约 ${currentAge!.toFixed(1)} 岁）附近事件`}
            onClick={() => handleJumpAge(Math.floor(currentAge!))}
          >
            今 {Math.floor(currentAge!)}岁
          </ShadcnButton>
        )}
        {[0, 10, 20, 30, 40, 50, 60, 70].map((a) => (
          <ShadcnButton unstyled
            key={a}
            type="button"
            className="age-jump-btn xy-telemetry-num"
            onClick={() => handleJumpAge(a)}
          >
            {a}岁
          </ShadcnButton>
        ))}
        <div className="pd-quick-search-box">
          <ShadcnInput
            type="text"
            aria-label="搜索迫星应星日期"
            placeholder="搜索迫星/应星/日期…"
            value={searchKeyword}
            onChange={(e) => {
              setSearchKeyword(e.target.value);
              setPage(1);
            }}
            className="pd-search-input"
          />
        </div>
        {activeFilterCount > 0 && onResetFilters && (
          <div className="pd-filter-status-actions">
            {typeof filteredCount === 'number' && typeof totalCount === 'number' && (
              <span className="pd-filter-meta xy-telemetry-num">
                命中 {filteredCount} / {totalCount}
              </span>
            )}
            <ShadcnButton variant="outline" size="compact" type="button" className="pd-filter-reset-btn" onClick={onResetFilters}>
              清空筛选
            </ShadcnButton>
          </div>
        )}
      </div>
    </div>
  );
}
