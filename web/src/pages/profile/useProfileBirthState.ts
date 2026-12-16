import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  readArchiveWorkspacePrefs,
  writeArchiveWorkspacePrefs,
  type ProfileSortKey,
  type WorkspaceViewMode,
} from "../../archive/archiveWorkspacePrefs";
import { computeProfileAstroPreview } from "../../profile/profileAstroPreview";
import { ALL_PROFILES, UNCATEGORIZED_PROFILES, profileCategories } from "../../profile/ProfileBrowseControls";
import {
  PROFILE_CATEGORIES_CHANGED_EVENT,
  addProfileCategory,
  isDefaultProfileCategories,
  moveProfileCategory,
  readProfileCategories,
  removeProfileCategory,
  renameProfileCategory,
  resetProfileCategories,
} from "../../profile/profileCategoryStore";
import {
  clearProfilesCategory,
  exportProfilesBackup,
  importProfilesBackup,
  renameProfilesCategory,
  type UserProfile,
} from "../../profile/profileManager";
import type { ProfileCategoryControlProps, QuickFacet } from "./ProfileCategoryControls";

function compareProfiles(a: UserProfile, b: UserProfile, activeId: string, sort: ProfileSortKey): number {
  if (sort === "pinned") {
    if (a.id === activeId && b.id !== activeId) return -1;
    if (b.id === activeId && a.id !== activeId) return 1;
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    const recentDiff = (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0);
    if (recentDiff !== 0) return recentDiff;
    return (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
  }
  if (sort === "recent") {
    const diff = (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0);
    if (diff !== 0) return diff;
    return (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
  }
  if (sort === "updated") {
    return (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
  }
  return a.name.localeCompare(b.name, "zh-Hans-CN");
}

function downloadJson(filename: string, payload: string) {
  const blob = new Blob([payload], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function useProfileBirthState({
  profiles,
  activeId,
  onDelete,
  notice,
}: {
  profiles: UserProfile[];
  activeId: string;
  onDelete: (profile: UserProfile) => void;
  notice?: (message: string) => void;
}) {
  const initialPrefs = useMemo(readArchiveWorkspacePrefs, []);
  const [search, setSearch] = useState("");
  const [quickFacet, setQuickFacet] = useState<QuickFacet>("all");
  const [category, setCategory] = useState(ALL_PROFILES);
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>(initialPrefs.profileView);
  const [sortBy, setSortBy] = useState<ProfileSortKey>(initialPrefs.profileSort);
  const [railCollapsed, setRailCollapsed] = useState<boolean>(initialPrefs.railCollapsed);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  const [storedCategories, setStoredCategories] = useState<string[]>(readProfileCategories);
  const [newCategoryDraft, setNewCategoryDraft] = useState("");
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmDeleteCategory, setConfirmDeleteCategory] = useState<string | null>(null);
  const [mobileCatManagerOpen, setMobileCatManagerOpen] = useState(false);
  const [catBusy, setCatBusy] = useState(false);

  useEffect(() => {
    const syncCategories = () => setStoredCategories(readProfileCategories());
    window.addEventListener(PROFILE_CATEGORIES_CHANGED_EVENT, syncCategories);
    window.addEventListener("storage", syncCategories);
    return () => {
      window.removeEventListener(PROFILE_CATEGORIES_CHANGED_EVENT, syncCategories);
      window.removeEventListener("storage", syncCategories);
    };
  }, []);

  const categories = useMemo(
    () => profileCategories(profiles),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profiles, storedCategories],
  );
  const isDefaultCats = useMemo(() => isDefaultProfileCategories(storedCategories), [storedCategories]);
  const pinnedCount = useMemo(() => profiles.filter((p) => p.pinned).length, [profiles]);
  const recentCount = useMemo(() => profiles.filter((p) => Boolean(p.lastUsedAt)).length, [profiles]);
  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of profiles) {
      const cat = p.category || UNCATEGORIZED_PROFILES;
      map.set(cat, (map.get(cat) ?? 0) + 1);
    }
    return map;
  }, [profiles]);
  const uncategorizedCount = categoryCounts.get(UNCATEGORIZED_PROFILES) ?? 0;

  const previewMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeProfileAstroPreview>>();
    for (const p of profiles) {
      map.set(
        p.id,
        computeProfileAstroPreview({
          date: p.date,
          time: p.time,
          longitude: p.longitude,
          zone: p.zone,
          isDst: p.isDst,
        }),
      );
    }
    return map;
  }, [profiles]);

  const visible = useMemo(() => {
    const terms = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const matches = profiles.filter((p) => {
      if (quickFacet === "pinned" && !p.pinned) return false;
      if (quickFacet === "recent" && !p.lastUsedAt) return false;
      if (category !== ALL_PROFILES && (p.category || UNCATEGORIZED_PROFILES) !== category) return false;
      if (terms.length > 0) {
        const preview = previewMap.get(p.id);
        const hay = [
          p.name,
          p.cityName,
          p.date,
          p.time,
          p.category,
          p.notes,
          preview?.baziLine,
          preview?.zodiac,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
    return matches.toSorted((a, b) => compareProfiles(a, b, activeId, sortBy));
  }, [profiles, quickFacet, category, search, previewMap, activeId, sortBy]);

  const selectedProfiles = useMemo(
    () => selectedIds.map((id) => profiles.find((p) => p.id === id)).filter((p): p is UserProfile => Boolean(p)),
    [selectedIds, profiles],
  );

  const toggleSelect = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));

  const handleViewChange = (next: WorkspaceViewMode) => {
    setViewMode(next);
    writeArchiveWorkspacePrefs({ profileView: next });
  };

  const handleSortChange = (next: ProfileSortKey) => {
    setSortBy(next);
    writeArchiveWorkspacePrefs({ profileSort: next });
  };

  const handleToggleRail = () => {
    const next = !railCollapsed;
    setRailCollapsed(next);
    writeArchiveWorkspacePrefs({ railCollapsed: next });
  };

  const handleExportAll = () => {
    const json = exportProfilesBackup(selectedProfiles.length > 0 ? selectedProfiles : undefined);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJson(`xuanyu-profiles-${stamp}.json`, json);
    notice?.(
      selectedProfiles.length > 0
        ? `已导出选中的 ${selectedProfiles.length} 份生辰档案`
        : `已导出全部 ${profiles.length} 份生辰档案备份`,
    );
  };

  const handleAddCategory = () => {
    const res = addProfileCategory(newCategoryDraft);
    if (!res.ok) {
      notice?.(res.error);
      return;
    }
    setStoredCategories(res.categories);
    setNewCategoryDraft("");
    notice?.(`已新增分类「${res.name}」`);
  };

  const handleCommitRename = async (oldName: string) => {
    if (catBusy) return;
    const res = renameProfileCategory(oldName, renameDraft);
    if (!res.ok) {
      notice?.(res.error);
      return;
    }
    setEditingCategory(null);
    setRenameDraft("");
    setStoredCategories(res.categories);
    if (oldName === res.name) return;
    setCatBusy(true);
    try {
      const updated = await renameProfilesCategory(oldName, res.name);
      if (category === oldName) setCategory(res.name);
      const verb = res.merged ? `已将「${oldName}」合并至「${res.name}」` : `已重命名分类为「${res.name}」`;
      notice?.(updated > 0 ? `${verb}（同步 ${updated} 份档案）` : verb);
    } catch (error) {
      notice?.(error instanceof Error ? error.message : String(error));
    } finally {
      setCatBusy(false);
    }
  };

  const handleConfirmDeleteCategory = async (cat: string) => {
    if (catBusy) return;
    setCatBusy(true);
    setConfirmDeleteCategory(null);
    try {
      const cleared = await clearProfilesCategory(cat);
      setStoredCategories(removeProfileCategory(cat));
      if (category === cat) setCategory(ALL_PROFILES);
      notice?.(
        cleared > 0
          ? `已删除分类「${cat}」，原所属 ${cleared} 份档案已移至「未分类」`
          : `已删除分类「${cat}」`,
      );
    } catch (error) {
      notice?.(error instanceof Error ? error.message : String(error));
    } finally {
      setCatBusy(false);
    }
  };

  const handleRequestDeleteCategory = (cat: string) => {
    if ((categoryCounts.get(cat) ?? 0) > 0) {
      setEditingCategory(null);
      setConfirmDeleteCategory(confirmDeleteCategory === cat ? null : cat);
      return;
    }
    void handleConfirmDeleteCategory(cat);
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || importing) return;
    setImporting(true);
    try {
      const result = await importProfilesBackup(await file.text());
      notice?.(`已导入 ${result.imported} 份生辰档案${result.skipped ? `（跳过 ${result.skipped} 条无效项）` : ""}`);
    } catch (error) {
      notice?.(`导入失败：${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setImporting(false);
    }
  };

  const applyFacetFilter = (nextFacet: QuickFacet, nextCategory = ALL_PROFILES) => {
    setQuickFacet(nextFacet);
    setCategory(nextCategory);
  };

  const resetFilters = () => {
    setSearch("");
    applyFacetFilter("all", ALL_PROFILES);
  };

  const deleteConfirmedProfile = (target: UserProfile) => {
    onDelete(target);
    setConfirmId(null);
    setSelectedIds((prev) => prev.filter((id) => id !== target.id));
  };

  const categoryControlProps: ProfileCategoryControlProps = {
    totalProfiles: profiles.length,
    pinnedCount,
    recentCount,
    uncategorizedCount,
    quickFacet,
    category,
    categories,
    storedCategories,
    categoryCounts,
    isDefaultCats,
    newCategoryDraft,
    editingCategory,
    renameDraft,
    confirmDeleteCategory,
    catBusy,
    onApplyFacetFilter: applyFacetFilter,
    onNewCategoryDraftChange: setNewCategoryDraft,
    onAddCategory: handleAddCategory,
    onStartRename: (cat) => {
      setConfirmDeleteCategory(null);
      setEditingCategory(cat);
      setRenameDraft(cat);
    },
    onRenameDraftChange: setRenameDraft,
    onCommitRename: (cat) => void handleCommitRename(cat),
    onCancelRename: () => {
      setEditingCategory(null);
      setRenameDraft("");
    },
    onRequestDeleteCategory: handleRequestDeleteCategory,
    onConfirmDeleteCategory: (cat) => void handleConfirmDeleteCategory(cat),
    onCancelDeleteCategory: () => setConfirmDeleteCategory(null),
    onMoveCategory: (cat, dir) => setStoredCategories(moveProfileCategory(cat, dir)),
    onResetCategories: () => {
      setStoredCategories(resetProfileCategories());
      setEditingCategory(null);
      setConfirmDeleteCategory(null);
      notice?.("已恢复默认 6 项档案分类");
    },
  };

  return {
    search,
    setSearch,
    quickFacet,
    category,
    viewMode,
    sortBy,
    railCollapsed,
    confirmId,
    setConfirmId,
    selectedIds,
    setSelectedIds,
    importing,
    importInputRef,
    mobileCatManagerOpen,
    setMobileCatManagerOpen,
    previewMap,
    visible,
    selectedProfiles,
    categoryControlProps,
    toggleSelect,
    handleViewChange,
    handleSortChange,
    handleToggleRail,
    handleExportAll,
    handleImportFile,
    resetFilters,
    deleteConfirmedProfile,
  };
}
