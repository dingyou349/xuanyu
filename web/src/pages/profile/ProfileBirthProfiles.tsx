import { useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/ui/adaptive-dialog";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HolographicLayers } from "@/components/ui/holographic-surface";
import { SearchField } from "@/components/ui/search-field";
import {
  ArrowUpDown,
  Check,
  CheckSquare,
  Download,
  LayoutGrid,
  List,
  PanelLeftOpen,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import type { ProfileSortKey } from "../../archive/archiveWorkspacePrefs";
import { ALL_PROFILES } from "../../profile/ProfileBrowseControls";
import type { UserProfile } from "../../profile/profileManager";
import type { ResultProvenance, SavedCalculation } from "../../types";
import { ProfileBirthCardGrid } from "./ProfileBirthCardGrid";
import { ProfileBirthTableView } from "./ProfileBirthTableView";
import { ProfileFacetRail, ProfileMobileCategoryControls } from "./ProfileCategoryControls";
import { ProfilePersonDrawer } from "./ProfilePersonDrawer";
import { UpcomingBirthStrip } from "./UpcomingBirthStrip";
import { useProfileBirthState } from "./useProfileBirthState";
import "./profile-journal.css";

const SORT_LABELS: Record<ProfileSortKey, string> = {
  pinned: "置顶优先",
  recent: "最近使用",
  updated: "最近更新",
  name: "姓名排序",
};

export function ProfileBirthProfiles({
  profiles,
  activeId,
  onSelect,
  onEdit,
  onDelete,
  onTogglePin,
  onDuplicate,
  onUseForChart,
  onCompareProfiles,
  onAskProfile,
  onOpenSavedChart,
  onAdd,
  onOpenSages,
  notice,
}: {
  profiles: UserProfile[];
  activeId: string;
  onSelect: (profile: UserProfile) => void;
  onEdit: (profile: UserProfile) => void;
  onDelete: (profile: UserProfile) => void;
  onTogglePin?: (profile: UserProfile) => void;
  onDuplicate?: (profile: UserProfile) => void;
  onUseForChart: (profile: UserProfile, preferredKind?: string) => void;
  onCompareProfiles?: (primary: UserProfile, secondary: UserProfile) => void;
  onAskProfile?: (profile: UserProfile) => void;
  onOpenSavedChart?: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  onAdd: () => void;
  onOpenSages?: () => void;
  notice?: (message: string) => void;
}) {
  const st = useProfileBirthState({ profiles, activeId, onDelete, notice });
  const [inspectedProfile, setInspectedProfile] = useState<UserProfile | null>(null);
  const [selectMode, setSelectMode] = useState(false);

  const activeProfileObj = profiles.find((p) => p.id === activeId) ?? profiles[0];
  const deleteTarget = useMemo(
    () => (st.confirmId ? (profiles.find((p) => p.id === st.confirmId) ?? null) : null),
    [profiles, st.confirmId],
  );

  const toggleSelectMode = () => {
    setSelectMode((prev) => {
      if (prev) st.setSelectedIds([]);
      return !prev;
    });
  };

  return (
    <section aria-label="生辰档案" className={`xy-aw-split ${st.railCollapsed ? "is-rail-collapsed" : ""}`}>
      <ProfileFacetRail
        {...st.categoryControlProps}
        railCollapsed={st.railCollapsed}
        importing={st.importing}
        importInputRef={st.importInputRef}
        onToggleRail={st.handleToggleRail}
        onExportAll={st.handleExportAll}
        onImportFile={(e) => void st.handleImportFile(e)}
      />

      <div className="xy-aw-canvas">
        {/* 精简 iOS 工具行：搜索 + 排序 + 视图切换 + 「选择」批量开关 */}
        <div className="xy-aw-toolbar xy-prof-toolbar">
          {st.railCollapsed && (
            <button
              type="button"
              className="xy-aw-icon-btn hidden lg:inline-flex"
              aria-label="展开左侧目录"
              title="展开左侧目录"
              onClick={st.handleToggleRail}
            >
              <PanelLeftOpen size={15} aria-hidden="true" />
            </button>
          )}

          <SearchField
            size="sm"
            wrapperClassName="flex-1 min-w-[180px]"
            aria-label="搜索生辰档案"
            clearLabel="清除搜索"
            placeholder="搜索姓名、八字、城市或备注…"
            value={st.search}
            onValueChange={st.setSearch}
          />

          <div className="xy-aw-toolbar-controls xy-prof-toolbar-controls">
            {/* 桌面端排序分段 */}
            <div className="xy-aw-view-toggle xy-aw-sort-pills hidden md:inline-flex" role="group" aria-label="生辰档案排序">
              {(Object.keys(SORT_LABELS) as ProfileSortKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`xy-aw-sort-pill ${st.sortBy === key ? "is-active" : ""}`}
                  aria-pressed={st.sortBy === key}
                  onClick={() => st.handleSortChange(key)}
                >
                  {SORT_LABELS[key]}
                </button>
              ))}
            </div>

            {/* 移动端轻量排序菜单 */}
            <div className="md:hidden">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <ShadcnButton variant="outline" size="xs" type="button" aria-label="选择排序方式">
                      <ArrowUpDown size={12} aria-hidden="true" />
                      <span>{SORT_LABELS[st.sortBy]}</span>
                    </ShadcnButton>
                  }
                />
                <DropdownMenuContent>
                  {(Object.keys(SORT_LABELS) as ProfileSortKey[]).map((key) => (
                    <DropdownMenuItem key={key} onClick={() => st.handleSortChange(key)}>
                      <span className="flex-1">{SORT_LABELS[key]}</span>
                      {st.sortBy === key && <Check size={14} className="text-xy-accent" aria-hidden="true" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            {/* iOS 批量「选择 / 完成」按钮 */}
            <ShadcnButton
              variant={selectMode ? "secondary" : "outline"}
              size="xs"
              type="button"
              aria-pressed={selectMode}
              onClick={toggleSelectMode}
            >
              {selectMode ? <X size={12} aria-hidden="true" /> : <CheckSquare size={12} aria-hidden="true" />}
              <span>{selectMode ? "完成" : "选择"}</span>
            </ShadcnButton>

            {/* 桌面端卡片 / 表格视图切换 */}
            <div className="xy-aw-view-toggle hidden sm:inline-flex" role="group" aria-label="视图切换">
              <button
                type="button"
                className={`xy-aw-view-btn ${st.viewMode === "card" ? "is-active" : ""}`}
                aria-label="卡片视图"
                aria-pressed={st.viewMode === "card"}
                title="卡片视图"
                onClick={() => st.handleViewChange("card")}
              >
                <LayoutGrid size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`xy-aw-view-btn ${st.viewMode === "table" ? "is-active" : ""}`}
                aria-label="紧凑表格视图"
                aria-pressed={st.viewMode === "table"}
                title="紧凑表格视图"
                onClick={() => st.handleViewChange("table")}
              >
                <List size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <ProfileMobileCategoryControls
          {...st.categoryControlProps}
          mobileCatManagerOpen={st.mobileCatManagerOpen}
          onToggleMobileCatManager={() => st.setMobileCatManagerOpen((open) => !open)}
          onCloseMobileCatManager={() => st.setMobileCatManagerOpen(false)}
        />

        <UpcomingBirthStrip
          profiles={profiles}
          onInspectPerson={setInspectedProfile}
          onAskSolarReturn={onAskProfile}
        />

        <div className="xy-aw-meta-strip">
          <span>
            共 <strong className="xy-telemetry-num">{st.visible.length}</strong> / {profiles.length} 份档案
            {st.category !== ALL_PROFILES ? ` · 分类：${st.category}` : ""}
            {st.quickFacet === "pinned" ? " · 仅已置顶" : st.quickFacet === "recent" ? " · 最近使用" : ""}
            {selectMode ? " · 点选 2 份档案即可一键合盘" : ""}
          </span>
          {(st.search || st.category !== ALL_PROFILES || st.quickFacet !== "all") && (
            <button type="button" className="xy-aw-clear-filters" onClick={st.resetFilters}>
              重置筛选
            </button>
          )}
        </div>

        {!profiles.length ? (
          <div className="xy-empty" role="status">
            <strong>还没有生辰档案</strong>
            <p>新建一份出生数据后，就可以用它起盘、对比合盘、保存到本地档案库，或继续追问。</p>
            <ShadcnButton variant="default" size="sm" type="button" onClick={onAdd}>
              <Plus size={14} aria-hidden="true" />
              <span>新建第一个档案</span>
            </ShadcnButton>
          </div>
        ) : !st.visible.length ? (
          <div className="xy-empty" role="status">
            <strong>未找到匹配的档案</strong>
            <p>尝试更换关键词，或清除分类与快捷视图筛选。</p>
            <ShadcnButton variant="outline" size="sm" type="button" onClick={st.resetFilters}>
              重置筛选条件
            </ShadcnButton>
          </div>
        ) : st.viewMode === "card" ? (
          <ProfileBirthCardGrid
            profiles={st.visible}
            totalCount={profiles.length}
            activeId={activeId}
            selectMode={selectMode}
            selectedIds={st.selectedIds}
            previewMap={st.previewMap}
            onToggleSelect={st.toggleSelect}
            onSelect={onSelect}
            onEdit={onEdit}
            onDuplicate={onDuplicate}
            onTogglePin={onTogglePin}
            onUseForChart={onUseForChart}
            onCompareWithActive={
              onCompareProfiles && activeProfileObj
                ? (target) => onCompareProfiles(activeProfileObj, target)
                : undefined
            }
            onAskProfile={onAskProfile}
            onInspectPerson={setInspectedProfile}
            onRequestDelete={(p) => st.setConfirmId(p.id)}
          />
        ) : (
          <ProfileBirthTableView
            profiles={st.visible}
            totalCount={profiles.length}
            activeId={activeId}
            selectedIds={st.selectedIds}
            previewMap={st.previewMap}
            onToggleSelect={st.toggleSelect}
            onEdit={onEdit}
            onDuplicate={onDuplicate}
            onTogglePin={onTogglePin}
            onUseForChart={onUseForChart}
            onAskProfile={onAskProfile}
            onRequestDelete={(p) => st.setConfirmId(p.id)}
          />
        )}

        {(selectMode || st.selectedProfiles.length > 0) && (
          <div className="xy-aw-batch-bar xy-prof-batch-bar xy-ios-glass-panel" role="region" aria-label="已选档案快捷操作">
            <span className="xy-aw-batch-count">
              已选 <strong className="xy-telemetry-num">{st.selectedProfiles.length}</strong> 份档案
            </span>
            <div className="xy-aw-batch-actions">
              {st.selectedProfiles.length === 2 && onCompareProfiles ? (
                <ShadcnButton
                  variant="default"
                  size="sm"
                  type="button"
                  onClick={() => {
                    onCompareProfiles(st.selectedProfiles[0], st.selectedProfiles[1]);
                    st.setSelectedIds([]);
                    setSelectMode(false);
                  }}
                >
                  <Sparkles size={13} aria-hidden="true" />
                  <span>
                    一键双人合盘（{st.selectedProfiles[0].name} × {st.selectedProfiles[1].name}）
                  </span>
                </ShadcnButton>
              ) : (
                <span className="text-xs text-xy-text-muted">勾选恰好 2 份档案即可一键双人合盘</span>
              )}
              {st.selectedProfiles.length > 0 && (
                <ShadcnButton variant="outline" size="sm" type="button" onClick={st.handleExportAll}>
                  <Download size={13} aria-hidden="true" />
                  <span>导出选中</span>
                </ShadcnButton>
              )}
              <ShadcnButton
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => {
                  st.setSelectedIds([]);
                  setSelectMode(false);
                }}
              >
                完成
              </ShadcnButton>
            </div>
          </div>
        )}

        {onOpenSages ? (
          <div className="xy-holographic-slot mt-4">
            <div
              className="xy-profile-card xy-profile-nudge xy-holographic-card"
              role="complementary"
              aria-label="先贤案例库引导"
            >
              <HolographicLayers />
              <div className="xy-profile-nudge-copy">
                <strong>想对照经典格局研习？</strong>
                <span>前往「先贤案例」浏览古籍名盘与近现代星盘示例，一键导入你的关系册。</span>
              </div>
              <ShadcnButton variant="outline" size="sm" type="button" onClick={onOpenSages}>
                浏览先贤案例
              </ShadcnButton>
            </div>
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="删除生辰档案"
        description={deleteTarget ? `确认删除生辰档案「${deleteTarget.name}」吗？删除后无法撤销。` : ""}
        confirmLabel="确认删除"
        cancelLabel="取消"
        destructive
        onCancel={() => st.setConfirmId(null)}
        onConfirm={() => {
          if (deleteTarget) st.deleteConfirmedProfile(deleteTarget);
        }}
      />

      <ProfilePersonDrawer
        profile={inspectedProfile}
        preview={inspectedProfile ? st.previewMap.get(inspectedProfile.id) : undefined}
        isActive={inspectedProfile?.id === activeId}
        onClose={() => setInspectedProfile(null)}
        onEdit={onEdit}
        onUseForChart={onUseForChart}
        onCompareWithActive={
          onCompareProfiles && activeProfileObj
            ? (target) => onCompareProfiles(activeProfileObj, target)
            : undefined
        }
        onAskProfile={onAskProfile}
        onOpenSavedChart={onOpenSavedChart}
      />
    </section>
  );
}
