#!/usr/bin/env node
/**
 * check-architecture.mjs — TS/TSX 文件体积棘轮 + 六边形分层依赖边界 + PostCSS HIG/现代 Web 守卫 + 用户文案门禁。
 *
 * 规则：
 * 1. file-size-budget：按角色分档——交互 UI 组件默认硬上限 450 行，纯静态数据与帮助文档模块
 *    （web/src/data/**、web/src/renderers/help/**、*HelpDoc.tsx、*Arcana*.ts、*Constants*.ts）放宽至 1500 行；
 *    存量超限文件锁定于 scripts/audit/arch-baseline.json（只允许缩减，禁止继续膨胀）。
 * 2. platform-no-ui：web/src/platform/** 属于底层平台与算源适配层，禁止引入 React 或 UI/页面模块。
 * 3. hooks-no-feature：web/src/hooks/** 属于跨页面共享 Hook 层，禁止反向依赖页面、技法渲染器或业务切片。
 * 4. slice-encapsulation：已拆分的内部切片目录（app/、ai/panel/、ai/turn/、dianji/reader/、archive/panel/）
 *    只允许所属领域模块导入，禁止跨领域深层穿透。
 * 5. css-important-ratchet：CSS 样式表 !important 逐文件计数棘轮（新建及已清债样式表硬上限 0，存量只降不增）。
 * 6. no-legacy-polyfill：Baseline 2024+ 护栏，禁止在依赖或源码中引入 core-js / regenerator-runtime / @vitejs/plugin-legacy。
 * 7. legacy-css-prefix-ratchet：禁止新增遗留 CSS 类前缀（.xq-* / .lr-* / .vd-* / .qz-* / .zw-* / .bazi-v2-* / .ios26-*）。
 * 8. technique-kebab-case：web/src/renderers/<dir>/ 与 web/src/styles/modules/<dir>/*.css 命名须符合 kebab-case。
 * 9. css-no-raw-hex-ratchet：基于 PostCSS AST 检查非令牌 CSS 中的裸十六进制色值（忽略 mask-image/content/url()/注释/选择器，放行 *-tokens.css 与 shared/design/）。
 * 10. four-layer-cascade：强制全站标准四层级联（theme < tokens < base < components < utilities，保留 auto-skeleton 的 skeleton 层），禁止使用已退役的 `@layer legacy` / `domain` / `overrides`，并禁止 web/site 业务样式表漏写顶层 `@layer`。
 * 11. technique-capability-isolation：跨技法控件隔离守卫（ChartCompareBar 仅限西洋占星导入；禁止散落 EVENT_CHART_KINDS；强制 hsys/zodiacal 经 usesAstroHouseZodiac 门控）。
 * 12. cascade-layer-parity：校验 web/index.html 内联 `@layer` 序列与 web/src/styles/tailwind.css 完全一致（防止漏掉 overrides 导致级联反转）。
 * 13. undefined-css-var-ratchet：收集全仓 CSS 自定义属性与已知动态 JS/框架变量，拦截新增未定义 var(--*)（含遗留死前缀 --vd-*、--fs-* 等）。
 * 14. css-hig-modern-web：
 *     a) css-silver-theme-ratchet：禁止新增已废弃的 data-theme="silver" 选择器；
 *     b) css-allow-discrete-shorthand：禁止在 transition 简写中使用 allow-discrete（必须独立声明 transition-behavior: allow-discrete）；
 *     c) css-reduced-motion-ratchet：含 @keyframes 或非纯色 transition/animation 的样式表须声明 prefers-reduced-motion 媒体查询；
 *     d) css-unguarded-hover-ratchet：禁止在 @media (hover: hover) 外新增裸 :hover 规则。
 * 15. user-copy-guardrail：遵循 AGENTS.md 终端用户文案规范，拦截非测试 UI 字符串新增禁用内部/敬语词（您、接口、凭据、未取数、PC端、PC 宿主、原版引擎、本仓、源码工作台、退化方案）。
 * 16. stale-baseline-check：全量检查时检测并报告基线中已删除文件的幽灵条目，--write-baseline/--update-baseline 自动清理。
 * 17. unified-tabs-guardrail：禁止在 web/src/{renderers,pages,direction,ai}/ 手写原生 JSX role="tablist"/role="tab"（必须经由共享 TabsList / TabNavigation / InspectorTabStrip / DeckTabBar / TabPanelGroup），并禁止技法 CSS 对横向 [role="tab"]/.xy-shared-tab 激活态覆写独立 background/border。
 * 18. no-legacy-css-layer：永久禁止恢复 web/scripts/legacy-css-layer.ts 或在 web/vite.config.ts 引入 legacyCssLayerPlugin（配合规则 10 禁止 @layer legacy/domain/overrides）。
 * 19. unified-ui-primitives-guardrail：禁止在业务 TSX 中手写裸 <select>、<textarea>、文本/数字/搜索/日期类 <input>、数据型 <table>，并禁止重新导入已退役的 shared/* / ui/chip 重复包装层。
 * 20. zero-css-debt-ratchet：当基线开启 enforceZeroCssDebt 时，强制 8 项 CSS 债务棘轮（!important / 遗留前缀 / 裸十六进制色 / 未定义变量 / silver 主题 / allow-discrete 简写 / reduced-motion / 裸 :hover）永久保持零回归。
 * 21. strict-no-explicit-any：通过 TS AST 统计非测试源码中的显式 any（TSAnyKeyword），web/src/components/ui/** 与 web/src/design/** 硬性归零，其余存量纳入 explicitAnyRatchet 只降不增。
 *
 * 用法：
 *   node scripts/audit/check-architecture.mjs                   # 全量校验
 *   node scripts/audit/check-architecture.mjs --staged          # 仅校验暂存区
 *   node scripts/audit/check-architecture.mjs --write-baseline  # 刷新/收紧棘轮基线（同 --update-baseline）
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { gitChanges, gitOutput } from "../lib/git.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(root, "web/package.json"));
const baselineFile = "scripts/audit/arch-baseline.json";
const INDEX_HTML_FILE = "web/index.html";
const TAILWIND_CSS_FILE = "web/src/styles/tailwind.css";

export const DEFAULT_MAX_LINES = 450;
export const DATA_DOC_MAX_LINES = 1500;

export const FORBIDDEN_USER_COPY_TERMS = [
  "您",
  "接口",
  "凭据",
  "未取数",
  "PC端",
  "PC 宿主",
  "原版引擎",
  "本仓",
  "源码工作台",
  "退化方案",
  "ChartComp",
  "（chart）",
];

const FORBIDDEN_COPY_QUICK_RE = new RegExp(
  FORBIDDEN_USER_COPY_TERMS.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
);

const INTERNAL_SLICES = [
  {
    prefix: "web/src/app/",
    allowedImporters: [/^web\/src\/App\.tsx$/, /^web\/src\/app\//],
    label: "web/src/app/*",
  },
  {
    prefix: "web/src/ai/panel/",
    allowedImporters: [/^web\/src\/AIPanel\.tsx$/, /^web\/src\/ai\//],
    label: "web/src/ai/panel/*",
  },
  {
    prefix: "web/src/ai/turn/",
    allowedImporters: [/^web\/src\/AIPanel\.tsx$/, /^web\/src\/ai\//],
    label: "web/src/ai/turn/*",
  },
  {
    prefix: "web/src/dianji/reader/",
    allowedImporters: [/^web\/src\/dianji\//],
    label: "web/src/dianji/reader/*",
  },
  {
    prefix: "web/src/archive/panel/",
    allowedImporters: [/^web\/src\/archive\//],
    label: "web/src/archive/panel/*",
  },
];

const SHARED_RENDERER_DIRS = new Set(["shared", "result-shell", "arts", "help"]);
const MULTI_TECHNIQUE_RENDERER_HOSTS = new Set(["zeri", "sanshi", "fenzhi"]);
const RENDERER_FAMILY = {
  acg: "astro",
  astro: "astro",
  astroClassical: "astro",
  astroEgypt: "astro",
  astroSettings: "astro",
  auxiliary: "astro",
  babylon: "astro",
  deck: "astro",
  dice: "astro",
  election: "astro",
  germany: "astro",
  horary: "astro",
  mundane: "astro",
  planetarium: "astro",
  relative: "astro",
  space: "astro",
  mingother: "mingother",
  cetian: "mingother",
  eastasia: "mingother",
  xianqin: "mingother",
  yizhangjing: "mingother",
  zhufang: "mingother",
  divination: "cnyibu",
  geomancy: "cnyibu",
  jinkou: "cnyibu",
  lingqi: "cnyibu",
  suzhan: "cnyibu",
  tongshefa: "cnyibu",
};
const CROSS_FAMILY_IMPORT_ALLOWLIST = [
  { fromDir: "geomancy", targetPrefix: "web/src/renderers/astro/" },
  { fromDir: "qizheng", targetPrefix: "web/src/renderers/astroClassical/" },
  { fromDir: "vedic", targetPrefix: "web/src/renderers/astro/ZodiacGlyph" },
  { fromDir: "vedic", targetPrefix: "web/src/renderers/astroClassical/astroText" },
  { fromDir: "vedic", targetPrefix: "web/src/renderers/auxiliary/LabControls" },
  { fromDir: "cetian", targetPrefix: "web/src/renderers/shusuan/shusuanLocalCalendar" },
  { fromDir: "xianqin", targetPrefix: "web/src/renderers/shusuan/shusuanLocalCalendar" },
  { fromDir: "liuren", targetPrefix: "web/src/renderers/jinkou/JinKouBirthSection" },
];
const STUDIO_TOOLTIP_DOMAIN = {
  bazi: "bazi",
  ziwei: "ziwei",
  qizheng: "qizheng",
  astro: "astro",
};
const MENU_AWARE_CAPABILITY_FILES = new Set([
  "web/src/App.tsx",
  "web/src/app/useAppCalculationActions.ts",
  "web/src/hooks/useTechniqueCalculation.ts",
  "web/src/platform/aiExport.ts",
  "web/src/components/ShareExportStudioModal.tsx",
  "web/src/components/BrandQrDialog.tsx",
]);

const UI_OR_FEATURE_PATH =
  /^web\/src\/(?:components|pages|renderers|shell|dianji|archive)\/|^web\/src\/(?:App|AIPanel|ResultPanel)(?:\.|$)/;
const HOOK_FORBIDDEN_PATH =
  /^web\/src\/(?:pages|renderers|dianji|archive)\/|^web\/src\/(?:App|AIPanel|ResultPanel)(?:\.|$)/;
const FORBIDDEN_POLYFILLS = ["core-js", "regenerator-runtime", "@vitejs/plugin-legacy"];
const PACKAGE_MANIFESTS = ["package.json", "web/package.json", "site/package.json"];
const LEGACY_CSS_PREFIX_RE = /\.(?:xq|lr|vd|qz|zw|bazi-v2|ios26)-[a-z0-9_-]+/gi;
const RAW_HEX_COLOR_RE = /(?<![\w-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b/g;
const FORBIDDEN_CASCADE_LAYERS_RE = /(?:^|,|\s)(?:legacy|domain|overrides)(?:\s|,|$)/;
const LAYER_EXEMPT_CSS_FILES = new Set([
  "web/src/styles/tailwind.css",
  "web/src/styles/tailwind-theme.css",
  "web/src/styles/modules/astrodata/astrodata-frame.css",
  "site/src/styles/tailwind.css",
  "shared/design/tailwind-colors.css",
  "shared/design/tailwind-design-tokens.css",
]);
const LAYER_PREAMBLE_AT_RULES = new Set(["charset", "import", "reference", "source", "theme"]);
const RETIRED_UI_WRAPPER_RE =
  /^web\/src\/components\/(?:ui\/chip|shared\/(?:AppModal|OverlayDialog|OverlayShell|BottomSheet|SlideDrawer|ConfirmDialog|SurfaceCard|EmptyState|ResultFeedback|FilterChip|ResultTable|SegmentedTabs))(?:\.[jt]sx?)?$/;
const ALLOWED_NATIVE_INPUT_TYPES = new Set(["hidden", "file", "range", "checkbox", "radio", "color"]);
const NON_DATA_TABLE_ALLOWLIST = new Set([
  "web/src/renderers/divination/XiaoChengTuBoard.tsx",
  "web/src/renderers/tongshefa/TongSheFaPanel.tsx",
  "web/src/renderers/geomancy/GeomancyHouseData.tsx",
  "web/src/renderers/geomancy/GeomancyPlanetaryWheel.tsx",
]);
const ZERO_ANY_PREFIXES = ["web/src/components/ui/", "web/src/design/"];
const CSS_DEBT_BASELINE_FIELDS = [
  "cssImportantRatchet",
  "cssLegacyPrefixRatchet",
  "cssRawHexRatchet",
  "undefinedCssVarRatchet",
  "cssSilverThemeRatchet",
  "cssAllowDiscreteRatchet",
  "cssUnguardedHoverRatchet",
];
const LEGACY_CSS_LAYER_SCRIPT = "web/scripts/legacy-css-layer.ts";
const WEB_VITE_CONFIG_FILE = "web/vite.config.ts";
const KEBAB_SEGMENT_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SILVER_THEME_RE = /data-theme\s*=\s*["']?silver["']?/i;
const ROOT_ONLY_SELECTOR_RE =
  /^(?:(?::root|html|body|:host)(?:\[[^\]]+\])*|(?:\[data-(?:theme|xuanyu-tone|horosa-appearance)[^\]]*\])+)$/i;

const MASK_AND_NON_COLOR_PROPS = new Set([
  "mask-image",
  "-webkit-mask-image",
  "mask",
  "-webkit-mask",
  "mask-border-source",
  "-webkit-mask-box-image",
  "content",
  "font-family",
  "animation-name",
]);

const COLOR_ONLY_TRANSITION_PROPS = new Set([
  "color",
  "background-color",
  "border-color",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "outline-color",
  "fill",
  "stroke",
  "text-decoration-color",
  "caret-color",
  "accent-color",
]);

const TRANSITION_KEYWORDS = new Set([
  "ease",
  "ease-in",
  "ease-out",
  "ease-in-out",
  "linear",
  "step-start",
  "step-end",
  "normal",
  "allow-discrete",
  "none",
  "initial",
  "inherit",
  "unset",
  "revert",
]);

const KNOWN_DYNAMIC_VAR_EXACT = new Set([
  "--xy-kb-inset",
  "--available-height",
  "--available-width",
  "--anchor-width",
  "--anchor-height",
  "--transform-origin",
  "--nested-drawers",
]);

const KNOWN_DYNAMIC_VAR_PREFIXES = [
  "--xy-nav-",
  "--xy-tab-",
  "--xy-term-",
  "--tw-",
  "--drawer-",
  "--stack-",
  "--toast-",
  "--accordion-",
  "--collapsible-",
  "--scroll-area-",
  "--popover-",
  "--dialog-",
];

const DEAD_LEGACY_VAR_PREFIX_RE = /^--(?:vd|fs)-/;
const DEAD_LEGACY_VAR_EXACT = new Set([
  "--bg-secondary",
  "--border-color",
  "--horosa-cinnabar",
  "--horosa-surface-raised",
  "--color-danger",
  "--surface",
]);

const NON_COPY_JSX_ATTRS = new Set([
  "className",
  "class",
  "id",
  "key",
  "htmlFor",
  "href",
  "src",
  "name",
  "type",
  "role",
  "data-testid",
  "data-slot",
  "viewBox",
  "d",
  "fill",
  "stroke",
]);

let cachedPostcss = null;
function loadPostcss() {
  if (cachedPostcss) return cachedPostcss;
  try {
    cachedPostcss = require("postcss");
  } catch {
    const localRequire = createRequire(import.meta.url);
    cachedPostcss = localRequire("postcss");
  }
  return cachedPostcss;
}

export function isTokenDefinitionCss(file) {
  const norm = file.replace(/\\/g, "/");
  if (norm.startsWith("shared/design/")) return true;
  if (/(?:^|\/)(?:[\w-]+-)?tokens\.css$/.test(norm)) return true;
  if (/(?:^|\/)theme-(?:colors|aliases)\.css$/.test(norm)) return true;
  return norm === "web/src/styles/base/variables.css" || norm === "web/src/styles/tailwind-theme.css";
}

export function isDataOrHelpDocModule(file) {
  const norm = file.replace(/\\/g, "/");
  return (
    norm.startsWith("web/src/data/") ||
    norm.startsWith("web/src/renderers/help/") ||
    /HelpDoc\.tsx?$/.test(norm) ||
    /Arcana[^/]*\.tsx?$/.test(norm) ||
    /Constants\.tsx?$/.test(norm)
  );
}

export function isKnownDynamicCssVar(name) {
  if (KNOWN_DYNAMIC_VAR_EXACT.has(name)) return true;
  return KNOWN_DYNAMIC_VAR_PREFIXES.some((prefix) => name.startsWith(prefix));
}

export function isDeadLegacyCssVar(name) {
  return DEAD_LEGACY_VAR_PREFIX_RE.test(name) || DEAD_LEGACY_VAR_EXACT.has(name);
}

function isGeneratedRouteTree(file) {
  return /(?:^|\/)routeTree\.gen\.ts$/.test(file);
}

function isTsSource(file) {
  return /^(?:web|site)\/src\/.+\.[cm]?tsx?$/.test(file) && !file.endsWith(".d.ts") && !isGeneratedRouteTree(file);
}

function isWebTsSource(file) {
  return /^web\/src\/.+\.[cm]?tsx?$/.test(file) && !file.endsWith(".d.ts") && !isGeneratedRouteTree(file);
}

function isScriptSource(file) {
  return /^(?:web|site)\/src\/.+\.[cm]?[jt]sx?$/.test(file) && !file.endsWith(".d.ts") && !isGeneratedRouteTree(file);
}

function isTestSource(file) {
  return (
    /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(file) ||
    /(?:^|\/)(?:__tests__|__mocks__|fixtures)\//.test(file)
  );
}

const CSS_ROOTS = ["web/src", "shared/design", "site/src"];

function isCssSource(file) {
  return /^(?:web\/src|shared\/design|site\/src)\/.+\.css$/.test(file);
}

function stripCssComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "");
}

function stripUrlFunctions(value) {
  return value.replace(/url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\s*\)/gi, "url()");
}

function splitTopLevelCommas(value) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch === "(") depth += 1;
    else if (ch === ")" && depth > 0) depth -= 1;
    else if (ch === "," && depth === 0) {
      parts.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts.filter(Boolean);
}

function stripBalancedParens(value) {
  let out = "";
  let depth = 0;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch === "(") {
      depth += 1;
      out += " ";
    } else if (ch === ")") {
      if (depth > 0) depth -= 1;
      out += " ";
    } else if (depth === 0) {
      out += ch;
    }
  }
  return out;
}

function isNonColorTransitionValue(propName, rawValue) {
  const trimmed = rawValue.trim();
  if (!trimmed || /^(?:none|initial|inherit|unset|revert)$/i.test(trimmed)) return false;
  const segments = splitTopLevelCommas(trimmed);
  for (const seg of segments) {
    if (!seg || /^(?:none|initial|inherit|unset|revert)$/i.test(seg)) continue;
    if (propName === "transition-property") {
      const prop = seg.toLowerCase();
      if (!COLOR_ONLY_TRANSITION_PROPS.has(prop)) return true;
      continue;
    }
    // Strip function calls like cubic-bezier(...), linear(...), steps(...), var(...)
    const stripped = stripBalancedParens(seg.replace(/[a-zA-Z_-]+\(/g, "("));
    const tokens = stripped
      .split(/\s+/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const propTokens = tokens.filter(
      (tok) =>
        !/^-?(?:\d+\.?\d*|\.\d+)m?s$/i.test(tok) &&
        !TRANSITION_KEYWORDS.has(tok),
    );
    // Shorthand like `transition: 200ms ease` defaults to `all` (non-color)
    if (propTokens.length === 0) return true;
    if (propTokens.some((tok) => !COLOR_ONLY_TRANSITION_PROPS.has(tok))) return true;
  }
  return false;
}

function extractCssVarRefs(text) {
  const refs = [];
  const re = /var\(\s*(--[a-zA-Z0-9_-]+)\s*(,)?/g;
  for (const match of text.matchAll(re)) {
    const name = match[1];
    // Ignore incomplete template prefixes like `var(--xy-natal-aspect-${key})`
    const afterNameIdx = match.index + match[0].length;
    const nextChunk = text.slice(afterNameIdx, afterNameIdx + 3);
    if (name.endsWith("-") && (nextChunk.startsWith("${") || nextChunk === "")) continue;
    refs.push({ name, hasFallback: Boolean(match[2]) });
  }
  return refs;
}

function extractLayerOrderFromCss(cssSource, from = "<inline>") {
  const postcss = loadPostcss();
  let ast;
  try {
    ast = postcss.parse(cssSource, { from });
  } catch {
    return null;
  }
  let found = null;
  ast.walkAtRules("layer", (rule) => {
    if (found) return;
    if (!rule.nodes) {
      const layers = rule.params
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (layers.length > 0) found = layers;
    }
  });
  return found;
}

export function checkCascadeLayerParity(indexHtmlSource, tailwindCssSource) {
  const errors = [];
  const inlineOrders = [];
  const styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  for (const match of indexHtmlSource.matchAll(styleRe)) {
    const order = extractLayerOrderFromCss(match[1], `${INDEX_HTML_FILE}<style>`);
    if (order) inlineOrders.push(order);
  }
  if (inlineOrders.length === 0) return errors;

  const tailwindOrder = extractLayerOrderFromCss(tailwindCssSource, TAILWIND_CSS_FILE);
  if (!tailwindOrder) {
    errors.push({
      file: INDEX_HTML_FILE,
      message: `${INDEX_HTML_FILE} 声明了内联 @layer 顺序，但 ${TAILWIND_CSS_FILE} 未声明对应的 @layer 顺序。`,
    });
    return errors;
  }

  for (const inlineOrder of inlineOrders) {
    const same =
      inlineOrder.length === tailwindOrder.length &&
      inlineOrder.every((name, idx) => name === tailwindOrder[idx]);
    if (!same) {
      const missing = tailwindOrder.filter((name) => !inlineOrder.includes(name));
      const extra = inlineOrder.filter((name) => !tailwindOrder.includes(name));
      const detailParts = [];
      if (missing.length > 0) detailParts.push(`缺失: ${missing.join(", ")}`);
      if (extra.length > 0) detailParts.push(`多余: ${extra.join(", ")}`);
      const detail = detailParts.length > 0 ? `（${detailParts.join("；")}）` : "（顺序不一致）";
      errors.push({
        file: INDEX_HTML_FILE,
        expected: tailwindOrder,
        actual: inlineOrder,
        message: `${INDEX_HTML_FILE} 内联 @layer 序列 [${inlineOrder.join(", ")}] 与 ${TAILWIND_CSS_FILE} [${tailwindOrder.join(", ")}] 不一致${detail}，会导致 CSS 层叠优先级反转。`,
      });
    }
  }
  return errors;
}

export function countRawHexColorsAst(source, file = "<css>") {
  if (isTokenDefinitionCss(file)) return 0;
  const postcss = loadPostcss();
  let ast;
  try {
    ast = postcss.parse(source, { from: file });
  } catch {
    return (stripCssComments(source).match(RAW_HEX_COLOR_RE) ?? []).length;
  }
  let count = 0;
  ast.walkDecls((decl) => {
    const prop = decl.prop.toLowerCase();
    if (MASK_AND_NON_COLOR_PROPS.has(prop)) return;
    const cleaned = stripUrlFunctions(stripCssComments(decl.value));
    const matches = cleaned.match(RAW_HEX_COLOR_RE);
    if (matches) count += matches.length;
  });
  return count;
}

export function analyzeCssFile(source, file = "<css>") {
  const postcss = loadPostcss();
  const definedVars = new Set();
  const rootDefinedVars = new Set();
  const varRefs = [];
  let importantCount = 0;
  let legacyPrefixCount = 0;
  let rawHexCount = 0;
  let hasExplicitOverrideLayer = false;
  let hasUnlayeredRules = false;
  let silverThemeCount = 0;
  let allowDiscreteShorthandCount = 0;
  let hasMotion = false;
  let hasReducedMotion = false;
  let unguardedHoverCount = 0;
  let bespokeTabSelectedCount = 0;

  let ast;
  try {
    ast = postcss.parse(source, { from: file });
  } catch {
    const stripped = stripCssComments(source);
    return {
      importantCount: (stripped.match(/!\s*important\b/gi) ?? []).length,
      legacyPrefixCount: (stripped.match(LEGACY_CSS_PREFIX_RE) ?? []).length,
      rawHexCount: isTokenDefinitionCss(file) ? 0 : (stripped.match(RAW_HEX_COLOR_RE) ?? []).length,
      hasExplicitOverrideLayer: FORBIDDEN_CASCADE_LAYERS_RE.test(stripped) && /@layer\b/.test(stripped),
      hasUnlayeredRules: false,
      silverThemeCount: (stripped.match(new RegExp(SILVER_THEME_RE.source, "gi")) ?? []).length,
      allowDiscreteShorthandCount: 0,
      missingReducedMotion: false,
      unguardedHoverCount: 0,
      bespokeTabSelectedCount: 0,
      definedVars,
      rootDefinedVars,
      varRefs,
    };
  }

  const tokenFile = isTokenDefinitionCss(file);

  for (const node of ast.nodes ?? []) {
    if (node.type === "comment") continue;
    if (node.type === "atrule") {
      const topName = node.name.toLowerCase();
      if (topName === "layer" || LAYER_PREAMBLE_AT_RULES.has(topName)) continue;
    }
    hasUnlayeredRules = true;
    break;
  }

  ast.walkAtRules((atRule) => {
    const name = atRule.name.toLowerCase();
    if (name === "layer" && FORBIDDEN_CASCADE_LAYERS_RE.test(atRule.params.trim())) {
      hasExplicitOverrideLayer = true;
    } else if (name === "property") {
      const propName = atRule.params.trim();
      if (propName.startsWith("--")) {
        definedVars.add(propName);
        rootDefinedVars.add(propName);
      }
    } else if (name === "keyframes" || name === "-webkit-keyframes") {
      hasMotion = true;
    } else if (name === "media") {
      if (/prefers-reduced-motion/i.test(atRule.params)) hasReducedMotion = true;
    }
  });

  ast.walkRules((rule) => {
    const selectors = rule.selectors ?? [rule.selector];
    let hoverGuarded = false;
    let isGlobalRoot = false;

    let parent = rule.parent;
    while (parent) {
      if (parent.type === "atrule") {
        const atName = parent.name.toLowerCase();
        if (atName === "media" && /\b(?:any-)?hover\s*:\s*hover\b/i.test(parent.params)) {
          hoverGuarded = true;
        }
        if (atName === "theme") {
          isGlobalRoot = true;
        }
      }
      parent = parent.parent;
    }

    let hasBespokeTabSelectedSel = false;
    for (const sel of selectors) {
      const trimmedSel = sel.trim();
      if (ROOT_ONLY_SELECTOR_RE.test(trimmedSel)) isGlobalRoot = true;
      const legacyMatches = trimmedSel.match(LEGACY_CSS_PREFIX_RE);
      if (legacyMatches) legacyPrefixCount += legacyMatches.length;
      if (SILVER_THEME_RE.test(trimmedSel)) silverThemeCount += 1;
      const withoutNot = trimmedSel.replace(/:not\([^)]*\)/gi, "");
      if (!hoverGuarded && /:hover\b/i.test(withoutNot)) {
        unguardedHoverCount += 1;
      }
      if (
        /(?:\[role=["']?tab["']?\]|\.xy-shared-tab\b)/i.test(withoutNot) &&
        /(?:\[aria-selected=["']?true["']?\]|\[data-active\b)/i.test(withoutNot) &&
        !/data-orientation=["']?vertical["']?|xy-tabs-vertical-trigger/i.test(withoutNot)
      ) {
        hasBespokeTabSelectedSel = true;
      }
    }

    let hasBespokeTabChromeDecl = false;
    rule.walkDecls((decl) => {
      if (decl.parent !== rule) return;
      if (decl.important) importantCount += 1;
      const prop = decl.prop;
      const propLower = prop.toLowerCase();
      if (
        hasBespokeTabSelectedSel &&
        /^(?:background(?:-color)?|border(?:-(?:top|right|bottom|left))?(?:-color)?)$/.test(propLower)
      ) {
        hasBespokeTabChromeDecl = true;
      }

      if (prop.startsWith("--")) {
        definedVars.add(prop);
        if (isGlobalRoot || tokenFile) rootDefinedVars.add(prop);
      }

      if (!tokenFile && !MASK_AND_NON_COLOR_PROPS.has(propLower)) {
        const cleaned = stripUrlFunctions(stripCssComments(decl.value));
        const hexMatches = cleaned.match(RAW_HEX_COLOR_RE);
        if (hexMatches) rawHexCount += hexMatches.length;
      }

      if (propLower === "transition" && /\ballow-discrete\b/i.test(decl.value)) {
        allowDiscreteShorthandCount += 1;
      }

      if (propLower === "transition" || propLower === "transition-property") {
        if (isNonColorTransitionValue(propLower, decl.value)) hasMotion = true;
      } else if (propLower === "animation" || propLower === "animation-name") {
        if (!/^(?:none|initial|inherit|unset|revert)$/i.test(decl.value.trim())) hasMotion = true;
      }

      if (decl.value.includes("var(--")) {
        for (const ref of extractCssVarRefs(decl.value)) {
          varRefs.push({ ...ref, prop: propLower });
        }
      }
    });
    if (hasBespokeTabChromeDecl) bespokeTabSelectedCount += 1;
  });

  // Also walk declarations directly inside at-rules like @theme { --color-x: ... } or @font-face
  ast.walkAtRules((atRule) => {
    const atName = atRule.name.toLowerCase();
    for (const node of atRule.nodes ?? []) {
      if (node.type !== "decl") continue;
      if (node.important) importantCount += 1;
      if (node.prop.startsWith("--")) {
        definedVars.add(node.prop);
        if (atName === "theme" || tokenFile) rootDefinedVars.add(node.prop);
      }
      if (!tokenFile && !MASK_AND_NON_COLOR_PROPS.has(node.prop.toLowerCase())) {
        const cleaned = stripUrlFunctions(stripCssComments(node.value));
        const hexMatches = cleaned.match(RAW_HEX_COLOR_RE);
        if (hexMatches) rawHexCount += hexMatches.length;
      }
      if (node.value.includes("var(--")) {
        for (const ref of extractCssVarRefs(node.value)) {
          varRefs.push({ ...ref, prop: node.prop.toLowerCase() });
        }
      }
    }
  });

  return {
    importantCount,
    legacyPrefixCount,
    rawHexCount,
    hasExplicitOverrideLayer,
    hasUnlayeredRules,
    silverThemeCount,
    allowDiscreteShorthandCount,
    missingReducedMotion: hasMotion && !hasReducedMotion,
    unguardedHoverCount,
    bespokeTabSelectedCount,
    definedVars,
    rootDefinedVars,
    varRefs,
  };
}

function collectJsDefinedVarsFromSource(source) {
  const vars = new Set();
  if (!source.includes("--")) return vars;
  for (const match of source.matchAll(/setProperty\(\s*["'`](--[a-zA-Z0-9_-]+)["'`]/g)) {
    vars.add(match[1]);
  }
  for (const match of source.matchAll(/["'`](--[a-zA-Z0-9_-]+)["'`]\s*:/g)) {
    vars.add(match[1]);
  }
  return vars;
}

function isInsideTechnicalJsxAttr(node, ts) {
  let curr = node.parent;
  while (curr) {
    if (ts.isJsxAttribute(curr)) {
      const attrName = curr.name.text;
      return NON_COPY_JSX_ATTRS.has(attrName);
    }
    if (ts.isBlock(curr) || ts.isFunctionLike(curr) || ts.isJsxElement(curr) || ts.isJsxSelfClosingElement(curr)) {
      return false;
    }
    curr = curr.parent;
  }
  return false;
}

function isTechnicalPathOrUrl(text) {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=-]+$/.test(trimmed)) return true;
  return false;
}

export function collectScriptVarRefsAndCopy(file, source, ts = require("typescript")) {
  const hasVar = source.includes("var(--");
  const checkCopy = !isTestSource(file) && FORBIDDEN_COPY_QUICK_RE.test(source);
  if (!hasVar && !checkCopy) {
    return { varRefs: [], localDefinedVars: new Set(), userCopyViolations: [] };
  }

  const kind = file.endsWith(".tsx")
    ? ts.ScriptKind.TSX
    : file.endsWith(".jsx")
      ? ts.ScriptKind.JSX
      : file.endsWith(".js") || file.endsWith(".mjs") || file.endsWith(".cjs")
        ? ts.ScriptKind.JS
        : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);

  const varRefs = [];
  const localDefinedVars = new Set();
  const userCopyViolations = [];

  function recordText(node, text, isCopyCandidate) {
    if (!text) return;
    if (hasVar && text.includes("--")) {
      // File-local Tailwind arbitrary custom properties `[--peek:1rem]` or embedded `<style>` declarations `--bg: #fff;`
      for (const m of text.matchAll(/(?:\[|[{;\s]|^)(--[a-zA-Z0-9_-]+)\s*:/gm)) {
        localDefinedVars.add(m[1]);
      }
    }
    if (hasVar && text.includes("var(--")) {
      // If node is TemplateHead or TemplateMiddle, skip trailing incomplete prefix ending with `-`
      const isTemplateChunk = ts.isTemplateHead(node) || ts.isTemplateMiddle(node);
      for (const ref of extractCssVarRefs(text)) {
        if (isTemplateChunk && ref.name.endsWith("-")) continue;
        varRefs.push(ref);
      }
    }
    if (checkCopy && isCopyCandidate && !isTechnicalPathOrUrl(text)) {
      for (const term of FORBIDDEN_USER_COPY_TERMS) {
        if (!text.includes(term)) continue;
        let idx = text.indexOf(term);
        while (idx !== -1) {
          const line = source.slice(0, node.getStart(sf)).split("\n").length;
          userCopyViolations.push({
            term,
            line,
            snippet: text.trim().replace(/\s+/g, " ").slice(0, 60),
          });
          idx = text.indexOf(term, idx + term.length);
        }
      }
    }
  }

  function visit(node, inDevLog = false) {
    if (
      ts.isImportDeclaration(node) ||
      ts.isExportDeclaration(node) ||
      ts.isImportEqualsDeclaration(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isTypeNode(node)
    ) {
      return;
    }

    let nextInDevLog = inDevLog;
    if (!inDevLog && ts.isCallExpression(node)) {
      const exprText = node.expression.getText(sf);
      if (/^(?:console|logger)\.|^(?:debugLog|devWarn)$/.test(exprText)) {
        nextInDevLog = true;
      }
    }

    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      const isPropKey =
        ts.isPropertyAssignment(node.parent) && node.parent.name === node;
      const copyAllowed = !nextInDevLog && !isPropKey && !isInsideTechnicalJsxAttr(node, ts);
      recordText(node, node.text, copyAllowed);
      return;
    }

    if (ts.isJsxText(node)) {
      recordText(node, node.getText(sf), !nextInDevLog);
      return;
    }

    ts.forEachChild(node, (child) => visit(child, nextInDevLog));
  }

  visit(sf, false);
  return { varRefs, localDefinedVars, userCopyViolations };
}

function isForbiddenPolyfillSpecifier(specifier) {
  return FORBIDDEN_POLYFILLS.some((pkg) => specifier === pkg || specifier.startsWith(`${pkg}/`));
}

function collectManifestPolyfillViolations(repoRoot, staged, read) {
  const violations = [];
  for (const manifest of PACKAGE_MANIFESTS) {
    let raw = null;
    if (staged) {
      try {
        raw = read(manifest);
      } catch {
        continue;
      }
    } else {
      const abs = path.join(repoRoot, manifest);
      if (!fs.existsSync(abs)) continue;
      raw = fs.readFileSync(abs, "utf8");
    }
    if (!raw) continue;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }
    for (const section of ["dependencies", "devDependencies", "optionalDependencies"]) {
      const deps = parsed?.[section];
      if (!deps || typeof deps !== "object") continue;
      for (const name of Object.keys(deps)) {
        if (isForbiddenPolyfillSpecifier(name)) {
          violations.push({
            kind: "no-legacy-polyfill",
            file: manifest,
            line: 1,
            specifier: name,
            key: `no-legacy-polyfill|${manifest}|${name}`,
            message: `Baseline 2024+ 禁止引入旧浏览器垫片依赖（${section}.${name}）`,
          });
        }
      }
    }
  }
  return violations;
}

function collectNamingViolations(files, cssFiles, rendererDirExceptions) {
  const errors = [];
  const seenDirs = new Set();
  for (const file of files) {
    const match = file.match(/^web\/src\/renderers\/([^/]+)\//);
    if (!match) continue;
    const dir = match[1];
    if (seenDirs.has(dir)) continue;
    seenDirs.add(dir);
    if (!KEBAB_SEGMENT_RE.test(dir) && !rendererDirExceptions.has(dir)) {
      errors.push({
        file: `web/src/renderers/${dir}/`,
        message: `技法渲染目录 "${dir}" 必须使用 kebab-case 命名`,
      });
    }
  }
  for (const file of cssFiles) {
    const match = file.match(/^web\/src\/styles\/modules\/(.+)$/);
    if (!match) continue;
    const parts = match[1].split("/");
    const invalid = parts.some((part, index) =>
      index === parts.length - 1 ? !KEBAB_SEGMENT_RE.test(part.replace(/\.css$/, "")) : !KEBAB_SEGMENT_RE.test(part),
    );
    if (invalid) {
      errors.push({
        file,
        message: `技法样式路径 "${file}" 必须使用 kebab-case 命名`,
      });
    }
  }
  return errors;
}

function resolveImportTarget(importerFile, specifier) {
  if (specifier.startsWith("@/")) return path.posix.normalize(`web/src/${specifier.slice(2)}`);
  if (specifier.startsWith("/src/")) return path.posix.normalize(`web${specifier}`);
  if (specifier.startsWith(".")) return path.posix.normalize(path.posix.join(path.posix.dirname(importerFile), specifier));
  return specifier;
}

function extractSpecifiers(file, source, ts) {
  const tree = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found = [];
  function visit(node) {
    let spec = null;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      spec = node.moduleSpecifier;
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      spec = node.moduleReference.expression;
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require"))
    ) {
      spec = node.arguments[0] ?? null;
    }
    if (spec && ts.isStringLiteralLike(spec)) {
      const line = source.slice(0, spec.getStart(tree)).split("\n").length;
      found.push({ specifier: spec.text, line });
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return found;
}

function collectLegacyCssLayerViolations(repoRoot, staged, stagedMap, read) {
  const violations = [];
  const legacyScriptExists = staged
    ? (stagedMap?.has(LEGACY_CSS_LAYER_SCRIPT) && stagedMap.get(LEGACY_CSS_LAYER_SCRIPT) !== "D") ||
      (!stagedMap?.has(LEGACY_CSS_LAYER_SCRIPT) && fs.existsSync(path.join(repoRoot, LEGACY_CSS_LAYER_SCRIPT)))
    : fs.existsSync(path.join(repoRoot, LEGACY_CSS_LAYER_SCRIPT));
  if (legacyScriptExists) {
    violations.push({
      kind: "no-legacy-css-layer",
      file: LEGACY_CSS_LAYER_SCRIPT,
      line: 1,
      specifier: LEGACY_CSS_LAYER_SCRIPT,
      key: `no-legacy-css-layer|${LEGACY_CSS_LAYER_SCRIPT}`,
      message: "已退役的 legacy-css-layer.ts 禁止恢复，所有 CSS 必须显式归入标准四层 @layer。",
    });
  }
  const viteConfigExists = staged
    ? (stagedMap?.has(WEB_VITE_CONFIG_FILE) && stagedMap.get(WEB_VITE_CONFIG_FILE) !== "D") ||
      (!stagedMap?.has(WEB_VITE_CONFIG_FILE) && fs.existsSync(path.join(repoRoot, WEB_VITE_CONFIG_FILE)))
    : fs.existsSync(path.join(repoRoot, WEB_VITE_CONFIG_FILE));
  if (viteConfigExists) {
    const viteSrc = read(WEB_VITE_CONFIG_FILE);
    if (/\blegacyCssLayerPlugin\b|legacy-css-layer/.test(viteSrc)) {
      violations.push({
        kind: "no-legacy-css-layer",
        file: WEB_VITE_CONFIG_FILE,
        line: 1,
        specifier: "legacyCssLayerPlugin",
        key: `no-legacy-css-layer|${WEB_VITE_CONFIG_FILE}`,
        message: "web/vite.config.ts 禁止重新挂载已退役的 legacyCssLayerPlugin。",
      });
    }
  }
  return violations;
}

export function countExplicitAnyAst(file, source, ts = require("typescript")) {
  if (isTestSource(file) || !/\bany\b/.test(source)) return 0;
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  let count = 0;
  function visit(node) {
    if (node.kind === ts.SyntaxKind.AnyKeyword) count += 1;
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return count;
}

function collectBoundaryViolations(file, source, ts) {
  const violations = [];
  const specs = extractSpecifiers(file, source, ts);
  for (const { specifier, line } of specs) {
    if (isForbiddenPolyfillSpecifier(specifier)) {
      violations.push({
        kind: "no-legacy-polyfill",
        file,
        line,
        specifier,
        key: `no-legacy-polyfill|${file}|${specifier}`,
        message: `Baseline 2024+ 禁止导入旧浏览器垫片（${specifier}）`,
      });
    }
    const resolved = resolveImportTarget(file, specifier);
    if (RETIRED_UI_WRAPPER_RE.test(resolved)) {
      violations.push({
        kind: "retired-ui-wrapper",
        file,
        line,
        specifier,
        key: `retired-ui-wrapper|${file}|${resolved}`,
        message: `禁止导入已退役的重复 UI 包装层（${specifier}），请统一从 @/components/ui/* 导入原子原语。`,
      });
    }
    if (file.startsWith("web/src/platform/")) {
      if (specifier === "react" || specifier === "react-dom" || specifier.startsWith("react/") || UI_OR_FEATURE_PATH.test(resolved)) {
        violations.push({
          kind: "platform-no-ui",
          file,
          line,
          specifier,
          key: `platform-no-ui|${file}|${specifier}`,
          message: `web/src/platform/** 禁止依赖 React 或 UI 层（${specifier}）`,
        });
      }
    }
    if (file.startsWith("web/src/hooks/")) {
      if (HOOK_FORBIDDEN_PATH.test(resolved)) {
        violations.push({
          kind: "hooks-no-feature",
          file,
          line,
          specifier,
          key: `hooks-no-feature|${file}|${specifier}`,
          message: `web/src/hooks/** 属于共享 Hook 层，禁止反向依赖业务/页面模块（${specifier}）`,
        });
      }
    }
    if (file.startsWith("web/src/") && !file.startsWith("web/src/renderers/astro/")) {
      if (resolved.endsWith("/ChartCompareBar") || specifier.endsWith("ChartCompareBar")) {
        violations.push({
          kind: "astro-only-compare-bar",
          file,
          line,
          specifier,
          key: `astro-only-compare-bar|${file}|${specifier}`,
          message: `ChartCompareBar 仅允许西洋占星工作台（web/src/renderers/astro/）导入，禁止跨技法串台（${specifier}）`,
        });
      }
      if (resolved.endsWith("/ChronometerScrubber") || specifier.endsWith("ChronometerScrubber")) {
        violations.push({
          kind: "astro-only-chronometer",
          file,
          line,
          specifier,
          key: `astro-only-chronometer|${file}|${specifier}`,
          message: `ChronometerScrubber 仅允许西洋占星工作台（web/src/renderers/astro/）导入，禁止跨技法串台（${specifier}）`,
        });
      }
    }
    const fromRendererDir = file.match(/^web\/src\/renderers\/([^/]+)\//)?.[1];
    if (fromRendererDir && !SHARED_RENDERER_DIRS.has(fromRendererDir) && !MULTI_TECHNIQUE_RENDERER_HOSTS.has(fromRendererDir)) {
      const fromFamily = RENDERER_FAMILY[fromRendererDir] ?? fromRendererDir;
      if (fromFamily !== "astro") {
        if (
          resolved.startsWith("web/src/direction/") ||
          resolved.startsWith("web/src/renderers/astroSettings/chartDisplayStore")
        ) {
          violations.push({
            kind: "non-astro-display-store-leak",
            file,
            line,
            specifier,
            key: `non-astro-display-store-leak|${file}|${resolved}`,
            message: `非西洋占星渲染器（${fromRendererDir}）禁止直接依赖西占推运/显示配置存储（${specifier}）`,
          });
        }
      }
      const toRendererDir = resolved.match(/^web\/src\/renderers\/([^/]+)\//)?.[1];
      if (
        toRendererDir &&
        toRendererDir !== fromRendererDir &&
        !SHARED_RENDERER_DIRS.has(toRendererDir) &&
        !MULTI_TECHNIQUE_RENDERER_HOSTS.has(toRendererDir)
      ) {
        const toFamily = RENDERER_FAMILY[toRendererDir] ?? toRendererDir;
        if (fromFamily !== toFamily) {
          const allowed = CROSS_FAMILY_IMPORT_ALLOWLIST.some(
            (entry) => entry.fromDir === fromRendererDir && resolved.startsWith(entry.targetPrefix),
          );
          if (!allowed) {
            violations.push({
              kind: "cross-technique-renderer-import",
              file,
              line,
              specifier,
              key: `cross-technique-renderer-import|${file}|${resolved}`,
              message: `禁止跨技法家族直接互相导入渲染器/样式（${fromRendererDir}[${fromFamily}] -> ${toRendererDir}[${toFamily}]：${specifier}），请抽离到 web/src/renderers/shared/`,
            });
          }
        }
      }
    }
    for (const slice of INTERNAL_SLICES) {
      if (resolved.startsWith(slice.prefix)) {
        const allowed = slice.allowedImporters.some((pattern) => pattern.test(file));
        if (!allowed) {
          violations.push({
            kind: "slice-encapsulation",
            file,
            line,
            specifier,
            key: `slice-encapsulation|${file}|${resolved}`,
            message: `禁止跨领域深层导入内部切片 ${slice.label}（请走所属领域公开入口）`,
          });
        }
      }
    }
  }
  if (/^web\/src\/components\/workbench\/(?:ChartCompareBar|ChronometerScrubber)\./.test(file)) {
    violations.push({
      kind: "astro-only-widget-location",
      file,
      line: 1,
      specifier: file,
      key: `astro-only-widget-location|${file}`,
      message: "ChartCompareBar / ChronometerScrubber 属于西洋占星专用控件，必须位于 web/src/renderers/astro/，禁止放回共享 workbench 目录",
    });
  }
  const tooltipDir = file.match(/^web\/src\/renderers\/(bazi|ziwei|qizheng|astro)\//)?.[1];
  if (tooltipDir) {
    const expectedDomain = STUDIO_TOOLTIP_DOMAIN[tooltipDir];
    const tagRe = /<TermTooltip\b[\s\S]*?>/g;
    let m;
    while ((m = tagRe.exec(source))) {
      const tag = m[0];
      const domainMatch = tag.match(/\bdomain\s*=\s*(?:"([^"]+)"|'([^']+)'|\{\s*["']([^"']+)["']\s*\})/);
      const actualDomain = domainMatch?.[1] ?? domainMatch?.[2] ?? domainMatch?.[3];
      if (actualDomain !== expectedDomain) {
        const line = source.slice(0, m.index).split("\n").length;
        violations.push({
          kind: "term-tooltip-domain-required",
          file,
          line,
          specifier: tag.slice(0, 60),
          key: `term-tooltip-domain-required|${file}|L${line}`,
          message: `${tooltipDir} 工作室中的 <TermTooltip> 必须显式指定 domain="${expectedDomain}"（当前：${actualDomain ?? "未指定"}），防止同名术语跨体系串词`,
        });
      }
    }
  }
  if (
    file === "web/src/profile/ProfileModal.tsx" &&
    source.includes("<DateTimePickerModal") &&
    !/allowTrueSolarTime\s*=\s*\{\s*false\s*\}/.test(source)
  ) {
    violations.push({
      kind: "profile-modal-no-true-solar-time",
      file,
      line: 1,
      specifier: "allowTrueSolarTime={false}",
      key: `profile-modal-no-true-solar-time|${file}`,
      message: "个人档案编辑器中的 DateTimePickerModal 必须固定 allowTrueSolarTime={false}，禁止将真太阳时写回钟表出生档案",
    });
  }
  if (
    MENU_AWARE_CAPABILITY_FILES.has(file) &&
    (!source.includes("resolveTechniqueCapabilities") || !/\bmenuId\s*:/.test(source))
  ) {
    violations.push({
      kind: "capability-menu-aware",
      file,
      line: 1,
      specifier: "resolveTechniqueCapabilities({ menuId, ... })",
      key: `capability-menu-aware|${file}`,
      message: `${file} 必须经由 resolveTechniqueCapabilities({ menuId, ... }) 按主菜单/子页解析技法能力，禁止退化为仅按 kind 猜测`,
    });
  }
  if (
    (file === "web/src/pages/technique/TechniqueInput.tsx" || file === "web/src/shell/TopBarActions.tsx") &&
    /\bEVENT_CHART_KINDS\b/.test(source)
  ) {
    violations.push({
      kind: "no-scattered-event-kind-list",
      file,
      line: 1,
      specifier: "EVENT_CHART_KINDS",
      key: `no-scattered-event-kind-list|${file}`,
      message: "禁止在共享工作台外壳中硬编码 EVENT_CHART_KINDS，请统一通过 design/techniqueCapabilities.ts 解析能力",
    });
  }
  if (
    [
      "web/src/app/useAppCalculationActions.ts",
      "web/src/platform/aiExport.ts",
      "web/src/aiTechniqueContext.ts",
    ].includes(file) &&
    !source.includes("usesAstroHouseZodiac")
  ) {
    violations.push({
      kind: "astro-calib-capability-gated",
      file,
      line: 1,
      specifier: "usesAstroHouseZodiac",
      key: `astro-calib-capability-gated|${file}`,
      message: "必须经由 resolveTechniqueCapabilities().usesAstroHouseZodiac 门控 hsys/zodiacal 读写与导出",
    });
  }
  const checkUnifiedTabs = /^web\/src\/(?:renderers|pages|direction|ai)\/.*\.tsx$/.test(file);
  const checkUnifiedUi =
    !isTestSource(file) &&
    /^web\/src\/.*\.tsx$/.test(file) &&
    !file.startsWith("web/src/components/ui/") &&
    !file.startsWith("web/src/platform/");
  if (checkUnifiedTabs || checkUnifiedUi) {
    const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const getStaticAttrText = (attrs, attrName) => {
      for (const prop of attrs.properties) {
        if (!ts.isJsxAttribute(prop) || prop.name.getText(sf) !== attrName || !prop.initializer) continue;
        if (ts.isStringLiteral(prop.initializer)) return prop.initializer.text;
        if (
          ts.isJsxExpression(prop.initializer) &&
          prop.initializer.expression &&
          (ts.isStringLiteral(prop.initializer.expression) ||
            ts.isNoSubstitutionTemplateLiteral(prop.initializer.expression))
        ) {
          return prop.initializer.expression.text;
        }
        return "__DYNAMIC__";
      }
      return null;
    };
    const visitJsx = (node) => {
      if (checkUnifiedTabs && ts.isJsxAttribute(node) && node.name.getText(sf) === "role" && node.initializer) {
        let roleValue = null;
        if (ts.isStringLiteral(node.initializer)) {
          roleValue = node.initializer.text;
        } else if (
          ts.isJsxExpression(node.initializer) &&
          node.initializer.expression &&
          (ts.isStringLiteral(node.initializer.expression) ||
            ts.isNoSubstitutionTemplateLiteral(node.initializer.expression))
        ) {
          roleValue = node.initializer.expression.text;
        }
        if (roleValue === "tablist" || roleValue === "tab") {
          const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
          violations.push({
            kind: "unified-tabs-guardrail",
            file,
            line,
            specifier: `role="${roleValue}"`,
            key: `unified-tabs-guardrail|${file}|L${line}|${roleValue}`,
            message: `禁止手写原生 role="${roleValue}" 标签栏，请改用共享 Tabs / TabsList / TabNavigation / InspectorTabStrip / DeckTabBar / TabPanelGroup`,
          });
        }
      }
      if (checkUnifiedUi && (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node))) {
        const tag = node.tagName.getText(sf);
        if (tag === "select" || tag === "textarea") {
          const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
          const replacement = tag === "select" ? "NativeSelect / Select / FieldSelect" : "Textarea";
          violations.push({
            kind: "unified-ui-primitives-guardrail",
            file,
            line,
            specifier: `<${tag}>`,
            key: `unified-ui-primitives-guardrail|${file}|L${line}|${tag}`,
            message: `禁止在业务组件中直接使用裸 <${tag}>，请改用统一原语 ${replacement}（@/components/ui/*）。`,
          });
        } else if (tag === "input") {
          const inputType = getStaticAttrText(node.attributes, "type");
          if (inputType === null || !ALLOWED_NATIVE_INPUT_TYPES.has(inputType)) {
            const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
            violations.push({
              kind: "unified-ui-primitives-guardrail",
              file,
              line,
              specifier: `<input type="${inputType ?? "text"}">`,
              key: `unified-ui-primitives-guardrail|${file}|L${line}|input`,
              message: `禁止在业务组件中直接使用裸文本/搜索/数字/日期 <input>，请改用统一原语 Input / SearchField / NumberField（@/components/ui/*）。`,
            });
          }
        } else if (tag === "table" && !NON_DATA_TABLE_ALLOWLIST.has(file)) {
          const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
          violations.push({
            kind: "unified-ui-primitives-guardrail",
            file,
            line,
            specifier: "<table>",
            key: `unified-ui-primitives-guardrail|${file}|L${line}|table`,
            message: "禁止在业务组件中直接使用裸数据 <table>，请改用统一原语 Table / ResultTable（@/components/ui/table）。",
          });
        }
      }
      ts.forEachChild(node, visitJsx);
    };
    visitJsx(sf);
  }
  return violations;
}

function walkFiles(repoRoot, dirRel, predicate) {
  const abs = path.join(repoRoot, dirRel);
  if (!fs.existsSync(abs)) return [];
  const out = [];
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = `${dirRel}/${entry.name}`;
    if (entry.isDirectory()) out.push(...walkFiles(repoRoot, rel, predicate));
    else if (predicate(rel)) out.push(rel);
  }
  return out;
}

function collectStaleBaselineFiles(repoRoot, baseline) {
  const referenced = new Set();
  const mapFields = [
    "sizeRatchet",
    "cssImportantRatchet",
    "cssLegacyPrefixRatchet",
    "cssRawHexRatchet",
    "undefinedCssVarRatchet",
    "cssSilverThemeRatchet",
    "cssAllowDiscreteRatchet",
    "cssUnguardedHoverRatchet",
    "userCopyRatchet",
    "explicitAnyRatchet",
  ];
  for (const field of mapFields) {
    const obj = baseline?.[field];
    if (obj && typeof obj === "object") {
      for (const file of Object.keys(obj)) referenced.add(file);
    }
  }
  for (const entry of baseline?.cssReducedMotionExceptions ?? []) {
    referenced.add(entry);
  }
  for (const key of baseline?.boundaryExceptions ?? []) {
    const parts = String(key).split("|");
    if (parts[1]) referenced.add(parts[1]);
  }
  return [...referenced]
    .filter((file) => !fs.existsSync(path.join(repoRoot, file)))
    .sort((a, b) => a.localeCompare(b));
}

function sortNumericMap(map) {
  const out = {};
  for (const [file, count] of [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (count > 0) out[file] = count;
  }
  return out;
}

export function auditArchitecture({ repoRoot = root, staged = false, writeBaseline = false } = {}) {
  if (staged && writeBaseline) throw new Error("暂存检查只读，不能同时写入基线。");
  const ts = require("typescript");
  let files;
  let scriptFiles;
  let cssFiles;
  let read;
  let stagedMap = null;

  if (staged) {
    const changes = gitChanges(repoRoot, { staged: true });
    stagedMap = new Map(changes.map((c) => [c.path, c.status]));
    const policyFiles = new Set([
      baselineFile,
      "scripts/audit/check-architecture.mjs",
      INDEX_HTML_FILE,
      TAILWIND_CSS_FILE,
      LEGACY_CSS_LAYER_SCRIPT,
      WEB_VITE_CONFIG_FILE,
      ...PACKAGE_MANIFESTS,
    ]);
    if (!changes.some((c) => isScriptSource(c.path) || isCssSource(c.path) || policyFiles.has(c.path))) {
      return {
        checked: false,
        files: 0,
        cssFiles: 0,
        sizeErrors: [],
        boundaryErrors: [],
        cssImportantErrors: [],
        cssLegacyPrefixErrors: [],
        cssRawHexErrors: [],
        cssOverrideLayerErrors: [],
        cssUnlayeredErrors: [],
        unifiedTabsCssErrors: [],
        layerParityErrors: [],
        undefinedCssVarErrors: [],
        cssSilverThemeErrors: [],
        cssAllowDiscreteErrors: [],
        cssReducedMotionErrors: [],
        cssUnguardedHoverErrors: [],
        zeroCssDebtErrors: [],
        explicitAnyErrors: [],
        userCopyErrors: [],
        staleBaselineErrors: [],
        namingErrors: [],
        tightenCount: 0,
      };
    }
    read = (file) => {
      const status = stagedMap.get(file);
      if (status && status !== "D") return gitOutput(repoRoot, ["cat-file", "blob", `:${file}`]);
      return fs.readFileSync(path.join(repoRoot, file), "utf8");
    };
    files = changes.filter((c) => c.status !== "D" && isTsSource(c.path)).map((c) => c.path);
    scriptFiles = changes.filter((c) => c.status !== "D" && isScriptSource(c.path)).map((c) => c.path);
    cssFiles = changes.filter((c) => c.status !== "D" && isCssSource(c.path)).map((c) => c.path);
  } else {
    read = (file) => fs.readFileSync(path.join(repoRoot, file), "utf8");
    files = [...walkFiles(repoRoot, "web/src", isTsSource), ...walkFiles(repoRoot, "site/src", isTsSource)];
    scriptFiles = [...walkFiles(repoRoot, "web/src", isScriptSource), ...walkFiles(repoRoot, "site/src", isScriptSource)];
    cssFiles = CSS_ROOTS.flatMap((dir) => walkFiles(repoRoot, dir, isCssSource));
  }

  // Cascade layer parity check (web/index.html vs web/src/styles/tailwind.css)
  let layerParityErrors = [];
  const hasIndexHtml =
    (stagedMap?.has(INDEX_HTML_FILE) && stagedMap.get(INDEX_HTML_FILE) !== "D") ||
    fs.existsSync(path.join(repoRoot, INDEX_HTML_FILE));
  const hasTailwindCss =
    (stagedMap?.has(TAILWIND_CSS_FILE) && stagedMap.get(TAILWIND_CSS_FILE) !== "D") ||
    fs.existsSync(path.join(repoRoot, TAILWIND_CSS_FILE));
  if (hasIndexHtml && hasTailwindCss) {
    layerParityErrors = checkCascadeLayerParity(read(INDEX_HTML_FILE), read(TAILWIND_CSS_FILE));
  }

  // Collect all CSS & JS custom property definitions across the repo so undefined var(--*) check is accurate even in --staged mode
  const allRepoCssFiles = staged
    ? [
        ...new Set([
          ...CSS_ROOTS.flatMap((dir) => walkFiles(repoRoot, dir, isCssSource)),
          ...cssFiles,
        ]),
      ].filter((f) => stagedMap.get(f) !== "D")
    : cssFiles;

  const allRepoScriptFiles = staged
    ? [
        ...new Set([
          ...walkFiles(repoRoot, "web/src", isScriptSource),
          ...walkFiles(repoRoot, "site/src", isScriptSource),
          ...walkFiles(repoRoot, "shared", (f) => /\.[cm]?[jt]sx?$/.test(f) && !f.endsWith(".d.ts")),
          ...scriptFiles,
        ]),
      ].filter((f) => stagedMap.get(f) !== "D")
    : [
        ...scriptFiles,
        ...walkFiles(repoRoot, "shared", (f) => /\.[cm]?[jt]sx?$/.test(f) && !f.endsWith(".d.ts")),
      ];

  const cssAnalysisCache = new Map();
  const allCssDefinedVars = new Set();
  const rootCssDefinedVars = new Set();
  for (const file of allRepoCssFiles) {
    const analysis = analyzeCssFile(read(file), file);
    cssAnalysisCache.set(file, analysis);
    for (const v of analysis.definedVars) allCssDefinedVars.add(v);
    for (const v of analysis.rootDefinedVars) rootCssDefinedVars.add(v);
  }

  const jsDefinedVars = new Set();
  for (const file of allRepoScriptFiles) {
    for (const v of collectJsDefinedVarsFromSource(read(file))) jsDefinedVars.add(v);
  }

  const lineCounts = new Map();
  const explicitAnyCounts = new Map();
  const boundaryViolations = [
    ...collectManifestPolyfillViolations(repoRoot, staged, read),
    ...collectLegacyCssLayerViolations(repoRoot, staged, stagedMap, read),
  ];
  const tsFileSet = new Set(files);
  const undefinedCssVarCounts = new Map();
  const undefinedCssVarSamples = new Map();
  const userCopyCounts = new Map();
  const userCopySamples = new Map();

  for (const file of scriptFiles) {
    const source = read(file);
    if (tsFileSet.has(file)) {
      if (isWebTsSource(file)) {
        const lines = source.length === 0 ? 0 : source.split(/\r?\n/).length;
        lineCounts.set(file, lines);
      }
      if (!isTestSource(file)) {
        explicitAnyCounts.set(file, countExplicitAnyAst(file, source, ts));
      }
      boundaryViolations.push(...collectBoundaryViolations(file, source, ts));
    }

    const { varRefs, localDefinedVars, userCopyViolations } = collectScriptVarRefsAndCopy(file, source, ts);
    if (varRefs.length > 0) {
      let undefCount = 0;
      const samples = new Set();
      for (const ref of varRefs) {
        if (isKnownDynamicCssVar(ref.name)) continue;
        if (localDefinedVars.has(ref.name)) continue;
        if (isDeadLegacyCssVar(ref.name)) {
          if (!rootCssDefinedVars.has(ref.name)) {
            undefCount += 1;
            samples.add(ref.name);
          }
          continue;
        }
        if (!allCssDefinedVars.has(ref.name) && !jsDefinedVars.has(ref.name)) {
          undefCount += 1;
          samples.add(ref.name);
        }
      }
      if (undefCount > 0) {
        undefinedCssVarCounts.set(file, undefCount);
        undefinedCssVarSamples.set(file, [...samples].slice(0, 8));
      } else {
        undefinedCssVarCounts.set(file, 0);
      }
    } else {
      undefinedCssVarCounts.set(file, 0);
    }

    if (!isTestSource(file)) {
      userCopyCounts.set(file, userCopyViolations.length);
      if (userCopyViolations.length > 0) {
        userCopySamples.set(
          file,
          userCopyViolations.slice(0, 3).map((v) => `L${v.line}[${v.term}]"${v.snippet}"`),
        );
      }
    }
  }

  const cssImportantCounts = new Map();
  const cssLegacyPrefixCounts = new Map();
  const cssRawHexCounts = new Map();
  const cssOverrideLayerErrors = [];
  const cssUnlayeredErrors = [];
  const unifiedTabsCssErrors = [];
  const cssSilverThemeCounts = new Map();
  const cssAllowDiscreteCounts = new Map();
  const cssMissingReducedMotionFiles = new Set();
  const cssUnguardedHoverCounts = new Map();

  for (const file of cssFiles) {
    const analysis = cssAnalysisCache.get(file) ?? analyzeCssFile(read(file), file);
    cssImportantCounts.set(file, analysis.importantCount);
    cssSilverThemeCounts.set(file, analysis.silverThemeCount);
    cssAllowDiscreteCounts.set(file, analysis.allowDiscreteShorthandCount);
    cssUnguardedHoverCounts.set(file, analysis.unguardedHoverCount);
    if (analysis.missingReducedMotion) cssMissingReducedMotionFiles.add(file);

    let undefCount = 0;
    const undefNames = new Set();
    for (const ref of analysis.varRefs) {
      if (isKnownDynamicCssVar(ref.name)) continue;
      if (isDeadLegacyCssVar(ref.name)) {
        if (!rootCssDefinedVars.has(ref.name) && !analysis.definedVars.has(ref.name)) {
          undefCount += 1;
          undefNames.add(ref.name);
        }
        continue;
      }
      if (!allCssDefinedVars.has(ref.name) && !jsDefinedVars.has(ref.name)) {
        undefCount += 1;
        undefNames.add(ref.name);
      }
    }
    undefinedCssVarCounts.set(file, undefCount);
    if (undefNames.size > 0) undefinedCssVarSamples.set(file, [...undefNames].slice(0, 8));

    if (analysis.hasExplicitOverrideLayer) {
      cssOverrideLayerErrors.push({
        file,
        message: "禁止使用已退役的 `@layer legacy` / `domain` / `overrides`，请统一归入标准四层（tokens / base / components / utilities）。",
      });
    }
    if (!LAYER_EXEMPT_CSS_FILES.has(file) && analysis.hasUnlayeredRules) {
      cssUnlayeredErrors.push({
        file,
        message: "样式表存在未包裹在 `@layer` 中的顶层规则（会破坏 Tailwind v4 utilities 优先级），请显式包裹于 `@layer tokens|base|components`。",
      });
    }
    if (file.startsWith("web/src/")) {
      cssLegacyPrefixCounts.set(file, analysis.legacyPrefixCount);
      if (!isTokenDefinitionCss(file)) {
        cssRawHexCounts.set(file, analysis.rawHexCount);
      }
      if (
        /^web\/src\/(?:styles\/modules|renderers)\//.test(file) &&
        analysis.bespokeTabSelectedCount > 0
      ) {
        unifiedTabsCssErrors.push({
          file,
          count: analysis.bespokeTabSelectedCount,
          message: `检测到 ${analysis.bespokeTabSelectedCount} 处对横向 [role="tab"]/.xy-shared-tab 激活态的独立 background/border 覆写 — 请由 styles/v2/tabs.css 统一承载视觉规范。`,
        });
      }
    }
  }

  const baselinePath = path.join(repoRoot, baselineFile);
  if (writeBaseline) {
    const sizeRatchet = {};
    for (const [file, lines] of [...lineCounts.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const cap = isDataOrHelpDocModule(file) ? DATA_DOC_MAX_LINES : DEFAULT_MAX_LINES;
      if (lines > cap) sizeRatchet[file] = lines;
    }
    const boundaryExceptions = [...new Set(boundaryViolations.map((v) => v.key))].sort();
    const cssImportantRatchet = sortNumericMap(cssImportantCounts);
    const cssLegacyPrefixRatchet = sortNumericMap(cssLegacyPrefixCounts);
    const cssRawHexRatchet = sortNumericMap(cssRawHexCounts);
    const undefinedCssVarRatchet = sortNumericMap(undefinedCssVarCounts);
    const cssSilverThemeRatchet = sortNumericMap(cssSilverThemeCounts);
    const cssAllowDiscreteRatchet = sortNumericMap(cssAllowDiscreteCounts);
    const cssReducedMotionExceptions = [...cssMissingReducedMotionFiles].sort((a, b) => a.localeCompare(b));
    const cssUnguardedHoverRatchet = sortNumericMap(cssUnguardedHoverCounts);
    const userCopyRatchet = sortNumericMap(userCopyCounts);
    const explicitAnyRatchet = sortNumericMap(
      new Map([...explicitAnyCounts.entries()].filter(([file]) => !ZERO_ANY_PREFIXES.some((p) => file.startsWith(p)))),
    );
    const enforceZeroCssDebt =
      Object.keys(cssImportantRatchet).length === 0 &&
      Object.keys(cssLegacyPrefixRatchet).length === 0 &&
      Object.keys(cssRawHexRatchet).length === 0 &&
      Object.keys(undefinedCssVarRatchet).length === 0 &&
      Object.keys(cssSilverThemeRatchet).length === 0 &&
      Object.keys(cssAllowDiscreteRatchet).length === 0 &&
      cssReducedMotionExceptions.length === 0 &&
      Object.keys(cssUnguardedHoverRatchet).length === 0;

    const rendererDirExceptions = [...new Set(
      files
        .map((f) => f.match(/^web\/src\/renderers\/([^/]+)\//)?.[1])
        .filter((d) => d && !KEBAB_SEGMENT_RE.test(d)),
    )].sort();

    const payload = {
      defaultMaxLines: DEFAULT_MAX_LINES,
      dataDocMaxLines: DATA_DOC_MAX_LINES,
      enforceZeroCssDebt,
      sizeRatchet,
      boundaryExceptions,
      cssImportantRatchet,
      cssLegacyPrefixRatchet,
      cssRawHexRatchet,
      undefinedCssVarRatchet,
      cssSilverThemeRatchet,
      cssAllowDiscreteRatchet,
      cssReducedMotionExceptions,
      cssUnguardedHoverRatchet,
      userCopyRatchet,
      explicitAnyRatchet,
      rendererDirExceptions,
    };
    fs.writeFileSync(baselinePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
    return {
      checked: true,
      files: files.length,
      cssFiles: cssFiles.length,
      ratchetedFiles: Object.keys(sizeRatchet).length,
      boundaryExceptions: boundaryExceptions.length,
      cssRatchetedFiles: Object.keys(cssImportantRatchet).length,
      cssTotalImportant: Object.values(cssImportantRatchet).reduce((a, b) => a + b, 0),
      cssLegacyPrefixFiles: Object.keys(cssLegacyPrefixRatchet).length,
      cssRawHexFiles: Object.keys(cssRawHexRatchet).length,
      undefinedCssVarFiles: Object.keys(undefinedCssVarRatchet).length,
      cssSilverThemeFiles: Object.keys(cssSilverThemeRatchet).length,
      cssAllowDiscreteFiles: Object.keys(cssAllowDiscreteRatchet).length,
      cssReducedMotionFiles: cssReducedMotionExceptions.length,
      cssUnguardedHoverFiles: Object.keys(cssUnguardedHoverRatchet).length,
      userCopyFiles: Object.keys(userCopyRatchet).length,
      explicitAnyFiles: Object.keys(explicitAnyRatchet).length,
      explicitAnyTotal: Object.values(explicitAnyRatchet).reduce((a, b) => a + b, 0),
      sizeErrors: [],
      boundaryErrors: [],
      cssImportantErrors: [],
      cssLegacyPrefixErrors: [],
      cssRawHexErrors: [],
      cssOverrideLayerErrors: [],
      cssUnlayeredErrors: [],
      unifiedTabsCssErrors: [],
      layerParityErrors: [],
      undefinedCssVarErrors: [],
      cssSilverThemeErrors: [],
      cssAllowDiscreteErrors: [],
      cssReducedMotionErrors: [],
      cssUnguardedHoverErrors: [],
      zeroCssDebtErrors: [],
      explicitAnyErrors: [],
      userCopyErrors: [],
      staleBaselineErrors: [],
      namingErrors: [],
      tightenCount: 0,
    };
  }

  const baseline = fs.existsSync(baselinePath)
    ? JSON.parse(fs.readFileSync(baselinePath, "utf8"))
    : {
        defaultMaxLines: DEFAULT_MAX_LINES,
        dataDocMaxLines: DATA_DOC_MAX_LINES,
        enforceZeroCssDebt: false,
        sizeRatchet: {},
        boundaryExceptions: [],
        cssImportantRatchet: {},
        cssLegacyPrefixRatchet: {},
        cssRawHexRatchet: {},
        undefinedCssVarRatchet: {},
        cssSilverThemeRatchet: {},
        cssAllowDiscreteRatchet: {},
        cssReducedMotionExceptions: [],
        cssUnguardedHoverRatchet: {},
        userCopyRatchet: {},
        explicitAnyRatchet: {},
        rendererDirExceptions: [],
      };

  const defaultMax = baseline.defaultMaxLines ?? DEFAULT_MAX_LINES;
  const dataDocMax = baseline.dataDocMaxLines ?? DATA_DOC_MAX_LINES;
  const ratchet = baseline.sizeRatchet ?? {};
  const allowedBoundaries = new Set(baseline.boundaryExceptions ?? []);
  const cssRatchet = baseline.cssImportantRatchet ?? {};
  const legacyPrefixRatchet = baseline.cssLegacyPrefixRatchet ?? {};
  const rawHexRatchet = baseline.cssRawHexRatchet ?? {};
  const undefinedVarRatchet = baseline.undefinedCssVarRatchet ?? {};
  const silverThemeRatchet = baseline.cssSilverThemeRatchet ?? {};
  const allowDiscreteRatchet = baseline.cssAllowDiscreteRatchet ?? {};
  const reducedMotionExceptions = new Set(baseline.cssReducedMotionExceptions ?? []);
  const unguardedHoverRatchet = baseline.cssUnguardedHoverRatchet ?? {};
  const userCopyRatchet = baseline.userCopyRatchet ?? {};
  const explicitAnyRatchet = baseline.explicitAnyRatchet ?? {};
  const rendererDirExceptions = new Set(baseline.rendererDirExceptions ?? []);

  let tightenCount = 0;

  const sizeErrors = [];
  for (const [file, lines] of lineCounts.entries()) {
    const roleCap = isDataOrHelpDocModule(file) ? dataDocMax : defaultMax;
    const limit = typeof ratchet[file] === "number" ? Math.max(ratchet[file], roleCap) : roleCap;
    if (lines > limit) {
      sizeErrors.push({
        file,
        lines,
        limit,
        isNew: typeof ratchet[file] !== "number",
      });
    } else if (typeof ratchet[file] === "number" && lines < ratchet[file]) {
      tightenCount += 1;
    }
  }

  function evalCountRatchet(countsMap, ratchetObj, extraFn = null) {
    const errors = [];
    for (const [file, count] of countsMap.entries()) {
      const limit = typeof ratchetObj[file] === "number" ? ratchetObj[file] : 0;
      if (count > limit) {
        errors.push({ file, count, limit, ...(extraFn ? extraFn(file) : {}) });
      } else if (typeof ratchetObj[file] === "number" && count < ratchetObj[file]) {
        tightenCount += 1;
      }
    }
    return errors;
  }

  const cssImportantErrors = evalCountRatchet(cssImportantCounts, cssRatchet);
  const cssLegacyPrefixErrors = evalCountRatchet(cssLegacyPrefixCounts, legacyPrefixRatchet);
  const cssRawHexErrors = evalCountRatchet(cssRawHexCounts, rawHexRatchet);
  const undefinedCssVarErrors = evalCountRatchet(undefinedCssVarCounts, undefinedVarRatchet, (file) => ({
    vars: undefinedCssVarSamples.get(file) ?? [],
  }));
  const cssSilverThemeErrors = evalCountRatchet(cssSilverThemeCounts, silverThemeRatchet);
  const cssAllowDiscreteErrors = evalCountRatchet(cssAllowDiscreteCounts, allowDiscreteRatchet);
  const cssUnguardedHoverErrors = evalCountRatchet(cssUnguardedHoverCounts, unguardedHoverRatchet);
  const userCopyErrors = evalCountRatchet(userCopyCounts, userCopyRatchet, (file) => ({
    samples: userCopySamples.get(file) ?? [],
  }));

  const explicitAnyErrors = [];
  for (const [file, count] of explicitAnyCounts.entries()) {
    const hardZero = ZERO_ANY_PREFIXES.some((prefix) => file.startsWith(prefix));
    const limit = hardZero ? 0 : typeof explicitAnyRatchet[file] === "number" ? explicitAnyRatchet[file] : 0;
    if (count > limit) {
      explicitAnyErrors.push({ file, count, limit, hardZero });
    } else if (!hardZero && typeof explicitAnyRatchet[file] === "number" && count < explicitAnyRatchet[file]) {
      tightenCount += 1;
    }
  }

  const zeroCssDebtErrors = [];
  if (baseline.enforceZeroCssDebt === true) {
    for (const field of CSS_DEBT_BASELINE_FIELDS) {
      const entries = Object.keys(baseline[field] ?? {});
      if (entries.length > 0) {
        zeroCssDebtErrors.push({
          file: baselineFile,
          field,
          count: entries.length,
          message: `已开启零 CSS 债务守卫（enforceZeroCssDebt），但 ${field} 含 ${entries.length} 条非零基线项（禁止退回 CSS 债务）。`,
        });
      }
    }
    if ((baseline.cssReducedMotionExceptions ?? []).length > 0) {
      zeroCssDebtErrors.push({
        file: baselineFile,
        field: "cssReducedMotionExceptions",
        count: baseline.cssReducedMotionExceptions.length,
        message: `已开启零 CSS 债务守卫（enforceZeroCssDebt），但 cssReducedMotionExceptions 含 ${baseline.cssReducedMotionExceptions.length} 条例外（禁止退回 CSS 债务）。`,
      });
    }
  }

  const cssReducedMotionErrors = [];
  for (const file of cssFiles) {
    const missing = cssMissingReducedMotionFiles.has(file);
    if (missing && !reducedMotionExceptions.has(file)) {
      cssReducedMotionErrors.push({
        file,
        message: "声明了 @keyframes 或非纯色 transition/animation，但缺少 @media (prefers-reduced-motion: ...) 适配。",
      });
    } else if (!missing && reducedMotionExceptions.has(file)) {
      tightenCount += 1;
    }
  }

  const staleBaselineErrors = staged
    ? []
    : collectStaleBaselineFiles(repoRoot, baseline).map((file) => ({
        file,
        message: `基线 ${baselineFile} 中包含已删除/不存在的幽灵文件条目，请运行 --write-baseline 清理。`,
      }));

  const boundaryErrors = boundaryViolations.filter((v) => !allowedBoundaries.has(v.key));
  const namingErrors = collectNamingViolations(files, cssFiles, rendererDirExceptions);

  return {
    checked: true,
    files: files.length,
    cssFiles: cssFiles.length,
    sizeErrors,
    boundaryErrors,
    cssImportantErrors,
    cssLegacyPrefixErrors,
    cssRawHexErrors,
    cssOverrideLayerErrors,
    cssUnlayeredErrors,
    unifiedTabsCssErrors,
    layerParityErrors,
    undefinedCssVarErrors,
    cssSilverThemeErrors,
    cssAllowDiscreteErrors,
    cssReducedMotionErrors,
    cssUnguardedHoverErrors,
    zeroCssDebtErrors,
    explicitAnyErrors,
    userCopyErrors,
    staleBaselineErrors,
    namingErrors,
    tightenCount,
  };
}

function main(argv) {
  const staged = argv.includes("--staged");
  const writeBaseline = argv.includes("--write-baseline") || argv.includes("--update-baseline");
  const result = auditArchitecture({ staged, writeBaseline });
  if (!result.checked) {
    console.log("架构守卫（暂存）：无 TS/TSX/CSS 源文件变动，跳过。");
    return;
  }
  if (writeBaseline) {
    console.log(
      `架构守卫基线已更新：扫描 ${result.files} 个 TS/TSX 与 ${result.cssFiles} 个 CSS 文件，` +
        `锁定 ${result.ratchetedFiles} 个存量超限文件、${result.boundaryExceptions} 条边界例外、` +
        `${result.cssRatchetedFiles} 份 CSS 共 ${result.cssTotalImportant} 处 !important、` +
        `${result.undefinedCssVarFiles} 份未定义 var(--*)、${result.cssReducedMotionFiles} 份缺失 reduced-motion、` +
        `${result.cssUnguardedHoverFiles} 份裸 :hover、${result.userCopyFiles} 份文案棘轮与 ` +
        `${result.explicitAnyFiles} 份文件共 ${result.explicitAnyTotal} 处显式 any。`,
    );
    return;
  }
  for (const err of result.layerParityErrors) {
    console.error(`${err.file}: [cascade-layer-parity] ${err.message}`);
  }
  for (const err of result.sizeErrors) {
    console.error(
      `${err.file}: ${err.lines} 行超出${err.isNew ? `新文件硬上限 ${err.limit} 行` : `棘轮上限 ${err.limit} 行`} — 请拆分职责保持模块精炼。`,
    );
  }
  for (const err of result.boundaryErrors) {
    console.error(`${err.file}:${err.line} [${err.kind}] ${err.message}`);
  }
  for (const err of result.cssImportantErrors) {
    console.error(
      `${err.file}: 检测到 ${err.count} 处 !important，超出上限 ${err.limit} — 禁止新增 !important，请用 @layer / 语义令牌 / Tailwind 工具类替代。`,
    );
  }
  for (const err of result.cssLegacyPrefixErrors) {
    console.error(
      `${err.file}: 检测到 ${err.count} 处遗留 CSS 前缀（xq-/lr-/vd-/qz-/zw-/bazi-v2-/ios26-），超出上限 ${err.limit} — 共享样式请使用 .xy-*，技法样式使用完整语义前缀。`,
    );
  }
  for (const err of result.cssRawHexErrors) {
    console.error(
      `${err.file}: 检测到 ${err.count} 处裸十六进制色值（#...），超出上限 ${err.limit} — 禁止硬编码色值或 var(--xy-*, #hex) 兜底，请直接使用语义令牌 var(--xy-*)。`,
    );
  }
  for (const err of result.cssOverrideLayerErrors) {
    console.error(`${err.file}: [four-layer-cascade] ${err.message}`);
  }
  for (const err of result.cssUnlayeredErrors) {
    console.error(`${err.file}: [four-layer-cascade] ${err.message}`);
  }
  for (const err of result.unifiedTabsCssErrors) {
    console.error(`${err.file}: [unified-tabs-guardrail] ${err.message}`);
  }
  for (const err of result.undefinedCssVarErrors) {
    console.error(
      `${err.file}: [undefined-css-var] 检测到 ${err.count} 处未定义 CSS 变量引用，超出上限 ${err.limit}（示例：${err.vars.join(", ")}）— 请改用已在令牌层定义的 var(--xy-*)。`,
    );
  }
  for (const err of result.cssSilverThemeErrors) {
    console.error(
      `${err.file}: [no-silver-theme] 检测到 ${err.count} 处已废弃的 data-theme="silver" 选择器，超出上限 ${err.limit} — 请改用 ink/paper/snow 主题令牌。`,
    );
  }
  for (const err of result.cssAllowDiscreteErrors) {
    console.error(
      `${err.file}: [no-allow-discrete-shorthand] 检测到 ${err.count} 处 transition 简写内使用 allow-discrete，超出上限 ${err.limit} — 请拆分为独立的 transition-behavior: allow-discrete; 声明。`,
    );
  }
  for (const err of result.cssReducedMotionErrors) {
    console.error(`${err.file}: [prefers-reduced-motion] ${err.message}`);
  }
  for (const err of result.cssUnguardedHoverErrors) {
    console.error(
      `${err.file}: [unguarded-hover] 检测到 ${err.count} 处未包在 @media (hover: hover) 内的 :hover 规则，超出上限 ${err.limit} — 防止触屏粘滞悬停态。`,
    );
  }
  for (const err of result.zeroCssDebtErrors) {
    console.error(`${err.file}: [zero-css-debt-ratchet] ${err.message}`);
  }
  for (const err of result.explicitAnyErrors) {
    console.error(
      `${err.file}: [strict-no-explicit-any] 检测到 ${err.count} 处显式 any，超出${err.hardZero ? "核心原语硬上限 0" : `棘轮上限 ${err.limit}`} — 请改用精确类型或 unknown + 类型守卫。`,
    );
  }
  for (const err of result.userCopyErrors) {
    console.error(
      `${err.file}: [user-copy-guardrail] 检测到 ${err.count} 处面向用户的禁用术语/敬语，超出上限 ${err.limit}（${err.samples.join("；")}）— 遵循 AGENTS.md 面向用户文案规范。`,
    );
  }
  for (const err of result.staleBaselineErrors) {
    console.error(`${err.file}: [stale-baseline] ${err.message}`);
  }
  for (const err of result.namingErrors) {
    console.error(`${err.file}: [technique-kebab-case] ${err.message}`);
  }
  const totalErrors =
    result.layerParityErrors.length +
    result.sizeErrors.length +
    result.boundaryErrors.length +
    result.cssImportantErrors.length +
    result.cssLegacyPrefixErrors.length +
    result.cssRawHexErrors.length +
    result.cssOverrideLayerErrors.length +
    result.cssUnlayeredErrors.length +
    result.unifiedTabsCssErrors.length +
    result.undefinedCssVarErrors.length +
    result.cssSilverThemeErrors.length +
    result.cssAllowDiscreteErrors.length +
    result.cssReducedMotionErrors.length +
    result.cssUnguardedHoverErrors.length +
    result.zeroCssDebtErrors.length +
    result.explicitAnyErrors.length +
    result.userCopyErrors.length +
    result.staleBaselineErrors.length +
    result.namingErrors.length;
  console.log(
    `架构守卫（${staged ? "暂存" : "全量"}）：检查 ${result.files} 个 TS/TSX 与 ${result.cssFiles} 个 CSS 文件，违规 ${totalErrors} 项。${result.tightenCount > 0 ? `（另有 ${result.tightenCount} 个文件已瘦身/减债，可运行 --write-baseline 收紧棘轮）` : ""}`,
  );
  if (totalErrors > 0) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
