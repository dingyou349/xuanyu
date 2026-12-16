/**
 * 浏览器 UI（状态栏 / 工具栏 / 标签页主题色）的 theme-color 同步。
 *
 * 玄语的主题由应用内 data-theme 决定而不是系统 prefers-color-scheme，
 * 所以 theme-color 不能靠两条 media meta 静态分流：主题 / 纸色 tone / 全屏页
 * 配色变化时都由这里改写同一个 meta。优先级：
 *   1. 页面级覆写（问策手机全屏页 useAskMobileStatusBar 的浅色/深色底）；
 *   2. 主题基调（applyAppTheme / applyPaperTone 写入的 --xy-bg 同色值）。
 * 页面覆写退出后回落到当前主题基调，而不是快照里的旧值——旧值可能属于换过的主题。
 *
 * iOS 26+ 的 Safari 实际按顶层 fixed/sticky 元素采样而非读这个 meta（见
 * docs/reviews/2026-11-27-mobile-web-adaptation-review.md 第 4 组），这里的值服务于
 * 老版本 Safari、Android Chrome、桌面浏览器与已安装 PWA 的启动画面。
 */

let baseThemeColor: string | null = null;
let overrideThemeColor: string | null = null;

function themeColorMeta(doc: Document): HTMLMetaElement | null {
  return doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])')
    ?? doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
}

function writeThemeColor(doc: Document = document): void {
  if (typeof document === "undefined") return;
  const meta = themeColorMeta(doc);
  const color = overrideThemeColor ?? baseThemeColor;
  if (!meta || !color) return;
  if (meta.getAttribute("content") !== color) meta.setAttribute("content", color);
}

/** 主题基调：applyAppTheme / applyPaperTone 写入根变量后调用。 */
export function syncThemeColorBase(color: string, doc: Document = document): void {
  baseThemeColor = color;
  writeThemeColor(doc);
}

/** 页面级覆写；再次用 null 调用即回落到主题基调。返回清理函数。 */
export function overrideThemeColorForPage(color: string | null): () => void {
  overrideThemeColor = color;
  writeThemeColor();
  return () => {
    if (overrideThemeColor !== color) return;
    overrideThemeColor = null;
    writeThemeColor();
  };
}

/** 测试与首帧内联脚本之外的兜底读取：当前生效的主题色。 */
function currentThemeColor(): string | null {
  return overrideThemeColor ?? baseThemeColor;
}
