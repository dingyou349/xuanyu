// web/eslint.config.js — 前端 UI 统一化的编辑期护栏（ESLint 10 flat config）。
//
// 这不是硬门：硬门是 scripts/audit/ui-unification.mjs 的棘轮（CI 里跑）。
// 本配置只在编辑器/本地给出定向告警，帮新代码落到唯一标准上：
//   组件 API → web/src/components/xq-ui/
// 规则故意只开两条定向限制（不启用全量 recommended），避免在 800+ 文件上刷满无关告警。
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

const NATIVE_TAGS = ["button", "input", "select", "textarea"];

const restrictedSyntax = NATIVE_TAGS.map((tag) => ({
  selector: `JSXOpeningElement[name.name='${tag}']`,
  message: `原生 <${tag}> 不统一：请优先使用 web/src/components/ui 的基础组件或 xq-ui 兼容组件。`,
}));

export default [
  { ignores: ["dist/**", "node_modules/**", "src-tauri/**", "tests/**", "**/*.test.*", "**/*.spec.*"] },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { parser: tseslint.parser, ecmaVersion: "latest", sourceType: "module" },
    plugins: { "react-hooks": reactHooks, "@typescript-eslint": tseslint.plugin },
    rules: {
      // 既有源码里已有 react-hooks/exhaustive-deps 的 inline disable 注释，规则必须先被定义，
      // 否则 ESLint 报 "Definition for rule ... was not found"。本次只做定向 UI 限制，故设为 off。
      "react-hooks/exhaustive-deps": "off",
      "react-hooks/rules-of-hooks": "off",
      "@typescript-eslint/no-var-requires": "off",
      "no-restricted-syntax": ["warn", ...restrictedSyntax],
      "no-restricted-imports": [
        "warn",
        {
          patterns: [
            {
              group: ["**/design/components", "**/design/components/**"],
              message: "web/src/design/components 已退役，请改用 web/src/components/xq-ui。",
            },
            {
              group: ["**/ui/apple", "**/ui/apple/**"],
              message: "web/src/components/ui/apple 已退役，请改用 web/src/components/xq-ui。",
            },
          ],
        },
      ],
    },
  },
  {
    // 基础组件与兼容层内的原生元素属于实现细节；业务代码仍受限制。
    files: ["src/components/ui/*.{ts,tsx}", "src/components/xq-ui/**"],
    rules: { "no-restricted-syntax": "off", "no-restricted-imports": "off" },
  },
];
