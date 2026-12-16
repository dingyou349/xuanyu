// web/eslint.config.js — 前端 UI 与 React Hooks 护栏（ESLint 10 flat config）。
//
// 职责分工：
// - 硬错误：react-hooks/rules-of-hooks（禁止条件/循环内误调 Hook 造成运行时白屏），
//   以及已重构切片的 react-hooks/exhaustive-deps 提示；
// - 架构与体积棘轮：scripts/audit/check-architecture.mjs（pnpm check:arch）与
//   scripts/audit/check-ui-sharing.mjs（pnpm check:sharing）；
// - 编辑期告警：提醒新代码统一使用 web/src/components/ui 基础组件。
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

const NATIVE_TAGS = ["button", "input", "select", "textarea"];

const restrictedSyntax = NATIVE_TAGS.map((tag) => ({
  selector: `JSXOpeningElement[name.name='${tag}']`,
  message: `原生 <${tag}> 不统一：请优先使用 web/src/components/ui 的基础组件或共享控制原语。`,
}));

export default [
  { ignores: ["dist/**", "node_modules/**", "src-tauri/**", "tests/**", "**/*.test.*", "**/*.spec.*"] },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { parser: tseslint.parser, ecmaVersion: "latest", sourceType: "module" },
    plugins: { "react-hooks": reactHooks, "@typescript-eslint": tseslint.plugin },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "off",
      "@typescript-eslint/no-var-requires": "off",
      "no-restricted-syntax": ["warn", ...restrictedSyntax],
      "no-restricted-imports": [
        "warn",
        {
          patterns: [
            {
              group: ["**/design/components", "**/design/components/**"],
              message: "web/src/design/components 已退役，请改用 web/src/components/ui 或 web/src/components/shared。",
            },
            {
              group: ["**/ui/apple", "**/ui/apple/**"],
              message: "web/src/components/ui/apple 已退役，请改用 web/src/components/ui。",
            },
          ],
        },
      ],
    },
  },
  {
    // 已重构的现代切片与共享 Hooks：启用 Hook 依赖完整性提示
    files: [
      "src/hooks/**/*.{ts,tsx}",
      "src/dianji/reader/**/*.{ts,tsx}",
      "src/archive/panel/**/*.{ts,tsx}",
      "src/components/workbench/**/*.{ts,tsx}",
    ],
    rules: {
      "react-hooks/exhaustive-deps": "warn",
    },
  },
  {
    // 基础组件与兼容层内的原生元素属于实现细节；业务代码仍受限制。
    files: ["src/components/ui/*.{ts,tsx}", "src/components/xq-ui/**"],
    rules: { "no-restricted-syntax": "off", "no-restricted-imports": "off" },
  },
];
