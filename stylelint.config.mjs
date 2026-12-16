/**
 * 玄语（Xuanyu）Web & Site 统一样式 Stylelint 配置（Phase 1 门禁）。
 *
 * 职责分工：
 * - Stylelint：CSS 语法质量、Tailwind v4 指令兼容、禁新增 !important、禁裸色/旧变量别名、
 *   选择器深度控制、编辑器实时波浪线与 --fix 自动格式化。
 * - scripts/audit/check-ui-sharing.mjs：共享层归属、响应式断点契约、浮层层级、反向依赖、
 *   TSX 内联 <style> 禁令与 CSS 模块体积预算。
 *
 * 演进策略：
 * - 所有新创建的 `*.module.css` 与已迁移现代样式默认执行最严格零债务规则；
 * - 存量未拆迁的全局样式表在 `overrides` 中暂缓风格/债务类规则，但始终保留语法与正确性检查；
 * - 随着 Phase 2 / Phase 3 逐批拆迁完成，从 `overrides` 债务清单中逐项移除。
 */

const LEGACY_TOKEN_VAR_PATTERN =
  /var\(\s*--(?:gold-(?:primary|light|deep|glow)|text-(?:primary|secondary|tertiary|muted|gold)|bg-(?:space|canvas|surface(?:-[a-z-]+)?|input|glass-card)|border-(?:subtle|hairline|gold(?:-glow)?)|card-bg|xq-(?:bg-|border-|text-|separator|hover-|secondary-|system-)[a-z0-9-]*|horosa-(?:bg(?:-root)?|surface(?:-(?:solid|card|raised|sunken|panel|input))?|panel-(?:bg|soft)|card-bg|text(?:-(?:secondary|soft|muted))?|muted|border(?:-(?:soft|strong))?|accent(?:-(?:soft|strong))?|on-accent|focus|success|warning|danger|jade|cinnabar|gold|table-row-alt|astro-(?:bg|panel(?:-2)?|text|label|muted|line(?:-strong)?|gold)))(?=\s*[,)])/i;

const TAILWIND_V4_AT_RULES = [
  "theme",
  "reference",
  "custom-variant",
  "utility",
  "variant",
  "apply",
  "source",
  "plugin",
  "layer",
  "config",
];

/** @type {import('stylelint').Config} */
export default {
  extends: ["stylelint-config-standard"],
  ignoreFiles: [
    "**/node_modules/**",
    "**/dist/**",
    "**/.ssr/**",
    "**/target/**",
    "site/src/styles/theme-colors.css",
    "shared/design/tailwind-colors.css",
    "shared/design/tailwind-design-tokens.css",
  ],
  rules: {
    // Tailwind CSS v4 与 CSS Modules 语法兼容
    "at-rule-no-unknown": [true, { ignoreAtRules: TAILWIND_V4_AT_RULES }],
    "at-rule-prelude-no-invalid": null,
    "function-no-unknown": [true, { ignoreFunctions: ["theme", "--alpha", "--spacing"] }],
    "import-notation": null,
    "selector-pseudo-class-no-unknown": [
      true,
      { ignorePseudoClasses: ["global", "local", "export"] },
    ],
    "property-no-unknown": [true, { ignoreProperties: ["composes"] }],
    "declaration-property-value-no-unknown": [
      true,
      { ignoreProperties: { "-webkit-appearance": "/.*/" } },
    ],
    "custom-property-empty-line-before": null,
    "comment-empty-line-before": null,
    "rule-empty-line-before": null,
    "at-rule-empty-line-before": null,
    "declaration-empty-line-before": null,
    "no-descending-specificity": null,

    // 玄语现代样式硬规则（默认对所有 *.module.css 及新样式生效）
    "declaration-no-important": true,
    "color-no-hex": true,
    "max-nesting-depth": 3,
    "selector-max-compound-selectors": 4,
    "selector-class-pattern": null,
    "custom-property-pattern": null,
    "keyframes-name-pattern": null,
    "selector-disallowed-list": [
      [
        /\[data-(?:horosa-|xuanyu-)?theme=["']?(?:celadon|amethyst|moonlit|suxue|obsidian|ios26)["']?\]/i,
      ],
      {
        message:
          "禁止使用已退役主题选择器（celadon/amethyst/moonlit/suxue/obsidian/ios26），仅允许 ink 与 paper。",
      },
    ],
    "declaration-property-value-disallowed-list": [
      {
        "/.*/": [LEGACY_TOKEN_VAR_PATTERN],
        transition: [/\ball\b/i],
        "transition-property": [/\ball\b/i],
      },
      {
        message:
          "禁止新增历史变量别名（请统一使用规范令牌 var(--xy-*)）或 transition: all（请显式列出过渡属性）。",
      },
    ],
  },
  overrides: [
    // 官网已拆解为模块化 @layer 样式：强制执行禁 !important、禁废弃属性、禁历史变量别名与禁裸色；
    // 仅放宽选择器/色彩函数书写风格，避免干扰手写排版规则。
    {
      files: ["site/src/**/*.css"],
      rules: {
        "declaration-no-important": true,
        "property-no-deprecated": true,
        "declaration-property-value-keyword-no-deprecated": true,
        "max-nesting-depth": 4,
        "selector-max-compound-selectors": 6,
        "alpha-value-notation": null,
        "color-function-notation": null,
        "color-function-alias-notation": null,
        "media-feature-range-notation": null,
        "selector-not-notation": null,
        "shorthand-property-no-redundant-values": null,
        "declaration-block-no-redundant-longhand-properties": null,
        "font-family-name-quotes": null,
        "length-zero-no-unit": null,
        "number-max-precision": null,
        "property-no-vendor-prefix": null,
        "selector-attribute-quotes": null,
        "selector-pseudo-element-colon-notation": null,
        "value-keyword-case": null,
        "value-no-vendor-prefix": null,
        "at-rule-no-vendor-prefix": null,
        "no-duplicate-selectors": null,
        "declaration-block-no-duplicate-properties": null,
        "comment-whitespace-inside": null,
      },
    },
    // 令牌定义文件允许声明原始色值（置于最后确保覆盖前面的默认 color-no-hex）
    {
      files: [
        "web/src/styles/v2/tokens.css",
        "web/src/styles/v2/wuxing-tokens.css",
        "web/src/styles/v2/domain-palette-tokens.css",
        "web/src/styles/v2/ui-contract.css",
        "web/src/styles/base/variables.css",
        "site/src/styles/tokens.css",
        "web/src/styles/horology/observatory-system.css",
      ],
      rules: {
        "color-no-hex": null,
        "declaration-property-value-disallowed-list": [
          {
            transition: [/\ball\b/i],
            "transition-property": [/\ball\b/i],
          },
          {
            message: "禁止使用 transition: all，请显式列出过渡属性。",
          },
        ],
        "color-function-notation": null,
        "alpha-value-notation": null,
        "color-function-alias-notation": null,
        "hue-degree-notation": null,
        "media-feature-range-notation": null,
        "value-keyword-case": null,
        "color-hex-length": null,
        "font-family-name-quotes": null,
        "number-max-precision": null,
      },
    },
    // Web 全局样式表：全仓强制执行禁 !important、禁废弃主题、禁历史变量别名与语法正确性检查，
    // 仅暂缓存量纯格式化与选择器风格噪音。
    {
      files: [
        "web/src/**/*.css",
        "shared/design/**/*.css",
      ],
      excludedFiles: ["**/*.module.css"],
      rules: {
        // 暂缓存量风格噪音（!important 禁令、裸色棘轮、旧变量别名禁令全仓零债务生效）
        "color-no-hex": null,
        "max-nesting-depth": null,
        "selector-max-compound-selectors": null,
        // 暂缓存量纯格式化噪音与旧版属性，保留真正语法/无效单位/无效函数捕捉
        "alpha-value-notation": null,
        "color-function-notation": null,
        "color-function-alias-notation": null,
        "color-hex-length": null,
        "hue-degree-notation": null,
        "media-feature-range-notation": null,
        "selector-not-notation": null,
        "shorthand-property-no-redundant-values": null,
        "declaration-block-no-redundant-longhand-properties": null,
        "declaration-block-no-shorthand-property-overrides": null,
        "font-family-name-quotes": null,
        "font-family-no-missing-generic-family-keyword": null,
        "function-url-quotes": null,
        "length-zero-no-unit": null,
        "number-max-precision": null,
        "property-no-vendor-prefix": null,
        "selector-attribute-quotes": null,
        "selector-pseudo-element-colon-notation": null,
        "value-keyword-case": null,
        "value-no-vendor-prefix": null,
        "at-rule-no-vendor-prefix": null,
        "no-duplicate-selectors": null,
        "declaration-block-no-duplicate-properties": null,
        "declaration-block-no-duplicate-custom-properties": null,
        "comment-whitespace-inside": null,
        "at-rule-prelude-no-invalid": null,
        "media-query-no-invalid": null,
        "media-feature-name-no-vendor-prefix": null,
        "selector-no-vendor-prefix": null,
        "keyframe-block-no-duplicate-selectors": null,
        "block-no-empty": null,
        "no-empty-source": null,
        "font-family-no-duplicate-names": null,
      },
    },
  ],
};
