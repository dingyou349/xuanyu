import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { AppShell } from "../src/shell/AppShell";
import { useMediaQuery } from "../src/hooks/useMediaQuery";
import { DESKTOP_QUERY } from "../src/shell/useDesktopLayout";

/**
 * 响应式四档回归（390 / 768 / 1024 / 1440）。
 * jsdom 没有布局引擎，所以这里做两层断言：
 *  1) 样式契约：直接读 CSS 文本，核对各档 token 阶梯与媒体查询互补性；
 *  2) 渲染契约：用可控 matchMedia 模拟 1024 边界两侧，核对导航实际挂载哪一个。
 */

const ROOTS = [process.cwd(), resolve(process.cwd(), "web")];

function repoFile(rel: string): string {
  for (const root of ROOTS) {
    const candidate = resolve(root, rel);
    if (existsSync(candidate)) return readFileSync(candidate, "utf8");
  }
  throw new Error("找不到仓库内文件: " + rel);
}

const TOKENS = repoFile("src/styles/v2/tokens.css");
const SHELL = repoFile("src/styles/v2/shell.css");
const COMPONENTS = repoFile("src/styles/v2/components.css");
const BASE = repoFile("src/styles/v2/base.css");

/**
 * 取出全部 "@media <query> { ... }" 块内容。同一个 query 可能在文件里分多段写
 * （shell.css 就有两个 min-width: 1024px 块），所以按花括号配对切片后拼接。
 */
function mediaBlocks(css: string, query: string): string {
  const marker = "@media " + query + " {";
  const parts: string[] = [];
  let cursor = 0;
  for (;;) {
    const start = css.indexOf(marker, cursor);
    if (start === -1) break;
    const from = start + marker.length;
    let depth = 0;
    let end = -1;
    for (let index = from; index < css.length; index += 1) {
      const char = css[index];
      if (char === "{") depth += 1;
      else if (char === "}") {
        if (depth === 0) {
          end = index;
          break;
        }
        depth -= 1;
      }
    }
    if (end === -1) throw new Error("媒体查询未闭合：" + query);
    parts.push(css.slice(from, end));
    cursor = end + 1;
  }
  expect(parts.length, "缺少媒体查询：" + query).toBeGreaterThan(0);
  return parts.join("\n");
}

/** 首个 @media 之前的顶层内容，等价于 390 档（没有任何媒体查询命中）。 */
function baseBlock(css: string): string {
  const index = css.indexOf("@media");
  return index === -1 ? css : css.slice(0, index);
}

describe("四档栅格与栏高阶梯（390 / 768 / 1024 / 1440）", () => {
  it("gutter 依次为 20 / 32 / 48 / 56px", () => {
    expect(baseBlock(TOKENS)).toContain("--xy-gutter: 20px;");
    expect(mediaBlocks(TOKENS, "(min-width: 768px)")).toContain("--xy-gutter: 32px;");
    expect(mediaBlocks(TOKENS, "(min-width: 1024px)")).toContain("--xy-gutter: 48px;");
    expect(mediaBlocks(TOKENS, "(min-width: 1440px)")).toContain("--xy-gutter: 56px;");
  });

  it("工具栏高：移动 52px，桌面 72px（参考 app.less:107）", () => {
    expect(baseBlock(TOKENS)).toContain("--xy-header-h: 52px;");
    expect(mediaBlocks(TOKENS, "(min-width: 1024px)")).toContain("--xy-header-h: 72px;");
  });

  it("侧栏 206px 与底部 dock 64px 在四档保持不变", () => {
    expect(baseBlock(TOKENS)).toContain("--xy-sidebar-w: 206px;");
    expect(baseBlock(TOKENS)).toContain("--xy-tabbar-h: 64px;");
    for (const query of ["(min-width: 768px)", "(min-width: 1024px)", "(min-width: 1440px)"]) {
      const block = mediaBlocks(TOKENS, query);
      expect(block, query + " 不应改侧栏宽").not.toContain("--xy-sidebar-w");
      expect(block, query + " 不应改 dock 高").not.toContain("--xy-tabbar-h");
    }
  });

  it("栅格容器：390 档吃 gutter，1024 起切宽版最大宽度", () => {
    expect(baseBlock(BASE)).toContain("var(--xy-gutter)");
    expect(mediaBlocks(BASE, "(min-width: 1024px)")).toContain("var(--xy-page-max-wide)");
    expect(BASE).toContain(".xy-page {");
    expect(BASE).toContain("var(--xy-page-max)");
  });
});

describe("断点互补：窄档与宽档成对，不留死区", () => {
  it("768 与 1024 两侧都成对出现（max 767 / min 768、max 1023 / min 1024）", () => {
    expect(COMPONENTS).toContain("@media (min-width: 768px)");
    expect(COMPONENTS).toContain("@media (max-width: 767px)");
    expect(TOKENS).toContain("@media (min-width: 768px)");
    expect(SHELL).toContain("@media (min-width: 1024px)");
    expect(SHELL).toContain("@media (max-width: 1023px)");
    expect(768 - 767).toBe(1);
    expect(1024 - 1023).toBe(1);
  });

  it("≤1023 隐藏侧栏并给底部 dock 留白，≥1024 隐藏移动导航", () => {
    const narrow = mediaBlocks(SHELL, "(max-width: 1023px)");
    expect(narrow).toMatch(/\.xy-sidebar\s*\{[^}]*display:\s*none;/);
    expect(narrow).toContain("var(--xy-tabbar-h)");

    const wide = mediaBlocks(SHELL, "(min-width: 1024px)");
    expect(wide).toMatch(/\.xy-mobile-bar,\s*\.xy-tabbar\s*\{[^}]*display:\s*none;/);
    expect(wide).toMatch(/\.xy-page-header\s*\{[^}]*padding-top:\s*var\(--xy-space-6\)/);
  });

  it("桌面断点与 JS 的 useDesktopLayout 同口径", () => {
    expect(DESKTOP_QUERY).toBe("(min-width: 1024px)");
    expect(SHELL).toContain("@media (min-width: 1024px)");
  });
});

describe("390 档：页签条横滚、命中区 44px", () => {
  it("页签条横向滚动且隐藏滚动条，按钮不换行", () => {
    expect(COMPONENTS).toMatch(/\.xy-tabs\s*\{[^}]*overflow-x:\s*auto;/);
    expect(COMPONENTS).toMatch(/\.xy-tabs\s*\{[^}]*scrollbar-width:\s*none;/);
    expect(COMPONENTS).toMatch(/\.xy-tabs button\s*\{[^}]*flex:\s*none;/);
    expect(COMPONENTS).toMatch(/\.xy-tabs button\s*\{[^}]*white-space:\s*nowrap;/);
  });

  it("窄档把页签与输入控件的命中区抬到 --xy-touch", () => {
    const narrow = mediaBlocks(COMPONENTS, "(max-width: 767px)");
    expect(narrow).toContain(".xy-tabs button");
    expect(narrow).toContain("min-height: var(--xy-touch)");
    expect(narrow).toMatch(/font-size:\s*16px;/);
  });

  it("窄档把浮层转成底部抽屉", () => {
    const narrow = mediaBlocks(COMPONENTS, "(max-width: 767px)");
    expect(narrow).toContain(".xy-overlay-dialog");
    expect(narrow).toContain(".xy-dialog");
  });
});

/** 可翻转的 MediaQueryList：模拟 1024 边界两侧。 */
function controllableMedia(initial: boolean) {
  let matches = initial;
  const listeners = new Set<() => void>();
  const query = {
    get matches() {
      return matches;
    },
    media: DESKTOP_QUERY,
    onchange: null,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    addListener: (listener: () => void) => listeners.add(listener),
    removeListener: (listener: () => void) => listeners.delete(listener),
    dispatchEvent: () => true,
  };
  return {
    query,
    set(next: boolean, emit = false) {
      matches = next;
      if (emit) listeners.forEach((listener) => listener());
    },
  };
}

function mountShell() {
  return render(
    <AppShell page="home" onNavigate={() => {}} onMore={() => {}} moreOpen={false} onCloseMore={() => {}} showFooter={false}>
      <div>page</div>
    </AppShell>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("390 与 1440 两端的实际渲染", () => {
  it("390（<1024）：挂移动顶栏与五格底栏，不挂侧栏", () => {
    vi.stubGlobal("matchMedia", () => controllableMedia(false).query);
    const view = mountShell();
    expect(view.container.querySelector(".xy-mobile-bar")).toBeTruthy();
    expect(view.container.querySelector(".xy-tabbar")).toBeTruthy();
    expect(view.container.querySelector(".xy-sidebar")).toBeNull();
  });

  it("1440（≥1024）：挂桌面侧栏，移动导航整体不渲染", () => {
    vi.stubGlobal("matchMedia", () => controllableMedia(true).query);
    const view = mountShell();
    expect(view.container.querySelector(".xy-sidebar")).toBeTruthy();
    expect(view.container.querySelector(".xy-mobile-bar")).toBeNull();
    expect(view.container.querySelector(".xy-tabbar")).toBeNull();
  });

  it("跨过 1024 边界时两种导航互换而不是同时存在", () => {
    const media = controllableMedia(false);
    vi.stubGlobal("matchMedia", () => media.query);
    const view = mountShell();
    expect(view.container.querySelectorAll(".xy-sidebar")).toHaveLength(0);

    act(() => {
      media.set(true);
      window.dispatchEvent(new Event("resize"));
    });
    expect(view.container.querySelectorAll(".xy-sidebar")).toHaveLength(1);
    expect(view.container.querySelectorAll(".xy-tabbar")).toHaveLength(0);
  });
});


it("width fallback is opt-in and follows resize when matchMedia is unavailable", () => {
  const original=window.innerWidth;
  vi.stubGlobal("matchMedia",undefined);
  Object.defineProperty(window,"innerWidth",{value:769,configurable:true});
  function Query(){
    const native=useMediaQuery("(max-width: 768px)",false,{widthFallback:true});
    const staticDefault=useMediaQuery("(max-width: 768px)",false);
    return <><output aria-label="native fallback">{String(native)}</output><output aria-label="static fallback">{String(staticDefault)}</output></>;
  }
  try {
    render(<Query/>);
    expect(screen.getByLabelText("native fallback")).toHaveTextContent("false");
    act(()=>{Object.defineProperty(window,"innerWidth",{value:768,configurable:true});window.dispatchEvent(new Event("resize"));});
    expect(screen.getByLabelText("native fallback")).toHaveTextContent("true");
    expect(screen.getByLabelText("static fallback")).toHaveTextContent("false");
  }finally{Object.defineProperty(window,"innerWidth",{value:original,configurable:true});vi.unstubAllGlobals();}
});
