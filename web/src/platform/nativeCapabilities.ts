/**
 * 原生能力真值表（kind 的通用建盘/面板入口 → 谁在算）（2026-10-18 T11）
 *
 * 规则：本文件是通用 kind 入口能力的声明源；其余表从这里派生。
 * 工作台额外显式调用的专用操作（如辅盘 `astro.germany`）不由这一列表示，
 * 不能仅根据 `nativeEntry` 推断所有子页的完整能力。
 * 派生关系（`web/tests/native-capability-consistency.test.ts` 逐条守着）：
 *
 *   - `clientPanels.NATIVE_PANEL_KINDS`     ← 本表 `nativeEntry === "panel"`
 *   - `clientPanels.CLIENT_ENGINE_KINDS`    ← 本表 `nativeEntry === "client-engine"`
 *   - `offlineCalculationEngine.OFFLINE_PORTED_KINDS` ← 本表 `offline === true`
 *   - `completeModuleDirectory` / `moduleConstants` 的 `coverage` ← `truthfulCoverage()`
 *   - Rust `chart_rpc("allowedcharts")` 的 true 集合与 `get_backend_info().kindCapabilities`
 *     ← `web/src-tauri/src/lib.rs` 的同构表 `KIND_CAPABILITIES`；两边逐行比对（漂移即红）。
 *
 * P1-3 后的分工（避免「kind 单一源」被误读成只此一处）：
 *   - **kind 能力**（谁能算/走哪个原生入口/是否离线/真实覆盖度）只有本表；
 *   - **模块条目**（label/group/description/optionFields）只在
 *     `components/moduleForm/completeModuleDirectory.ts` 声明一次，
 *     `moduleConstants.ts` 与 `design/techniqueMenu.ts` 只按 kind 引用；
 *   - 两者由 `components/moduleForm/moduleRegistry.ts` 装配成 kind 索引，
 *     并由 `web/tests/module-registry-single-source.test.ts` 断言「无重复声明、
 *     无能力表外 kind、菜单 kind 全部可解析」。
 *
 * 背景：本仓库此前有三张互不相干的能力表（Rust `allowedcharts`、
 * `OFFLINE_PORTED_KINDS`、`NATIVE_PANEL_KINDS`）外加目录 `coverage` 字段，四者各自漂移，
 * 出现过「前端标可算而 Rust 无实现」（虚假能力声明）与「标 complete-core 却点不动」（死入口）。
 * 更糟的是当时两张表都没有运行时消费者，错了也没人报错 —— 所以需要的是这条一致性测试，
 * 而不是再一次人工核对。
 *
 * 纪律（严禁造假）：这里的每一行都必须能指到真实实现或明确的 fail-closed 原因。
 * 只把「有 UI 入口」当成「能算」是本仓库最大的历史坑，所以 `nativeEntry === "none"` 的 kind
 * 一律不得在目录里标 `complete-core`，且 `reason` 必须写清缺什么。
 */

/** 原生端（Tauri）产出该 kind 盘面的路径。 */
export type KindNativeEntry =
  /** 原生 `calculate_chart` 建盘白名单成员（`allowedcharts` 的 true 集合就是它）。 */
  | "calculate-chart"
  /** 不占建盘白名单：前端建空壳 Chart，由面板调自身原生 RPC 真实取数。 */
  | "panel"
  /** 客户端独立模块：两端都由 TypeScript 引擎/面板接管（原生端同样不经建盘）。 */
  | "client"
  /** 纯本地历法引擎（不依赖任何后端）。 */
  | "client-engine"
  /** 通用 kind 入口未声明；具体工作台可能另有显式调用的专用操作。 */
  | "none";

export interface KindCapability {
  kind: string;
  /**
   * 原生 `allowedcharts` 白名单成员：`calculate_chart(kind)` **真实**能建盘。
   * 该列是 Rust `KIND_CAPABILITIES.native_build` 的镜像（一致性测试逐行比对）。
   * 省略视为 `false`。
   */
  nativeBuild?: boolean;
  nativeEntry: KindNativeEntry;
  /**
   * 真实数据来源端点。
   * - `nativeBuild` 行填 `calculate_chart`；
   * - `panel` / `client` 行填面板实际调用的原生 RPC（无独立端点的纯前端计算填 `""`）；
   * - `client-engine` / `none` 行为 `""`。
   */
  endpoint: string;
  /**
   * 无后端（网页/PWA）环境下，**本地 TypeScript 排盘引擎**（`platform/offlineCalculationEngine`）
   * 能否真实算出结果（不是夹具、不是近似）。
   * 该列是 `OFFLINE_PORTED_KINDS` 的唯一来源；农历/月历这类由独立历法子系统产出的 kind 不在此列。
   */
  offline: boolean;
  /** `partial` / `none` 的真实缺口说明（失败关闭文案与排期依据）。 */
  reason?: string;
}

/**
 * kind 能力表（稀疏但穷尽所有出现在目录/建盘/短路集合里的 kind）。
 * 顺序：原生建盘 → 面板自算 → 客户端模块 → 纯本地引擎 → 无实现。
 */
export const KIND_CAPABILITIES: readonly KindCapability[] = [
  { kind: "dongya", nativeEntry: "client", endpoint: "calculate_chart(astrology)", offline: false, reason: "藏历藏占、蒙古、算命学、九星及洛书本地计算；易卦读取同出生资料的真实本命星位。" },
  { kind: "zhufang", nativeEntry: "client", endpoint: "astro_predictive_native(zhufang)", offline: false, reason: "玛雅与十三月亮历本地计算，人类图与灵名字母由Swiss原生内核计算；失败部分明确显示未算出。" },
  // ── 1. 原生 calculate_chart 建盘白名单（Rust 真实实现） ──
  { kind: "astrology", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "natal", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "pc-astro-natal", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "bazi", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: true },
  { kind: "ziwei", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: true },
  { kind: "india", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "canping", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "qimen", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: true },
  {
    kind: "fenzhi",
    nativeBuild: true,
    // 入口沿用客户端独立模块（原生端同样建空壳盘、由面板自算）；原生建盘白名单里也确实有它。
    nativeEntry: "client",
    endpoint: "calculate_chart",
    offline: false,
    reason: "24 节气与四季盘使用真实星历实算；完整历法链、节气四柱/纳音、宿盘视图尚未齐全。",
  },
  {
    kind: "lingqijing",
    nativeBuild: true,
    // 同 fenzhi：入口为客户端独立模块（灵棋盘由原生 RPC 实算），建盘白名单亦真实支持。
    nativeEntry: "client",
    endpoint: "calculate_chart",
    offline: false,
  },
  { kind: "chart3d", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },

  // ── 2. 原生端面板自算（不在建盘白名单，由面板调自身原生 RPC） ──
  { kind: "heluo", nativeEntry: "panel", endpoint: "shusuan/heluo-from-birth", offline: false },
  { kind: "zhengchuan", nativeEntry: "panel", endpoint: "shusuan/zhengchuan-dading", offline: false },
  { kind: "shaozi", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "shusuan", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "tieban", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  {
    kind: "guice",
    nativeEntry: "panel",
    endpoint: "cnyibu/guice-full-pan-native",
    offline: false,
    reason: "皇极轨策十二起例/策轨演数/大定/卦变/三要十应均已完整支持；失败显式未取数。",
  },
  {
    kind: "xiaoliuren",
    nativeEntry: "panel",
    endpoint: "cnyibu/interpretation-history",
    offline: false,
    reason: "小六壬三传/六宫九宫判读与皇极轨策值年卦均已完整支持；失败显式未取数。",
  },
  {
    kind: "feigong",
    nativeEntry: "panel",
    endpoint: "cnyibu/feigong-original-native",
    offline: false,
    reason: "飞宫小奇门起局/十二神星/十天干八门/流年流月/应期均已完整支持；失败显式未取数。",
  },
  { kind: "solararc", nativeEntry: "panel", endpoint: "astro_predictive_native(solar_arc)", offline: false },
  {
    kind: "qizhengkin",
    nativeBuild: true,
    nativeEntry: "calculate-chart",
    endpoint: "calculate_chart",
    offline: false,
    reason:
      "星曜、宫位、立命、神煞、四柱、大运、流时、择日与张果断语均按真实排盘结果呈现；缺失项显示「未取数」。",
  },
  { kind: "planetaryarc", nativeEntry: "panel", endpoint: "astro_predictive_native(planetary_arc)", offline: false },
  { kind: "solarreturn", nativeEntry: "panel", endpoint: "astro_predictive_native(solar_lunar_return)", offline: false },
  { kind: "lunarreturn", nativeEntry: "panel", endpoint: "astro_predictive_native(solar_lunar_return)", offline: false },
  {
    kind: "profection",
    nativeEntry: "panel",
    endpoint: "",
    offline: false,
    reason: "小限由本命盘结果本地推算，不额外取数；空壳盘缺本命黄经时页内显式「无法生成小限」。",
  },
  { kind: "secondary", nativeEntry: "panel", endpoint: "astro_predictive_native(progressions)", offline: false },
  { kind: "zodiacalrelease", nativeEntry: "panel", endpoint: "western/timing/compute", offline: false },
  { kind: "harmonic", nativeEntry: "panel", endpoint: "astro_predictive_native(harmonic)", offline: false },
  { kind: "draconic", nativeEntry: "panel", endpoint: "astro_predictive_native(draconic)", offline: false },
  { kind: "relocation", nativeEntry: "panel", endpoint: "astro_predictive_native(relocation)", offline: false },

  // ── 3. 客户端独立模块（两端都由 TS 引擎/面板接管） ──
  {
    kind: "guazhan",
    nativeEntry: "client",
    endpoint: "",
    offline: true,
    reason: "起卦/纳甲/动变/神煞/断诀由本地实算；三栏像素布局未逐一复刻。",
  },
  {
    kind: "taiyi",
    nativeEntry: "client",
    endpoint: "",
    offline: true,
    reason: "太乙（十六宫/主客定算/断法/数理/格局/纳音/命法）由本地实算；PC 三栏布局与交互未迁移。",
  },
  {
    kind: "liureng-gods",
    nativeEntry: "client",
    endpoint: "",
    offline: true,
    reason: "月将/贵人五法/昼夜/天地盘/四课/三传（九宗门）由本地实算；毕法/神煞/取象/占断与 19 种起课法未迁移。",
  },
  // 塔罗：14 牌组 / 71 牌阵 / 10 页签由原生 Rust 塔罗引擎族 + 随包原版规则实算；
  // 前端消费 6 个 full-report 端点 + 4 个细分端点；剩余 6 个仍登记为 internal（lib.rs INTERNAL_TAROT_ENDPOINTS）。
  { kind: "tarot", nativeEntry: "client", endpoint: "tarot/complete-core-reading", offline: false, reason: "塔罗 14 牌组/71 牌阵均为真实实算，覆盖牌义、判定、计时与开钥。" },
  // 风水：16 派原版引擎逐字节随包（39 文件/460 组金标）+ 纳气盘/八卦阳宅画布 + 18 派理气工作台；
  // 原生 Rust 侧只有三合/八宅等少数端点，故 nativeEntry 记 client。
  { kind: "fengshui", nativeEntry: "client", endpoint: "fengshui/three-original-native", offline: false, reason: "风水 16 派为本地实算（含纳气盘/八卦阳宅画布、18 派理气工作台）。" },
  // 天文馆：platform/planetarium/planetariumState.ts → universal_backend_rpc("chart3d") 取瑞士星历 bodies
  // （含南北交点，逐体标注 nodeType/nodeSource），恒星层为随包 BSC5 全表。
  { kind: "planetarium", nativeEntry: "client", endpoint: "chart3d", offline: false, reason: "恒星层为随包星表；日月行星、南北交点与北斗七星均使用真实星历；二十八宿按统一历元口径计算；3D 视图 AI 快照本版不提供。" },
  // 十家择日的本地分册共用 Rust 计算，天星、印度、七政各自保留参考端扫描协议。
  { kind: "zeri", nativeEntry: "client", endpoint: "qizheng/election/scan-partial", offline: false, reason: "十家择日分册本地实算。天星、印度和七政支持本地高级找局与详情。" },
  { kind: "sanshi", nativeEntry: "client", endpoint: "", offline: false, reason: "三式起局与合参为本地实算；外圈星曜与紫微四化段需宿主盘。" },
  { kind: "suzhan", nativeEntry: "client", endpoint: "astro_predictive_native(harmonic)", offline: false, reason: "宿界/入宿度按真实宿界计算；分宫与赤经界需赤经宿界数据。" },
  { kind: "tongshefa", nativeEntry: "client", endpoint: "", offline: false, reason: "起局与推演由本地实算，AI 快照已接入；事盘存档控件、占问时刻地点草稿与导出式 AI 分段策略本版未提供。" },
  { kind: "xianqin", nativeEntry: "client", endpoint: "mingother/xianqin/main", offline: false, reason: "演法与事盘存档由前端实算；星禽和运限由本机排盘服务计算，当前支持自动农历。" },
  { kind: "yizhangjing", nativeEntry: "client", endpoint: "", offline: false, reason: "十二宫星/小限/六道品级/诗文断语由本地实算；支持时地、流派口径与事盘存档。" },
  { kind: "xiaochengtu", nativeEntry: "client", endpoint: "", offline: false, reason: "起卦五法/九宫布局/正推旁推/应期链由本地实算，AI 快照已接入；设置持久化本版未提供。" },
  { kind: "cetian-yiyu", nativeEntry: "client", endpoint: "mingother/cetian/full-chart", offline: false, reason: "策天十八飞星完整命盘：安星/四化/飞化/亮度/大限/格局/十二宫由本地规则组装；缺真实农历/节气输入时逐段未取数。" },
  // 十二串宫有真实原生端点（lib.rs: common/gong12 → auxiliary_gong12::gong12_query）。
  { kind: "auxiliary-gong12", nativeEntry: "client", endpoint: "common/gong12", offline: false, reason: "Java Gong12Helper 的 真实 实现（校验由 JDK 执行原算法导出）。" },
  // 八字规则/八卦类象是**随包数据表**，没有原生端点（原版 /common/pithy、/common/guasym 即回吐数据文件）。
  { kind: "auxiliary-pithy", nativeEntry: "client", endpoint: "", offline: false, reason: "八字断语表随包（本地数据文件，无桌面通道），按既有版式铺开。" },
  { kind: "auxiliary-guasym", nativeEntry: "client", endpoint: "", offline: false, reason: "64 卦与 8 美易卦数据随包（本地数据文件，无桌面通道），爻变口径本地实现。" },

  // ── 3b. 数算 kinastro 原生建盘（M3 契约已逐字段对齐，2026-10-21 接通 UI） ──
  { kind: "fendjing", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "beiji", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "nanji", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "chunzi", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "jinkou", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "wangji", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "wuzhao", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "taixuan", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "jingjue", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "shenyishu", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },
  { kind: "geomancy", nativeBuild: true, nativeEntry: "calculate-chart", endpoint: "calculate_chart", offline: false },

  // ── 4. 纯本地历法引擎（零后端；由 platform/calendar/* 计算，不经排盘引擎） ──
  // 注意 offline 列的口径见字段注释：它描述的是 `offlineCalculationEngine`（本地 TS 排盘引擎）
  // 能否真实算出该 kind；农历/月历由独立的历法子系统产出，故不在该列为 true。
  { kind: "nongli", nativeEntry: "client-engine", endpoint: "", offline: false },
  { kind: "calendar", nativeEntry: "client-engine", endpoint: "", offline: false },

  // ── 5. 通用 kind 入口未声明（不得标 complete-core；工作台专用操作见 reason） ──
  {
    kind: "qizheng",
    nativeEntry: "none",
    endpoint: "qizheng/election/scan-partial",
    offline: false,
    reason:
      "本 kind 不是目录项、也无建盘/面板自算通道；七政四余本命改由 qizhengkin 面板自算（qizheng/natal），择日族经 zeri 分册使用 qizheng/election/*。",
  },
  {
    kind: "germany",
    nativeEntry: "none",
    endpoint: "",
    offline: false,
    reason: "通用 calculate_chart 入口未接入；辅盘量化由工作台显式调用 pc_operation 的 astro.germany 实算，子页能力不能仅由此 kind 推断。",
  },
  {
    kind: "analysis",
    nativeEntry: "none",
    endpoint: "astroextra/analysis",
    offline: false,
    reason: "综合分析数据随本命盘工作台真实实算（astroextra/analysis），但该目录项本身未接入建盘/面板自算通道。",
  },
  {
    kind: "synastry",
    nativeEntry: "none",
    endpoint: "astro_predictive_native(relative_score_auto)",
    offline: false,
    reason: "双盘比较由原生相对/合盘面板实算；该目录项未接入建盘或面板自算通道，桌面通道击 fail-closed。",
  },
  {
    kind: "composite",
    nativeEntry: "none",
    endpoint: "",
    offline: false,
    reason: "组合盘只有与 harmonic/draconic/relocation 共用的展示层，没有独立计算通道。",
  },
  {
    kind: "zhengguan",
    nativeEntry: "none",
    endpoint: "",
    offline: false,
    reason: "数算「正观」派尚未接入起数与条文库。",
  },
  {
    kind: "liuyao",
    nativeEntry: "none",
    endpoint: "",
    offline: false,
    reason: "六爻不经此 kind 建盘：实际入口为 guazhan（同一套本地 TS 系统）。",
  },
  {
    kind: "liuren",
    nativeEntry: "none",
    endpoint: "",
    offline: false,
    reason: "六壬不经此 kind 建盘：实际入口为 liureng-gods（同一套本地 TS 系统）。",
  },
];

const byKind = new Map<string, KindCapability>(KIND_CAPABILITIES.map((row) => [row.kind, row]));

export function kindCapability(kind: string): KindCapability | undefined {
  return byKind.get(kind);
}

function kindsWithEntry(entry: KindNativeEntry): ReadonlySet<string> {
  return new Set(KIND_CAPABILITIES.filter((row) => row.nativeEntry === entry).map((row) => row.kind));
}

/** 原生 `calculate_chart` 建盘白名单（= Rust `allowedcharts` 的 true 集合）。 */
export const NATIVE_BUILD_KINDS: ReadonlySet<string> = new Set(
  KIND_CAPABILITIES.filter((row) => row.nativeBuild === true).map((row) => row.kind),
);

/**
 * 需要与 Rust `KIND_CAPABILITIES` 逐行对齐的行：原生侧真的能产出该 kind 的两类路径
 * （建盘白名单 + 面板自算）。纯客户端模块由前端自证，不要求 Rust 侧登记。
 */
export const NATIVE_SIDE_KIND_ROWS: readonly KindCapability[] = KIND_CAPABILITIES.filter(
  (row) => row.nativeBuild === true || row.nativeEntry === "panel",
);

/** 原生端「空壳盘 + 面板自算」的 kind。 */
export const NATIVE_PANEL_KINDS: ReadonlySet<string> = kindsWithEntry("panel");

/** 两端都由客户端引擎接管的 kind（含需原生 RPC 的面板）。 */
export const CLIENT_ENTRY_KINDS: ReadonlySet<string> = kindsWithEntry("client");

/** 纯本地历法引擎（页端与原生端都不依赖后端）。 */
export const CLIENT_ENGINE_KINDS: ReadonlySet<string> = kindsWithEntry("client-engine");

/** 无后端环境下能真实自算的 kind（由本表 `offline` 列派生）。 */
export const OFFLINE_PORTED_KINDS: readonly string[] = KIND_CAPABILITIES.filter((row) => row.offline).map(
  (row) => row.kind,
);

/** 原生端是否真的能产出该 kind（建盘 / 面板自算 / 客户端模块 / 本地引擎）。 */
export function isNativeReachableKind(kind: string): boolean {
  const row = byKind.get(kind);
  if (!row) return false;
  return row.nativeBuild === true || row.nativeEntry !== "none";
}

/** 与平台无关的「客户端自己接管」判定（`isClientComputedKind` 的一半）。 */
export function isClientOwnedKind(kind: string): boolean {
  const row = byKind.get(kind);
  return Boolean(row && (row.nativeEntry === "client" || row.nativeEntry === "client-engine"));
}

/**
 * 目录 `coverage` 的真值化：**不可达**的 kind 不得宣称 `complete-core`。
 * 已声明的 `partial-core` / `unavailable` 保持原样（那是关于交付完整度的真实判断）。
 */
export function truthfulCoverage(
  kind: string,
  declared: "complete-core" | "partial-core" | "unavailable",
): "complete-core" | "partial-core" | "unavailable" {
  if (declared === "complete-core" && !isNativeReachableKind(kind)) return "partial-core";
  return declared;
}

/** 目录项真值化：`coverage` 收口 + 缺说明的不可达标补真实 reason。 */
export function withTruthfulCoverage<
  T extends { kind: string; coverage: "complete-core" | "partial-core" | "unavailable"; coverageNote?: string },
>(entry: T): T {
  const coverage = truthfulCoverage(entry.kind, entry.coverage);
  if (coverage === entry.coverage) return entry;
  const reason = byKind.get(entry.kind)?.reason;
  return {
    ...entry,
    coverage,
    coverageNote: entry.coverageNote || (reason ? `本端该项不可生成独立盘：${reason}` : undefined),
  };
}
