import { getRealmForModule, TECHNIQUE_METADATA } from "../domainRegistry";
import type { ModuleDefinition } from "../types";
import { TECHNIQUE_MENU, type MenuGroup, type TechniqueMenuItem } from "./techniqueMenu";

export const TECHNIQUE_DIRECTORY_GROUPS = [
  { id: "命", icon: "star", label: "命盘与推运" },
  { id: "卜", icon: "compass", label: "易与三式" },
  { id: "工具", icon: "settings", label: "工具工作台" },
] as const;

export const SMALL_TOOLS_DIRECTORY_ID = "smalltools";

const DIRECTORY_MENUS: readonly TechniqueMenuItem[] = [
  ...TECHNIQUE_MENU,
  { id: SMALL_TOOLS_DIRECTORY_ID, label: "小工具", group: "工具", icon: "grid", keywords: "小工具", entryHint: "打开小工具面板" },
];

export interface TechniqueDirectoryEntry {
  id: string;
  kind: string;
  label: string;
  group: MenuGroup;
  description?: string;
  keywords: string;
  menu?: TechniqueMenuItem;
}

const DIRECTORY_LABELS: Record<string, string> = {
  mingother: "其他命理",
  cnyibu: "其他易卜",
};

const MENU_KINDS = new Set(DIRECTORY_MENUS.flatMap(menu => [
  menu.kind ?? menu.id,
  ...(menu.subtabs ?? []).flatMap(tab => tab.kind ?? []),
]));
// The calendar workbench has a direct link to the same lunar calendar view.
MENU_KINDS.add("nongli");

function groupForKind(kind: string): MenuGroup {
  const realm = getRealmForModule(kind);
  if (realm === "oracle") return "卜";
  return realm === "cosmos" ? "工具" : "命";
}

function moduleSearchTerms(kind: string, module: ModuleDefinition | undefined) {
  const metadata = TECHNIQUE_METADATA[kind];
  return [module?.label, module?.description, metadata?.tag, metadata?.subTitle, metadata?.keywords]
    .filter(Boolean).join(" ");
}

/** A workbench owns its child entries. Engine-only calculations retain their own entry. */
export function techniqueDirectory(modules: readonly ModuleDefinition[]): TechniqueDirectoryEntry[] {
  const byKind = new Map(modules.map(module => [module.kind, module]));
  const workbenches = DIRECTORY_MENUS.map(menu => {
    const kind = menu.kind ?? menu.id;
    const module = byKind.get(kind);
    // Module metadata describes a child only when it owns a distinct kind.
    const tabs = menu.subtabs?.map((tab, index, siblings) => {
      if (!tab.kind || siblings.some((sibling, other) => other !== index && sibling.kind === tab.kind)) return tab;
      const terms = moduleSearchTerms(tab.kind, byKind.get(tab.kind));
      return terms ? { ...tab, searchAliases: [tab.searchAliases, terms].filter(Boolean).join(" ") } : tab;
    });
    const label = DIRECTORY_LABELS[menu.id] ?? menu.label;
    return {
      id: menu.id, kind, label, group: menu.group, menu: tabs ? { ...menu, subtabs: tabs } : menu,
      description: tabs?.length
        ? `${tabs.length} 个子技法`
        : menu.entryHint ?? module?.description,
      keywords: `${menu.keywords ?? ""} ${moduleSearchTerms(kind, module)}`,
    } satisfies TechniqueDirectoryEntry;
  });
  const independent = [...byKind.values()].filter(module => !MENU_KINDS.has(module.kind)).map(module => {
    const { kind, label, description } = module;
    return {
      id: `kind:${kind}`, kind, label: kind === "composite" ? "组合盘（独立计算）" : label,
      description, group: groupForKind(kind),
      keywords: moduleSearchTerms(kind, module),
    } satisfies TechniqueDirectoryEntry;
  });
  return [...workbenches, ...independent];
}
