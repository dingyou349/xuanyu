import type { KeyboardEvent, RefObject } from "react";
import { Button } from "@/components/ui/button";
import { LiquidTabIndicator } from "@/components/ui/liquid-tab-indicator";
import { SearchField } from "@/components/ui/search-field";
import { Icon } from "../../design/icons";
import { MENU_GROUP_META, type MenuGroup, type TechniqueMenuItem } from "../../design/techniqueMenu";

export interface CategoryOption {
  group: MenuGroup | null;
  menus: readonly TechniqueMenuItem[];
}

export interface TechniquePickerHeaderProps {
  compact: boolean;
  covered?: Record<string, unknown>;
  query: string;
  needle: string;
  group: MenuGroup | null;
  categoryOptions: readonly CategoryOption[];
  currentPath: string;
  pinnedCount: number;
  searchRef: RefObject<HTMLInputElement | null>;
  onUpdateQuery: (value: string) => void;
  onSearchKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onSelectGroup: (group: MenuGroup | null) => void;
  onClose: () => void;
}

/**
 * Sticky Apple Spotlight command header + Liquid Segmented category bar for the
 * wide Launchpad Technique Switcher.
 */
export function TechniquePickerHeader({
  compact,
  covered,
  query,
  needle,
  group,
  categoryOptions,
  currentPath,
  pinnedCount,
  searchRef,
  onUpdateQuery,
  onSearchKeyDown,
  onSelectGroup,
  onClose,
}: TechniquePickerHeaderProps) {
  return (
    <header {...covered} className="xy-picker-cmd-header">
      {compact ? (
        <div className="xy-picker-mobile-top">
          <div className="xy-picker-mobile-title-row">
            <span className="xy-picker-mobile-title">切换技法</span>
            {currentPath ? (
              <span className="xy-picker-current-pill">
                <span className="xy-picker-current-dot" aria-hidden="true" />
                <span className="truncate">{currentPath}</span>
              </span>
            ) : null}
          </div>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            className="xy-picker-close-btn"
            aria-label="关闭"
            onClick={onClose}
          >
            <Icon name="close" size={19} />
          </Button>
        </div>
      ) : null}

      <div className="xy-picker-cmd-row">
        {!compact ? (
          <div className="xy-picker-brand-tag" aria-hidden="true">
            <Icon name="technique" size={17} />
            <span>切换技法</span>
          </div>
        ) : null}

        <SearchField
          size="md"
          inputRef={searchRef}
          enterKeyHint="search"
          aria-label="搜索技法"
          placeholder={compact ? "搜技法、子项或场景…" : "搜索技法、子项、别称或生活问题（如 搬家、桃花）…"}
          clearLabel="清空搜索"
          value={query}
          onValueChange={onUpdateQuery}
          onKeyDown={onSearchKeyDown}
          leadingIcon={<Icon name="search" size={16} className="xy-picker-search-icon" />}
          emptyTrailing={!compact ? <kbd className="xy-picker-kbd-inline" aria-hidden="true">/</kbd> : null}
          wrapperClassName="xy-picker-search-field flex-1"
          capsuleClassName="xy-picker-search-wrap"
          inputClassName="xy-picker-search-input"
        />

        {!compact ? (
          <div className="xy-picker-cmd-meta">
            {currentPath ? (
              <p className="xy-picker-current-pill" title={`当前所在：${currentPath}`}>
                <span className="xy-picker-current-dot" aria-hidden="true" />
                <span className="xy-picker-current-label">当前</span>
                <span className="xy-picker-current-value">{currentPath}</span>
              </p>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              type="button"
              className="xy-picker-close-btn"
              aria-label="关闭"
              title="关闭 (Esc)"
              onClick={onClose}
            >
              <Icon name="close" size={18} />
            </Button>
          </div>
        ) : null}
      </div>

      {!needle ? (
        <div className="xy-picker-category-row">
          <nav aria-label="技法分类" className="xy-picker-cat-nav">
            <div className="xy-picker-cat-track xy-has-tab-indicator">
              <LiquidTabIndicator />
              {categoryOptions.map(({ group: option, menus }) => {
                const active = option === group;
                const iconName = option ? MENU_GROUP_META[option].icon : "grid";
                return (
                  <button
                    key={option ?? "all"}
                    type="button"
                    aria-pressed={active}
                    className="xy-picker-cat-btn"
                    onClick={() => onSelectGroup(option)}
                  >
                    {!compact ? <Icon name={iconName} size={14} className="xy-picker-cat-icon" aria-hidden="true" /> : null}
                    <span>{option ?? "全部"}</span>
                    <span aria-hidden="true" className="xy-picker-cat-count">
                      {menus.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>

          {!compact ? (
            <div className="xy-picker-pinned-stat" aria-hidden="true">
              <Icon name="star" size={12} fill="currentColor" />
              <span>已收藏 {pinnedCount} 项</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}
