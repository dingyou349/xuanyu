import type { ModuleDefinition } from "../../types";
import { KIND_CAPABILITIES } from "../../platform/nativeCapabilities";
import { COMPLETE_MODULE_DIRECTORY } from "./completeModuleDirectory";
import { baseModules, CLIENT_STANDALONE_MODULES } from "./moduleConstants";

/**
 * 模块注册表 —— 前端「kind → 模块条目」的唯一访问入口。
 *
 * 单一来源约定（P1-3 收敛后）：
 * 1. **模块条目**（label / group / description / coverage / coverageNote /
 *    optionFields）只在 `completeModuleDirectory.ts` 声明一次；
 *    `moduleConstants.ts` 的 `baseModules` / `CLIENT_STANDALONE_MODULES`
 *    与 `design/techniqueMenu.ts` 的 `kind` 都只是引用或视图。
 * 2. **kind 能力**（是否可离线、是否走原生面板、覆盖度收口）只在
 *    `platform/nativeCapabilities.ts` 的 `KIND_CAPABILITIES` 声明一次，
 *    并由 web/tests/native-capability-consistency.test.ts 与 Rust 侧
 *    （web/src-tauri/src/lib.rs 的 KIND_CAPABILITIES）做镜像校验。
 *
 * 本文件不新增任何字面量声明：它把上面两处装配成按 kind 去重的索引，并把
 * 「同一 kind 被两个数组各声明一份」「登记了 kind 却没有能力记录」这类漂移
 * 变成可在测试里断言的数据（`REGISTRY_DIAGNOSTICS`），而不是靠人工 review。
 */
function buildRegistry(sources: readonly ModuleDefinition[]): ModuleDefinition[] {
  const byKind = new Map<string, ModuleDefinition>();
  for (const module of sources) {
    if (!byKind.has(module.kind)) byKind.set(module.kind, module);
  }
  return [...byKind.values()];
}

/** 全部已注册模块条目（目录优先，其余来源补缺）。 */
export const MODULE_REGISTRY: readonly ModuleDefinition[] = buildRegistry([
  ...COMPLETE_MODULE_DIRECTORY,
  ...CLIENT_STANDALONE_MODULES,
  ...baseModules,
]);

/** kind → 模块条目索引。 */
export const MODULE_BY_KIND: ReadonlyMap<string, ModuleDefinition> = new Map(
  MODULE_REGISTRY.map((module) => [module.kind, module] as const),
);

/** 已注册的全部 kind（用于菜单/快捷入口/目录的一致性断言）。 */
export const REGISTERED_MODULE_KINDS: readonly string[] = MODULE_REGISTRY.map((module) => module.kind);

/** nativeCapabilities 登记的全部 kind（能力真值表）。 */
export const CAPABILITY_KINDS: readonly string[] = KIND_CAPABILITIES.map((capability) => capability.kind);

export function getModuleDefinition(kind: string): ModuleDefinition | undefined {
  return MODULE_BY_KIND.get(kind);
}

export interface RegistryDiagnostics {
  /** 在 capability 表里但没有任何模块条目的 kind（有面板却没有入口）。 */
  kindsWithoutEntry: string[];
  /** 有模块条目但 capability 表未登记的 kind（登记漂移）。 */
  kindsOutsideCapabilities: string[];
  /** 同一 kind 在两个来源各声明一份、且内容不一致（文案/字段已漂移）。 */
  conflictingDeclarations: string[];
}

function fingerprint(module: ModuleDefinition): string {
  return JSON.stringify([
    module.label,
    module.group,
    module.description,
    module.coverage,
    module.coverageNote ?? "",
    (module.optionFields ?? []).map((field) => field.key),
  ]);
}

function collectConflicts(): string[] {
  const seen = new Map<string, string>();
  const conflicts = new Set<string>();
  for (const module of [...COMPLETE_MODULE_DIRECTORY, ...CLIENT_STANDALONE_MODULES, ...baseModules]) {
    const print = fingerprint(module);
    const previous = seen.get(module.kind);
    if (previous === undefined) seen.set(module.kind, print);
    else if (previous !== print) conflicts.add(module.kind);
  }
  return [...conflicts];
}

const capabilitySet = new Set(CAPABILITY_KINDS);

export const REGISTRY_DIAGNOSTICS: RegistryDiagnostics = {
  kindsWithoutEntry: CAPABILITY_KINDS.filter((kind) => !MODULE_BY_KIND.has(kind)),
  kindsOutsideCapabilities: REGISTERED_MODULE_KINDS.filter((kind) => !capabilitySet.has(kind)),
  conflictingDeclarations: collectConflicts(),
};
