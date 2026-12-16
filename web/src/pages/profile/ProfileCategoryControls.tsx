import {
  Clock,
  Download,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  RotateCcw,
  Star,
  Upload,
  Users,
  X,
} from "lucide-react";
import type { ChangeEvent, RefObject } from "react";
import { ALL_PROFILES, UNCATEGORIZED_PROFILES } from "../../profile/ProfileBrowseControls";
import {
  CategoryAddForm,
  CategoryRowItem,
  type ProfileCategoryControlProps,
  type QuickFacet,
} from "./ProfileCategoryForms";

export type { ProfileCategoryControlProps, QuickFacet };

export function ProfileFacetRail(
  props: ProfileCategoryControlProps & {
    railCollapsed: boolean;
    importing: boolean;
    importInputRef: RefObject<HTMLInputElement | null>;
    onToggleRail: () => void;
    onExportAll: () => void;
    onImportFile: (event: ChangeEvent<HTMLInputElement>) => void;
  },
) {
  const {
    railCollapsed,
    importing,
    importInputRef,
    onToggleRail,
    onExportAll,
    onImportFile,
    totalProfiles,
    pinnedCount,
    recentCount,
    uncategorizedCount,
    quickFacet,
    category,
    categories,
    isDefaultCats,
    newCategoryDraft,
    onApplyFacetFilter,
    onNewCategoryDraftChange,
    onAddCategory,
    onResetCategories,
  } = props;

  return (
    <aside className="xy-aw-rail" aria-label="生辰档案筛选导航">
      <div className="xy-aw-rail-head">
        <span className="xy-aw-rail-title">常用生辰档案</span>
        <button
          type="button"
          className="xy-aw-rail-collapse-btn"
          aria-label={railCollapsed ? "展开左侧目录" : "折叠左侧目录"}
          title={railCollapsed ? "展开左侧目录" : "折叠左侧目录"}
          onClick={onToggleRail}
        >
          {railCollapsed ? <PanelLeftOpen size={14} aria-hidden="true" /> : <PanelLeftClose size={14} aria-hidden="true" />}
        </button>
      </div>

      <div className="xy-aw-rail-section" role="group" aria-label="快捷视图">
        {(
          [
            [
              "all",
              "全部档案",
              totalProfiles,
              <Users size={14} aria-hidden="true" />,
              quickFacet === "all" && category === ALL_PROFILES,
              () => onApplyFacetFilter("all", ALL_PROFILES),
            ],
            [
              "pinned",
              "已置顶",
              pinnedCount,
              <Star size={14} aria-hidden="true" />,
              quickFacet === "pinned",
              () => onApplyFacetFilter(quickFacet === "pinned" ? "all" : "pinned"),
            ],
            [
              "recent",
              "最近使用",
              recentCount,
              <Clock size={14} aria-hidden="true" />,
              quickFacet === "recent",
              () => onApplyFacetFilter(quickFacet === "recent" ? "all" : "recent"),
            ],
          ] as const
        ).map(([key, label, count, icon, active, onClick]) => (
          <button key={key} type="button" className={`xy-aw-rail-item ${active ? "is-active" : ""}`} onClick={onClick}>
            {icon}
            <span className="xy-aw-rail-label">{label}</span>
            <span className="xy-aw-rail-count xy-telemetry-num">{count}</span>
          </button>
        ))}
      </div>

      <div className="xy-aw-rail-section" role="group" aria-label="按分类筛选">
        <div className="xy-aw-rail-caption-row">
          <span className="xy-aw-rail-caption">档案分类</span>
          {!isDefaultCats && (
            <button
              type="button"
              className="xy-aw-cat-reset-btn"
              aria-label="恢复默认分类"
              title="恢复默认 6 项分类"
              onClick={onResetCategories}
            >
              <RotateCcw size={11} aria-hidden="true" />
              <span>恢复默认</span>
            </button>
          )}
        </div>

        {categories.map((cat, idx) => (
          <CategoryRowItem key={cat} cat={cat} idx={idx} props={props} />
        ))}

        {uncategorizedCount > 0 && (
          <button
            type="button"
            className={`xy-aw-rail-item ${category === UNCATEGORIZED_PROFILES && quickFacet === "all" ? "is-active" : ""}`}
            onClick={() =>
              onApplyFacetFilter("all", category === UNCATEGORIZED_PROFILES ? ALL_PROFILES : UNCATEGORIZED_PROFILES)
            }
          >
            <span className="xy-aw-rail-dot is-muted" aria-hidden="true" />
            <span className="xy-aw-rail-label">{UNCATEGORIZED_PROFILES}</span>
            <span className="xy-aw-rail-count xy-telemetry-num">{uncategorizedCount}</span>
          </button>
        )}

        <CategoryAddForm draft={newCategoryDraft} onDraft={onNewCategoryDraftChange} onSubmit={onAddCategory} />
      </div>

      <div className="xy-aw-rail-section xy-aw-rail-footer" role="group" aria-label="档案备份">
        <div className="xy-aw-rail-caption">数据备份</div>
        <button type="button" className="xy-aw-rail-action" onClick={onExportAll}>
          <Download size={13} aria-hidden="true" />
          <span>导出备份</span>
        </button>
        <button
          type="button"
          className="xy-aw-rail-action"
          disabled={importing}
          onClick={() => importInputRef.current?.click()}
        >
          <Upload size={13} aria-hidden="true" />
          <span>{importing ? "导入中…" : "导入备份"}</span>
        </button>
        <input
          ref={importInputRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          aria-label="导入生辰档案备份"
          onChange={onImportFile}
        />
      </div>
    </aside>
  );
}

export function ProfileMobileCategoryControls(
  props: ProfileCategoryControlProps & {
    mobileCatManagerOpen: boolean;
    onToggleMobileCatManager: () => void;
    onCloseMobileCatManager: () => void;
  },
) {
  const {
    totalProfiles,
    pinnedCount,
    uncategorizedCount,
    quickFacet,
    category,
    categories,
    isDefaultCats,
    newCategoryDraft,
    mobileCatManagerOpen,
    onApplyFacetFilter,
    onNewCategoryDraftChange,
    onAddCategory,
    onResetCategories,
    onToggleMobileCatManager,
    onCloseMobileCatManager,
  } = props;

  return (
    <>
      <div className="xy-aw-mobile-facets lg:hidden" role="group" aria-label="移动端分类筛选">
        <button
          type="button"
          className={`xy-aw-mobile-pill ${quickFacet === "all" && category === ALL_PROFILES ? "is-active" : ""}`}
          onClick={() => onApplyFacetFilter("all")}
        >
          全部 ({totalProfiles})
        </button>
        <button
          type="button"
          className={`xy-aw-mobile-pill ${quickFacet === "pinned" ? "is-active" : ""}`}
          onClick={() => onApplyFacetFilter(quickFacet === "pinned" ? "all" : "pinned")}
        >
          置顶 ({pinnedCount})
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`xy-aw-mobile-pill ${category === cat && quickFacet === "all" ? "is-active" : ""}`}
            onClick={() => onApplyFacetFilter("all", category === cat ? ALL_PROFILES : cat)}
          >
            {cat}
          </button>
        ))}
        {uncategorizedCount > 0 && (
          <button
            type="button"
            className={`xy-aw-mobile-pill ${category === UNCATEGORIZED_PROFILES && quickFacet === "all" ? "is-active" : ""}`}
            onClick={() =>
              onApplyFacetFilter("all", category === UNCATEGORIZED_PROFILES ? ALL_PROFILES : UNCATEGORIZED_PROFILES)
            }
          >
            {UNCATEGORIZED_PROFILES} ({uncategorizedCount})
          </button>
        )}
        <button
          type="button"
          className={`xy-aw-mobile-pill xy-aw-mobile-cat-toggle ${mobileCatManagerOpen ? "is-active" : ""}`}
          aria-expanded={mobileCatManagerOpen}
          onClick={onToggleMobileCatManager}
        >
          <Pencil size={11} aria-hidden="true" />
          <span>编辑分类</span>
        </button>
      </div>

      {mobileCatManagerOpen && (
        <div className="xy-aw-mobile-cat-manager lg:hidden" role="region" aria-label="编辑档案分类">
          <div className="xy-aw-mobile-cat-head">
            <span>管理档案分类</span>
            <div className="xy-aw-mobile-cat-head-actions">
              {!isDefaultCats && (
                <button type="button" className="xy-aw-cat-reset-btn" onClick={onResetCategories}>
                  <RotateCcw size={11} aria-hidden="true" />
                  <span>恢复默认</span>
                </button>
              )}
              <button
                type="button"
                className="xy-aw-cat-op-btn"
                aria-label="收起分类管理"
                onClick={onCloseMobileCatManager}
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="xy-aw-mobile-cat-list">
            {categories.map((cat, idx) => (
              <CategoryRowItem key={cat} cat={cat} idx={idx} mobile props={props} />
            ))}
          </div>

          <CategoryAddForm draft={newCategoryDraft} mobile onDraft={onNewCategoryDraftChange} onSubmit={onAddCategory} />
        </div>
      )}
    </>
  );
}
