import { materialSignature, materialStorageMatches } from "./aiMaterialFileImport";
import {
  AI_WORKSPACE_LIMITS,
  AI_WORKSPACE_STORAGE_KEYS,
  type AiLocalMaterial,
  type AiMaterialFolder,
} from "./aiWorkspaceStore";

export const UNFILED = "__unfiled";

export interface MaterialDraft {
  id?: string;
  name: string;
  content: string;
  folderId: string;
}

export interface DuplicatePlan {
  remove: AiLocalMaterial[];
  protectedCount: number;
  fingerprint: string;
}

export interface MaterialGroup {
  key: string;
  title: string;
  items: AiLocalMaterial[];
}

/** Fail closed if saved combinations cannot be read: their references must not be broken. */
export function referencedMaterialIds(): Set<string> | null {
  try {
    const raw = window.localStorage.getItem(AI_WORKSPACE_STORAGE_KEYS.bundles);
    if (raw === null) return new Set();
    const bundles: unknown = JSON.parse(raw);
    if (!Array.isArray(bundles)) return null;
    const ids = new Set<string>();
    for (const bundle of bundles) {
      if (
        !bundle ||
        typeof bundle !== "object" ||
        !("materialIds" in bundle) ||
        !Array.isArray(bundle.materialIds) ||
        !bundle.materialIds.every((id: unknown) => typeof id === "string")
      ) {
        return null;
      }
      for (const id of bundle.materialIds) ids.add(id);
    }
    return ids;
  } catch {
    return null;
  }
}

export function planDuplicates(materials: AiLocalMaterial[]): DuplicatePlan | null {
  if (!materialStorageMatches(materials)) return null;
  const referenced = referencedMaterialIds();
  if (!referenced) return null;
  const seen = new Set<string>();
  const remove: AiLocalMaterial[] = [];
  let protectedCount = 0;
  const ordered = materials.toSorted(
    (a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt || a.id.localeCompare(b.id),
  );
  for (const material of ordered) {
    if (!material.content) continue;
    if (!seen.has(material.content)) {
      seen.add(material.content);
    } else if (referenced.has(material.id)) {
      protectedCount += 1;
    } else {
      remove.push(material);
    }
  }
  return {
    remove,
    protectedCount,
    fingerprint: JSON.stringify([materialSignature(materials), [...referenced].sort()]),
  };
}

export function filterAndSortMaterials(
  materials: readonly AiLocalMaterial[],
  folderFilter: string,
  keyword: string,
  sortBy: "updated" | "name" | "size",
): AiLocalMaterial[] {
  const query = keyword.trim().toLowerCase();
  return materials
    .filter((material) => {
      if (folderFilter === "all") {
        // keep all
      } else if (folderFilter === UNFILED) {
        if (material.folderId) return false;
      } else if (material.folderId !== folderFilter) {
        return false;
      }
      if (!query) return true;
      return (
        material.name.toLowerCase().includes(query) ||
        material.content.toLowerCase().includes(query)
      );
    })
    .toSorted((a, b) => {
      if (sortBy === "name") {
        return a.name.localeCompare(b.name, "zh-CN", { numeric: true }) || b.updatedAt - a.updatedAt;
      }
      if (sortBy === "size") return b.content.length - a.content.length || b.updatedAt - a.updatedAt;
      return b.updatedAt - a.updatedAt;
    });
}

export function groupMaterialsByFolder(
  visible: readonly AiLocalMaterial[],
  folders: readonly AiMaterialFolder[],
  folderLookup: ReadonlyMap<string, string>,
  folderFilter: string,
): MaterialGroup[] {
  if (folderFilter === "all") return visible.length ? [{ key: "all", title: "", items: [...visible] }] : [];
  const map = new Map<string, AiLocalMaterial[]>();
  visible.forEach((material) => {
    const key = material.folderId && folderLookup.has(material.folderId) ? material.folderId : UNFILED;
    const list = map.get(key) || [];
    list.push(material);
    map.set(key, list);
  });
  const orderedKeys = [
    ...folders.map((folder) => folder.id).filter((id) => map.has(id)),
    ...(map.has(UNFILED) ? [UNFILED] : []),
  ];
  return orderedKeys.map((key) => ({
    key,
    title: key === UNFILED ? "未分组" : folderLookup.get(key) || "未分组",
    items: map.get(key) || [],
  }));
}

export function validateMaterialDraft(
  draft: MaterialDraft,
  materials: readonly AiLocalMaterial[],
): string | null {
  const name = draft.name.trim();
  const content = draft.content.trim();
  if (!name) return "资料名称不能为空";
  if (!content) return "资料正文不能为空";
  if (name.length > AI_WORKSPACE_LIMITS.maxMaterialNameChars) {
    return `资料名称不能超过 ${AI_WORKSPACE_LIMITS.maxMaterialNameChars} 字`;
  }
  if (content.length > AI_WORKSPACE_LIMITS.maxMaterialChars) {
    return `资料正文不能超过 ${AI_WORKSPACE_LIMITS.maxMaterialChars} 字`;
  }
  const otherTotalChars = materials
    .filter((material) => material.id !== draft.id)
    .reduce((sum, material) => sum + material.content.length, 0);
  if (otherTotalChars + content.length > AI_WORKSPACE_LIMITS.maxTotalMaterialChars) {
    return `本机资料总字数不能超过 ${AI_WORKSPACE_LIMITS.maxTotalMaterialChars} 字，请删除或精简部分资料`;
  }
  if (!draft.id && materials.length >= AI_WORKSPACE_LIMITS.maxMaterials) {
    return `最多保存 ${AI_WORKSPACE_LIMITS.maxMaterials} 份本机资料`;
  }
  return null;
}
