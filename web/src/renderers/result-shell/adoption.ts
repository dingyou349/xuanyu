import type { ResultShellVariant } from "./ResultShell";

/**
 * 已迁移到 ResultShell 的 kind 清单（E12）。
 *
 * 用途：
 *  1. 文档 docs/parity/2026-10-23-result-shell-parity.md 的迁移数以此为唯一事实源；
 *  2. web/tests/result-shell-adoption.test.tsx 扫描源码逐条核对，删掉任何一条引用都会红
 *     （这就是"防回退"：迁移数下限只增不减）。
 *
 * 分类口径（与审计文档一致）：
 *  A = 全屏特判（ResultPanel 里整页替换），B = 统一顶舱（result-unified-deck），
 *  C = 面板自绘外壳（technique-sub-panel + sub-panel-banner），D = 组合/兜底面板（kinastro 主壳）。
 */

export type AdoptionCategory = "A" | "B" | "C" | "D";

export interface AdoptedKind {
  kind: string;
  category: AdoptionCategory;
  variant: ResultShellVariant;
  /** 证据文件（相对 web/src）。 */
  panel: string;
  /** 该 kind 自己的锚点，删掉面板/分支即失配。 */
  needle: string;
  /** ResultShell 调用点（与 panel 不同时单独给）。 */
  shell?: { file: string; needle: string };
}

const returnChartShell = {
  file: "ModuleResults.tsx",
  needle: "shelled(withPredictiveRadix(radix => <AstroSolarLunarReturnOriginalPanel type={type}",
};

export const ADOPTED_KINDS: AdoptedKind[] = [
  // A：ResultPanel 全屏特判（自绘 compact 顶栏）
  { kind: "qizhengkin", category: "A", variant: "fullscreen", panel: "ResultPanel.tsx", needle: 'chart.kind === "qizhengkin"', shell: { file: "ResultPanel.tsx", needle: 'variant="fullscreen"' } },
  { kind: "india", category: "A", variant: "fullscreen", panel: "ResultPanel.tsx", needle: 'chart.kind === "india"', shell: { file: "ResultPanel.tsx", needle: 'variant="fullscreen"' } },
  // B：统一顶舱（result-unified-deck）
  // 2026-10-26：deck 顶舱已从 ResultPanel 移除（标题/切换档案/保存/AI 导师卡等统一并入
  // 顶部工作台页头 TechniqueHeader），这三条不再经由 ResultShell，故不再登记 shell 证据；
  // 保留 panel+needle，仍能守住「该 kind 的渲染出口没被删」。
  { kind: "astrology", category: "B", variant: "deck", panel: "ResultPanel.tsx", needle: "<AstroResultStudio" },
  { kind: "bazi", category: "B", variant: "deck", panel: "ResultPanel.tsx", needle: "<BaZiResultSection" },
  { kind: "ziwei", category: "B", variant: "deck", panel: "ResultPanel.tsx", needle: "<ZiWeiStudio" },
  // C：面板自绘外壳（E13 迁移：渲染出口在 web/src/renderers/** 内，直接包 ResultShell）
  { kind: "taiyi", category: "C", variant: "board", panel: "renderers/taiyi/TaiYiNativeBoard.tsx", needle: "<ResultShell" },
  { kind: "liureng-gods", category: "C", variant: "board", panel: "renderers/liureng/LiuRenWorkbench.tsx", needle: "<ResultShell" },
  { kind: "calendar", category: "C", variant: "board", panel: "renderers/calendar/CalendarAlmanacBoard.tsx", needle: "<ResultShell" },
  { kind: "nongli", category: "C", variant: "board", panel: "renderers/calendar/CalendarAlmanacBoard.tsx", needle: "<ResultShell" },
  { kind: "jinkou", category: "C", variant: "board", panel: "renderers/JinKouBoard.tsx", needle: 'kind="jinkou"' },
  { kind: "lingqijing", category: "C", variant: "board", panel: "renderers/LingQiJingBoard.tsx", needle: 'kind="lingqijing"' },
  { kind: "wuzhao", category: "C", variant: "board", panel: "renderers/LiuYaoBoard.tsx", needle: 'kind="wuzhao"' },
  { kind: "taixuan", category: "C", variant: "board", panel: "renderers/mantic/ManticNativeSourcePanel.tsx", needle: "kind={kind}" },
  { kind: "jingjue", category: "C", variant: "board", panel: "renderers/mantic/ManticNativeSourcePanel.tsx", needle: "kind={kind}" },
  { kind: "shenyishu", category: "C", variant: "board", panel: "renderers/mantic/ManticNativeSourcePanel.tsx", needle: "kind={kind}" },
  { kind: "shaozi", category: "C", variant: "board", panel: "renderers/ShuSuanBoard.tsx", needle: "kind={chart.kind || activeSchool}" },
  { kind: "tieban", category: "C", variant: "board", panel: "renderers/ShuSuanBoard.tsx", needle: "kind={chart.kind || activeSchool}" },
  { kind: "fendjing", category: "C", variant: "board", panel: "renderers/ShuSuanBoard.tsx", needle: "kind={chart.kind || activeSchool}" },
  { kind: "beiji", category: "C", variant: "board", panel: "renderers/ShuSuanBoard.tsx", needle: "kind={chart.kind || activeSchool}" },
  { kind: "nanji", category: "C", variant: "board", panel: "renderers/ShuSuanBoard.tsx", needle: "kind={chart.kind || activeSchool}" },
  { kind: "chunzi", category: "C", variant: "board", panel: "renderers/ShuSuanBoard.tsx", needle: "kind={chart.kind || activeSchool}" },
  { kind: "xianqin", category: "C", variant: "board", panel: "renderers/xianqin/XianQinPanel.tsx", needle: 'kind="xianqin"' },
  { kind: "germany", category: "C", variant: "board", panel: "renderers/AuxiliaryChartBoard.tsx", needle: "kind={chart.kind}" },
  { kind: "composite", category: "C", variant: "board", panel: "renderers/AuxiliaryChartBoard.tsx", needle: "kind={chart.kind}" },
  { kind: "synastry", category: "C", variant: "board", panel: "renderers/SynastryBoard.tsx", needle: 'kind="synastry"' },
  // E14：清豁免批次。渲染出口在 web/src/**（panel 被 AstroResultStudio/AstroDirectBoard 复用，
  // 不能在面板内自带外壳，会嵌套两套面包屑）→ 统一在 ModuleResults 分发点包 ResultShell。
  { kind: "qimen", category: "C", variant: "board", panel: "renderers/QiMenNinePalaceBoard.tsx", needle: 'kind="qimen"' },
  { kind: "zodiacalrelease", category: "C", variant: "board", panel: "components/result/WesternTimeLordsPanel.tsx", needle: 'kind="zodiacalrelease"' },
  { kind: "secondary", category: "C", variant: "board", panel: "direction/AstroSwissOriginalPanels.tsx", needle: 'kind="secondary"' },
  { kind: "solararc", category: "C", variant: "board", panel: "ModuleResults.tsx", needle: "shelled(withPredictiveRadix(radix => <AstroTrueSolarArcTransitPanel ", shell: { file: "ModuleResults.tsx", needle: "module-direction-shell" } },
  { kind: "planetaryarc", category: "C", variant: "board", panel: "ModuleResults.tsx", needle: "shelled(withPredictiveRadix(radix => <AstroPlanetaryArcNativePanel ", shell: { file: "ModuleResults.tsx", needle: "module-direction-shell" } },
  { kind: "solarreturn", category: "C", variant: "board", panel: "ModuleResults.tsx", needle: 'chart.kind === "solarreturn" ? "solar" : "lunar"', shell: returnChartShell },
  { kind: "lunarreturn", category: "C", variant: "board", panel: "ModuleResults.tsx", needle: '|| chart.kind === "lunarreturn")', shell: returnChartShell },
  { kind: "profection", category: "C", variant: "board", panel: "ModuleResults.tsx", needle: "shelled(withPredictiveRadix(radix => <AstroProfectionOriginalPanel ", shell: { file: "ModuleResults.tsx", needle: "module-direction-shell" } },
  { kind: "harmonic", category: "C", variant: "board", panel: "ModuleResults.tsx", needle: 'initialMethod={chart.kind as "harmonic"', shell: { file: "ModuleResults.tsx", needle: "module-direction-shell" } },
  { kind: "draconic", category: "C", variant: "board", panel: "ModuleResults.tsx", needle: 'initialMethod={chart.kind as "harmonic"', shell: { file: "ModuleResults.tsx", needle: "module-direction-shell" } },
  { kind: "relocation", category: "C", variant: "board", panel: "ModuleResults.tsx", needle: 'initialMethod={chart.kind as "harmonic"', shell: { file: "ModuleResults.tsx", needle: "module-direction-shell" } },
  // D：组合/兜底面板
  { kind: "analysis", category: "D", variant: "board", panel: "renderers/astro/AstroAnalysisBoard.tsx", needle: 'rootClassName="horosa-kinastro-board"' },
  { kind: "wangji", category: "D", variant: "board", panel: "renderers/mundane/WangJiBoard.tsx", needle: '<ResultShell kind="wangji"' },
  { kind: "geomancy", category: "D", variant: "board", panel: "renderers/mantic/GeoMancyBoard.tsx", needle: '<ResultShell kind="geomancy"' },
];

/**
 * 未迁移（EXEMPT）清单：只保留语义上不该有结果外壳的例外（E14 后仅 chart3d）。
 * 每条必须给出 owner 与 reason；EXEMPT_MAX 是天花板，只许下调。
 * 40 = 39 已迁移 + 1 豁免（见 web/tests/result-shell-adoption.test.tsx 的契约覆盖断言）。
 */
export interface ExemptKind {
  kind: string;
  /** 迁移该 kind 必须改的文件（当前在 E13 写域之外）。 */
  owner: string;
  reason: string;
}

export const EXEMPT_KINDS: ExemptKind[] = [
  {
    kind: "chart3d",
    owner: "web/src/SpaceChart.tsx",
    reason:
      "chart3d 是独立 3D 画布页（SpaceChart.tsx:148 起整页 canvas + 视角工具栏），没有「结果面板」语义：无 banner、无标题栏、无结果段落，语义上不该套结果外壳；其余 39 kind 已全部迁移（E14）。",
  },
];

/** 豁免数天花板：只许下调（每下调一条 = 补迁移一个 kind）。 */
export const EXEMPT_MAX = 1;

/**
 * 「不交页级工具条」登记 —— E13 标准 2（`tests/result-shell-standards.test.tsx`）的**显式例外**。
 *
 * 标准 2 的本意是「迁移面板不得**自己造**复制/导出/重算按钮，要交 ResultShell.tools」；
 * 它的断言是 `源码里含 'tools={{'`，这是代理指标，区分不了「交统一工具条」与「根本不要工具条」。
 * 按产品决定，个别面板的复制/导出/重算入口已收进页头或面板内部，页级再放一条属重复 ——
 * 这类面板用 `tools={false}` 显式声明，并**在此登记理由**，不得静默省略。
 *
 * 登记纪律：每条必须有实质理由（≥8 字）；面板若已重新交工具条，必须从本表删除（防腐烂）。
 */
export const TOOLBAR_OPT_OUT_KINDS: Array<{ kind: string; reason: string }> = [
  { kind: "shaozi", reason: "数算共用工作台已将起盘放在设置栏和手机快捷栏，保存与导出由共享技法页头提供，结果区显式关闭重复工具条。" },
  { kind: "tieban", reason: "数算共用工作台已将起盘放在设置栏和手机快捷栏，保存与导出由共享技法页头提供，结果区显式关闭重复工具条。" },
  { kind: "fendjing", reason: "数算共用工作台已将起盘放在设置栏和手机快捷栏，保存与导出由共享技法页头提供，结果区显式关闭重复工具条。" },
  { kind: "beiji", reason: "数算共用工作台已将起盘放在设置栏和手机快捷栏，保存与导出由共享技法页头提供，结果区显式关闭重复工具条。" },
  { kind: "nanji", reason: "数算共用工作台已将起盘放在设置栏和手机快捷栏，保存与导出由共享技法页头提供，结果区显式关闭重复工具条。" },
  { kind: "chunzi", reason: "数算共用工作台已将起盘放在设置栏和手机快捷栏，保存与导出由共享技法页头提供，结果区显式关闭重复工具条。" },
  {
    kind: "qimen",
    reason:
      "遁甲结果页的页级工具条（复制结论/导出 TXT/重算）与页级标题行按用户要求移除（参考端两处都没有）：重算＝左栏「起盘」，导出全盘文字＝右栏「全盘原典文字」卡；标题在技法页头、盘头自带日期与四柱，属重复。见 docs/verification/2026-10-27-qimen-reference-parity.md §7.3。",
  },
];

/** 迁移数下限：只许上调（新增 kind 时同步加 ADOPTED_KINDS 并抬这个数）。 */
export const ADOPTED_MIN = 39;
/** 每个分类的下限。 */
export const CATEGORY_MIN = 2;

export const CATEGORIES: AdoptionCategory[] = ["A", "B", "C", "D"];

/**
 * 纯函数核对：files 的 key 为相对 web/src 的路径、value 为源码文本。
 * 返回问题列表（空数组 = 全部通过）。
 */
export function verifyAdoption(files: Record<string, string>, opts?: { contractKinds?: string[] }): string[] {
  const issues: string[] = [];
  if (ADOPTED_KINDS.length < ADOPTED_MIN) {
    issues.push(`迁移数 ${ADOPTED_KINDS.length} 低于下限 ${ADOPTED_MIN}`);
  }
  for (const category of CATEGORIES) {
    const count = ADOPTED_KINDS.filter((item) => item.category === category).length;
    if (count < CATEGORY_MIN) issues.push(`分类 ${category} 仅 ${count} 个，低于下限 ${CATEGORY_MIN}`);
  }
  if (EXEMPT_KINDS.length > EXEMPT_MAX) {
    issues.push(`豁免数 ${EXEMPT_KINDS.length} 超过天花板 ${EXEMPT_MAX}（只许下调）`);
  }
  const adoptedSet = new Set(ADOPTED_KINDS.map((item) => item.kind));
  const exemptSet = new Set<string>();
  for (const item of EXEMPT_KINDS) {
    if (exemptSet.has(item.kind)) issues.push(`kind ${item.kind} 在豁免清单里重复登记`);
    exemptSet.add(item.kind);
    if (adoptedSet.has(item.kind)) issues.push(`kind ${item.kind} 同时在已迁移与豁免清单里`);
    if (!item.owner.trim()) issues.push(`豁免 ${item.kind} 缺 owner（迁移要改的文件）`);
    if (item.reason.trim().length < 8) issues.push(`豁免 ${item.kind} 的理由太短，无法审计`);
  }
  if (opts?.contractKinds) {
    for (const kind of opts.contractKinds) {
      if (!adoptedSet.has(kind) && !exemptSet.has(kind)) issues.push(`契约 kind ${kind} 既没迁移也没登记豁免`);
    }
  }
  const seen = new Set<string>();
  for (const item of ADOPTED_KINDS) {
    if (seen.has(item.kind + "|" + item.panel)) issues.push(`kind ${item.kind} 在 ${item.panel} 里重复登记`);
    seen.add(item.kind + "|" + item.panel);
    const panelSource = files[item.panel];
    if (panelSource === undefined) { issues.push(`${item.kind}：证据文件 ${item.panel} 不存在`); continue; }
    if (panelSource.indexOf(item.needle) < 0) {
      issues.push(`${item.kind}：${item.panel} 里找不到 ${item.needle}（该 kind 的调用点被删了）`);
    }
    if (item.shell) {
      const shellSource = files[item.shell.file];
      if (shellSource === undefined) { issues.push(`${item.kind}：外壳文件 ${item.shell.file} 不存在`); continue; }
      if (shellSource.indexOf(item.shell.needle) < 0) {
        issues.push(`${item.kind}：${item.shell.file} 里找不到 ${item.shell.needle}（已从 ResultShell 迁回自绘外壳）`);
      }
    }
  }
  return issues;
}
