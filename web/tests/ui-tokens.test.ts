import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { getThemeTokens } from "../src/theme/themeConfig";

/**
 * 设计 token 回归：把「与参考工程 astrostudyui 对齐」的数值钉成断言。
 * 参考侧 token 唯一真值源是 astrostudyui/src/layouts/app.less:20-252，
 * 行号写在每条断言的注释里，改数值的人能直接对照。
 */

const ROOTS = [process.cwd(), resolve(process.cwd(), "web")];

function repoPath(rel: string): string {
  for (const root of ROOTS) {
    const candidate = resolve(root, rel);
    if (existsSync(candidate)) return candidate;
  }
  throw new Error("找不到仓库内文件: " + rel);
}

function repoFile(rel: string): string {
  return readFileSync(repoPath(rel), "utf8");
}

const TOKENS = repoFile("src/styles/v2/tokens.css");
const BASE = repoFile("src/styles/v2/base.css");
const SHELL = repoFile("src/styles/v2/shell.css");
const VARIABLES = repoFile("src/styles/base/variables.css");
const FONTS = repoFile("src/styles/base/fonts.css");
const STYLE_ENTRY = repoFile("src/styles/entry.ts");

/** 收集所有出现的 --xy-* 变量及其全部取值（含各媒体查询档位与主题块）。 */
function tokenValues(css: string): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  const pattern = /(--xy-[a-z0-9-]+)\s*:\s*([^;]+);/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(css)) !== null) {
    const name = match[1];
    const value = match[2].trim();
    const bucket = map.get(name) ?? new Set<string>();
    bucket.add(value);
    map.set(name, bucket);
  }
  return map;
}

const TOKEN_VALUES = tokenValues(TOKENS);

function valuesOf(name: string, tokens = TOKEN_VALUES): Set<string> {
  const found = tokens.get(name);
  if (!found) throw new Error("token 未定义: " + name);
  return found;
}

function single(name: string, tokens = TOKEN_VALUES): string {
  const found = [...valuesOf(name, tokens)];
  expect(found, name + " 应只有一个取值").toHaveLength(1);
  return found[0];
}

describe("设计 token 与参考工程数值对齐", () => {
  it("圆角基准 8px（参考 --horosa-radius: 8px, app.less:105）", () => {
    expect(single("--xy-radius-md")).toBe("8px");
    // 其余档位是本仓扩展，保持稳定即可
    expect(single("--xy-radius-sm")).toBe("6px");
    expect(single("--xy-radius-full")).toBe("999px");
  });

  it("桌面侧栏宽 206px 且全档不放大（参考 --horosa-nav-width: 206px, app.less:106）", () => {
    expect([...valuesOf("--xy-sidebar-w")]).toEqual(["206px"]);
  });

  it("底部 dock 高 64px（参考 --horosa-bottom-dock-height: 64px, app.less:108）", () => {
    expect(single("--xy-tabbar-h")).toBe("64px");
  });

  it("工具栏高：顶栏统一 44px（Apple HIG 精密单层顶栏）", () => {
    expect([...valuesOf("--xy-header-h")].sort()).toEqual(["44px"]);
  });

  it("栅格 gutter 阶梯 12 / 32 / 48 / 56 / 64", () => {
    expect([...valuesOf("--xy-gutter")].sort()).toEqual(["12px", "32px", "48px", "56px", "64px"]);
  });

  it("UI 字族包含参考口径 SF Pro Text / PingFang SC / Hiragino Sans GB（app.less:471-473）", () => {
    const stack = single("--xy-font-ui");
    for (const family of ['"SF Pro Text"', '"PingFang SC"', '"Hiragino Sans GB"', "sans-serif"]) {
      expect(stack, "缺少字体族 " + family).toContain(family);
    }
    expect(single("--xy-font-mono")).toContain("SF Mono");
    expect(single("--xy-font-mono")).toContain('"Noto Sans SC Variable"');
  });

  it("展示标题、长文与古典衬线遵循三分法分工，且均含自托管字体与 HorosaRareCJK", () => {
    const display = single("--xy-font-display");
    expect(display).toContain('"LXGW WenKai Screen"');
    expect(display).toContain('"Noto Serif SC Variable"');
    expect(display).toContain("Songti SC");
    expect(display).toContain('"HorosaRareCJK"');

    const prose = single("--xy-font-prose");
    expect(prose).toContain('"LXGW WenKai Screen"');
    expect(prose).toContain('"HorosaRareCJK"');

    const serif = single("--xy-font-serif");
    expect(serif).toContain('"Noto Serif SC Variable"');
    expect(serif).toContain("Songti SC");
    expect(serif).toContain('"HorosaRareCJK"');
  });

  it("页签动效 200ms / cubic-bezier(0.2, 0, 0, 1) 且被页签组件引用（app.less:126-127）", () => {
    const sharedMotion = tokenValues(repoFile("../shared/design/motion-tokens.css"));
    expect(single("--xy-tab-motion", sharedMotion)).toBe("200ms");
    expect(single("--xy-tab-ease", sharedMotion)).toBe("cubic-bezier(0.2, 0, 0, 1)");
    expect(STYLE_ENTRY).toContain('import "../../../shared/design/motion-tokens.css";');
    expect(repoFile("src/styles/v2/components.css")).toContain("var(--xy-tab-motion) var(--xy-tab-ease)");
  });
});

describe("字体声明与 public/fonts 实物一致", () => {
  const faceBlocks = FONTS.match(/@font-face\s*\{[^}]*\}/g) ?? [];

  it("声明四族 HorosaRareCJK / Morinus / ywastro / ywastrochart 且都带 font-display: swap", () => {
    expect(faceBlocks).toHaveLength(4);
    const families = faceBlocks.map((block) => /font-family:\s*['"]([^'"]+)['"]/.exec(block)?.[1]);
    expect(families.sort()).toEqual(["HorosaRareCJK", "Morinus", "ywastro", "ywastrochart"]);
    for (const block of faceBlocks) {
      expect(block).toContain("font-display: swap");
      // woff2 必须排在 src 首位，避免先命中体积更大的 woff/ttf
      expect(block).toMatch(/src:\s*url\([^)]*\.woff2['"]?\)\s*format\(['"]woff2['"]\)/);
    }
  });

  it("字体文件在 public/fonts 下 woff2 / woff / ttf 全部落地且非空", () => {
    const files = readdirSync(repoPath("public/fonts"));
    for (const base of ["morinus-webfont", "ywastrochart"]) {
      for (const ext of [".woff2", ".woff", ".ttf"]) {
        const name = base + ext;
        expect(files, "缺字体文件 " + name).toContain(name);
        expect(statSync(repoPath("public/fonts/" + name)).size).toBeGreaterThan(1000);
      }
    }
  });

  it("fonts.css 被样式入口引用（否则 @font-face 不会生效）", () => {
    expect(STYLE_ENTRY).toContain('import "./base/fonts.css"');
  });
});

describe("滚动条对齐现代 CSS 规范与 WebKit 兜底且跟随主题", () => {
  it("5px 细滚动条 + 10px 圆角", () => {
    expect(VARIABLES).toContain("scrollbar-width: thin;");
    expect(VARIABLES).toMatch(/::-webkit-scrollbar\s*\{[^}]*width:\s*5px;[^}]*height:\s*5px;/);
    expect(VARIABLES).toMatch(/::-webkit-scrollbar-thumb\s*\{[^}]*border-radius:\s*10px;/);
  });

  it("轨道与滑块走主题变量，不再硬编码暗色", () => {
    // 轨道与滑块都改成 token + 暗色兜底；裸的硬编码声明不能再出现
    expect(VARIABLES).toContain("--scrollbar-track: var(--xy-bg-deep");
    expect(VARIABLES).toContain("--scrollbar-thumb: var(--xy-border-strong");
    expect(VARIABLES).not.toContain("background: rgba(6, 9, 14, 0.6);");
    expect(VARIABLES).not.toContain("background: rgba(255, 255, 255, 0.16);");
  });
});

describe("亮色主题的原生控件配色", () => {
  it("用 data-horosa-appearance 统一切亮，而不是硬编码单个主题 id", () => {
    expect(BASE).toContain(':root[data-horosa-appearance="light"]');
    expect(BASE).toMatch(/:root\[data-horosa-appearance="light"\]\s*\{[^}]*color-scheme:\s*light;/);
    expect(BASE).not.toMatch(/:root\[data-theme="paper"\]\s*\{[^}]*color-scheme/);
  });

  it("宣纸及历史浅色 ID 采用亮色外观，墨夜采用暗色外观", () => {
    for (const id of ["paper", "moonlit", "suxue"]) {
      expect(getThemeTokens(id).meta.isDark).toBe(false);
    }
    expect(getThemeTokens("ink").meta.isDark).toBe(true);
  });
});

describe("外壳样式表的 token 卫生", () => {
  it("shell.css 不含裸十六进制色值（颜色必须走变量才能跟随主题）", () => {
    expect(SHELL).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it("dock 高度与工具栏高度全部从 token 取", () => {
    expect(SHELL).toContain("var(--xy-tabbar-h)");
    expect(SHELL).toContain("var(--xy-header-h)");
  });
});

describe("内联样式的兜底值与 token 保持同值", () => {
  const shellDir = repoPath("src/shell");
  const sources = readdirSync(shellDir)
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => ({ name, text: readFileSync(resolve(shellDir, name), "utf8") }));

  it("var(--xy-<token>, <数字>px) 的兜底值必须是该 token 的某个合法取值", () => {
    const stale: string[] = [];
    for (const source of sources) {
      const pattern = /var\((--xy-[a-z0-9-]+),\s*(\d+px)\)/g;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(source.text)) !== null) {
        const [, token, fallback] = match;
        const allowed = TOKEN_VALUES.get(token);
        if (!allowed) {
          stale.push(source.name + " → " + token + "（token 不存在）");
          continue;
        }
        const matchesEnvFallback = [...allowed].some((val) => val.includes(`, ${fallback})`));
        if (!allowed.has(fallback) && !matchesEnvFallback) {
          stale.push(source.name + " → " + token + " 兜底 " + fallback + " 不在 " + [...allowed].join("/"));
        }
      }
    }
    expect(stale).toEqual([]);
  });
});
