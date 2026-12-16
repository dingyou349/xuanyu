import { describe, expect, it } from "vitest";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import {
  baseModules,
  CLIENT_STANDALONE_MODULES,
  DEFAULT_SHORTCUT_KINDS,
} from "../src/components/module-form/moduleConstants";
import {
  CAPABILITY_KINDS,
  MODULE_BY_KIND,
  MODULE_REGISTRY,
  REGISTERED_MODULE_KINDS,
  REGISTRY_DIAGNOSTICS,
  getModuleDefinition,
} from "../src/components/module-form/moduleRegistry";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";

/**
 * P1-3「kind 单一来源」闸门。
 *
 * 收敛之前 kind 在四张表里平行声明：completeModuleDirectory.ts（49）、
 * moduleConstants.ts（21）、design/techniqueMenu.ts（48）、
 * platform/nativeCapabilities.ts（70）。其中 xianqin / liureng-gods / taiyi /
 * auxiliary-gong12 / auxiliary-pithy / auxiliary-guasym 六个 kind 在目录与
 * moduleConstants 各写一份 ModuleDefinition，文案与 optionFields 已经漂移
 * （taiyi 的「命法性别」只在 moduleConstants 一侧存在）。
 *
 * 现在的约定：
 * - 模块条目只在 completeModuleDirectory.ts 声明一次，其余表按 kind 引用；
 * - kind 能力只在 nativeCapabilities.ts 声明一次（Rust 侧镜像另有校验）；
 * - 菜单/快捷入口/独立模块只能引用已注册 kind。
 * 本测试把上述约定变成断言，任何一份手写副本回来都会失败。
 */
describe("模块注册表（kind 单一来源）", () => {
  it("注册表按 kind 去重，索引与列表一致", () => {
    expect(new Set(REGISTERED_MODULE_KINDS).size).toBe(REGISTERED_MODULE_KINDS.length);
    expect(MODULE_REGISTRY.map((module) => module.kind)).toEqual(REGISTERED_MODULE_KINDS);
    for (const kind of REGISTERED_MODULE_KINDS) {
      expect(MODULE_BY_KIND.get(kind)?.kind).toBe(kind);
      expect(getModuleDefinition(kind)?.label.length).toBeGreaterThan(0);
    }
  });

  it("同一 kind 不再有两份内容不同的声明", () => {
    expect(REGISTRY_DIAGNOSTICS.conflictingDeclarations).toEqual([]);
  });

  it("共享 kind 直接引用目录条目（不是复制一份对象）", () => {
    const shared = [
      "xianqin",
      "liureng-gods",
      "taiyi",
      "auxiliary-gong12",
      "auxiliary-pithy",
      "auxiliary-guasym",
    ];
    for (const kind of shared) {
      const directoryEntry = COMPLETE_MODULE_DIRECTORY.find((module) => module.kind === kind);
      const standaloneEntry = CLIENT_STANDALONE_MODULES.find((module) => module.kind === kind);
      expect(directoryEntry, `${kind} 必须在完整目录里声明`).toBeTruthy();
      expect(standaloneEntry, `${kind} 必须仍可作为独立模块进入`).toBe(directoryEntry);
    }
  });

  it("基础排盘三件套复用目录条目", () => {
    for (const module of baseModules) {
      expect(COMPLETE_MODULE_DIRECTORY).toContain(module);
    }
    expect(baseModules.map((module) => module.kind)).toEqual(["astrology", "bazi", "ziwei"]);
  });

  it("目录与独立模块都登记在能力表里（没有凭空捏造的 kind）", () => {
    expect(REGISTRY_DIAGNOSTICS.kindsOutsideCapabilities).toEqual([]);
  });

  it("能力表比目录多出的 kind 是已知缺口，不是漂移", () => {
    // 这些 kind 有原生能力/面板，但还没有模块目录条目（缺入口）。清单变化时
    // 必须显式更新这里，避免新增能力却悄悄没有入口。
    expect([...REGISTRY_DIAGNOSTICS.kindsWithoutEntry].sort()).toEqual([
      "liuren",
      "liuyao",
      "natal",
      "pc-astro-natal",
      "qizheng",
      "zhengguan",
    ]);
  });

  it("30 个主菜单及其子页签的 kind 都能在注册表里解析", () => {
    const referenced = TECHNIQUE_MENU.flatMap((item) => [
      item.kind,
      ...(item.subtabs ?? []).map((tab) => tab.kind),
    ]).filter((kind): kind is string => typeof kind === "string");
    expect(referenced.length).toBeGreaterThan(0);
    const missing = referenced.filter((kind) => !MODULE_BY_KIND.has(kind));
    expect(missing).toEqual([]);
  });

  it("快捷入口 kind 均已注册", () => {
    const missing = DEFAULT_SHORTCUT_KINDS.filter((kind) => !MODULE_BY_KIND.has(kind));
    expect(missing).toEqual([]);
  });

  it("能力真值表只由 nativeCapabilities 提供（本测试即校验源）", () => {
    expect(CAPABILITY_KINDS.length).toBeGreaterThanOrEqual(REGISTERED_MODULE_KINDS.length);
    expect(new Set(CAPABILITY_KINDS).size).toBe(CAPABILITY_KINDS.length);
  });
});
