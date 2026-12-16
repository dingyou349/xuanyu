import { Input } from "@/components/ui/input";
import { ArrowDown, ArrowUp, Check, Pencil, Plus, X } from "lucide-react";
import { ALL_PROFILES } from "../../profile/ProfileBrowseControls";

export type QuickFacet = "all" | "pinned" | "recent";

export interface ProfileCategoryControlProps {
  totalProfiles: number;
  pinnedCount: number;
  recentCount: number;
  uncategorizedCount: number;
  quickFacet: QuickFacet;
  category: string;
  categories: string[];
  storedCategories: string[];
  categoryCounts: Map<string, number>;
  isDefaultCats: boolean;
  newCategoryDraft: string;
  editingCategory: string | null;
  renameDraft: string;
  confirmDeleteCategory: string | null;
  catBusy: boolean;
  onApplyFacetFilter: (nextFacet: QuickFacet, nextCategory?: string) => void;
  onNewCategoryDraftChange: (v: string) => void;
  onAddCategory: () => void;
  onStartRename: (cat: string) => void;
  onRenameDraftChange: (v: string) => void;
  onCommitRename: (cat: string) => void;
  onCancelRename: () => void;
  onRequestDeleteCategory: (cat: string) => void;
  onConfirmDeleteCategory: (cat: string) => void;
  onCancelDeleteCategory: () => void;
  onMoveCategory: (cat: string, dir: "up" | "down") => void;
  onResetCategories: () => void;
}

export function CategoryAddForm({
  draft,
  mobile,
  onDraft,
  onSubmit,
}: {
  draft: string;
  mobile?: boolean;
  onDraft: (v: string) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      className="xy-aw-cat-add-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <Input
        unstyled
        type="text"
        className="xy-aw-cat-add-input"
        aria-label={mobile ? "移动端新建档案分类" : "新建档案分类"}
        placeholder="+ 新建分类"
        value={draft}
        maxLength={24}
        onChange={(e) => onDraft(e.target.value)}
      />
      {(mobile || draft.trim()) && (
        <button
          type="submit"
          className="xy-aw-cat-add-btn"
          aria-label={mobile ? "添加分类" : "确认新建分类"}
          title={mobile ? undefined : "添加分类"}
        >
          <Plus size={mobile ? 13 : 12} aria-hidden="true" />
        </button>
      )}
    </form>
  );
}

export function CategoryRowItem({
  cat,
  idx,
  mobile,
  props,
}: {
  cat: string;
  idx: number;
  mobile?: boolean;
  props: ProfileCategoryControlProps;
}) {
  const count = props.categoryCounts.get(cat) ?? 0;
  const active = props.category === cat && props.quickFacet === "all";
  const isEditing = props.editingCategory === cat;
  const isConfirmingDelete = props.confirmDeleteCategory === cat;
  const storedIdx = props.storedCategories.indexOf(cat);
  const canMoveUp = (mobile || idx > 0) && storedIdx > 0;
  const canMoveDown = storedIdx >= 0 && storedIdx < props.storedCategories.length - 1;
  const iconSize = mobile ? 12 : 11;
  const prefix = mobile ? "移动端" : "";

  return (
    <div
      className={
        mobile
          ? "xy-aw-mobile-cat-item"
          : `xy-aw-cat-row ${active ? "is-active" : ""} ${isEditing ? "is-editing" : ""}`
      }
    >
      {isEditing ? (
        <form
          className="xy-aw-cat-edit-form"
          onSubmit={(e) => {
            e.preventDefault();
            props.onCommitRename(cat);
          }}
        >
          <Input
            unstyled
            type="text"
            className="xy-aw-cat-inline-input"
            aria-label={`${prefix}重命名分类 ${cat}`}
            value={props.renameDraft}
            maxLength={24}
            autoFocus
            onChange={(e) => props.onRenameDraftChange(e.target.value)}
            onKeyDown={
              !mobile
                ? (e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      props.onCancelRename();
                    }
                  }
                : undefined
            }
          />
          <button
            type="submit"
            className="xy-aw-cat-op-btn is-confirm"
            aria-label={`确认重命名分类 ${cat}`}
            title={!mobile ? "保存" : undefined}
            disabled={!mobile && props.catBusy}
          >
            <Check size={mobile ? 13 : 12} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="xy-aw-cat-op-btn"
            aria-label="取消重命名"
            title={!mobile ? "取消 (Esc)" : undefined}
            onClick={props.onCancelRename}
          >
            <X size={mobile ? 13 : 12} aria-hidden="true" />
          </button>
        </form>
      ) : (
        <div className={mobile ? "xy-aw-mobile-cat-row" : "xy-aw-cat-item-wrap"}>
          {mobile ? (
            <span className="xy-aw-mobile-cat-name">
              {cat} <small className="xy-telemetry-num">({count})</small>
            </span>
          ) : (
            <button
              type="button"
              className={`xy-aw-rail-item ${active ? "is-active" : ""}`}
              onClick={() => props.onApplyFacetFilter("all", active ? ALL_PROFILES : cat)}
            >
              <span className="xy-aw-rail-dot" aria-hidden="true" />
              <span className="xy-aw-rail-label">{cat}</span>
              <span className="xy-aw-rail-count xy-telemetry-num">{count}</span>
            </button>
          )}
          <div
            className={mobile ? "xy-aw-mobile-cat-ops" : "xy-aw-cat-actions"}
            role={mobile ? undefined : "group"}
            aria-label={mobile ? undefined : `管理分类 ${cat}`}
          >
            {canMoveUp && (
              <button
                type="button"
                className="xy-aw-cat-op-btn"
                aria-label={`${prefix}上移分类 ${cat}`}
                title={!mobile ? "上移" : undefined}
                onClick={() => props.onMoveCategory(cat, "up")}
              >
                <ArrowUp size={iconSize} aria-hidden="true" />
              </button>
            )}
            {canMoveDown && (
              <button
                type="button"
                className="xy-aw-cat-op-btn"
                aria-label={`${prefix}下移分类 ${cat}`}
                title={!mobile ? "下移" : undefined}
                onClick={() => props.onMoveCategory(cat, "down")}
              >
                <ArrowDown size={iconSize} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="xy-aw-cat-op-btn"
              aria-label={`${prefix}重命名分类 ${cat}`}
              title={!mobile ? "重命名" : undefined}
              onClick={() => props.onStartRename(cat)}
            >
              <Pencil size={iconSize} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="xy-aw-cat-op-btn is-danger"
              aria-label={`${prefix}删除分类 ${cat}`}
              title={!mobile ? (count > 0 ? `删除分类（${count} 份档案将移至未分类）` : "删除分类") : undefined}
              onClick={() => props.onRequestDeleteCategory(cat)}
            >
              <X size={iconSize} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
      {isConfirmingDelete && (
        <div className="xy-aw-cat-confirm" role="alert">
          <span>移出 {count} 份至未分类？</span>
          <div className="xy-aw-cat-confirm-btns">
            <button
              type="button"
              className="xy-aw-cat-confirm-yes"
              disabled={props.catBusy}
              onClick={() => props.onConfirmDeleteCategory(cat)}
            >
              确认
            </button>
            <button type="button" className="xy-aw-cat-confirm-no" onClick={props.onCancelDeleteCategory}>
              取消
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
