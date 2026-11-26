/**
 * 「27 条菜单够不着的契约 kind」登记表（E5 IA 收敛）。
 *
 * 导航真值只有一套：design/techniqueMenu.ts 的 30 条一级菜单 → 子页签 → kind；
 * 页内子页签条、⌘K 技法选择器、底部导航都走这一套解析（workbench.ts）。
 * 契约 40 kind（rust/horosa-contract/src/lib.rs:257-303 CATALOG）中有 13 个没有
 * 菜单主页，它们不是「没入口」，而是从另外两个入口进入：
 *   - 星运板：directionConstants.ts:14-43 DIRECTION_TECHNIQUES 的 tab 内部选择，
 *     App 的 kind 状态里不出现这些 tab key（ingest 时按技法写照映射，
 *     见 aiTechniqueContext.ts:185 zodialrelease → zodiacalrelease）
 *   - kind 直选目录：COMPLETE_MODULE_DIRECTORY（完整模块目录）→ 移动端技法页
 *     MobileTechniquesPage → autoStartTechnique；桌面菜单不重复列这些 kind
 *
 * 这张表的作用不是导航，而是**给差集一个显式落点**：
 * tests/ia-convergence.test.ts 会实时算出「契约 kind − 菜单可达 kind」，与这里的
 * 集合逐项比对；新契约 kind 若既没有菜单主页也不登记在此，测试直接红，
 * 避免出现「契约有、菜单没有、也没人发现」的静默缺口。
 */
export interface KindEntryNote {
  /** 契约 CATALOG 里的 kind，逐字一致。 */
  kind: string;
  /** 真实入口（文件:行号 级别，写清楚不靠猜）。 */
  entry: string;
}

export const MENU_UNREACHABLE_KINDS: readonly KindEntryNote[] = [
  // 星运板：8 个推运技法都挂在星运模式里（directionConstants.ts:14-43）
  { kind: "secondary", entry: "星运板 progressions tab（directionConstants.ts:17）" },
  { kind: "profection", entry: "星运板 profection tab（directionConstants.ts:27）" },
  { kind: "solararc", entry: "星运板 solararc tab（directionConstants.ts:28）" },
  { kind: "solarreturn", entry: "星运板 solarreturn tab（directionConstants.ts:29）" },
  { kind: "lunarreturn", entry: "星运板 lunarreturn tab（directionConstants.ts:30）" },
  { kind: "planetaryarc", entry: "星运板 planetaryarc tab（directionConstants.ts:26）" },
  { kind: "zodiacalrelease", entry: "星运板 zodialrelease tab（directionConstants.ts:34）" },
  // 辅盘：菜单 auxchart 的子页以 variant 表达同一族技法（techniqueMenu.ts:60-73）
  { kind: "analysis", entry: "kind 直选目录（量化盘）；auxchart 子页是该族入口" },
  { kind: "harmonic", entry: "auxchart variant harmonics（techniqueMenu.ts:66）" },
  { kind: "draconic", entry: "auxchart variant draconic（techniqueMenu.ts:67）" },
  { kind: "relocation", entry: "auxchart variant relocation（techniqueMenu.ts:65）" },
  // 关系盘：合盘菜单的子页以 variant composite 表达复合盘
  { kind: "composite", entry: "relativechart variant composite（techniqueMenu.ts:83）" },
  // 黄历：免排盘快捷入口 + almanac cluster
  { kind: "nongli", entry: "黄历快捷入口（MobileDashboardPortal.tsx:282、514）" },
];

/** 纯字符串集合，方便测试做对称差。 */
export const MENU_UNREACHABLE_KIND_SET: ReadonlySet<string> = new Set(
  MENU_UNREACHABLE_KINDS.map((note) => note.kind),
);
