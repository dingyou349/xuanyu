/**
 * Xuanyu 跨平台静态离线资源统一解析器
 * 适配 Android System WebView (appassets.androidplatform.net/assets/web/)、
 * HarmonyOS ArkWeb (xuanyu.local/web/)、Desktop Tauri 2 以及标准浏览器/PWA。
 */

export function resolveAssetUrl(path: string): string {
  if (!path) return "";
  if (
    /^https?:\/\//i.test(path) ||
    path.startsWith("data:") ||
    path.startsWith("blob:")
  ) {
    return path;
  }

  const clean = path.replace(/^\/+/, "");

  if (typeof document !== "undefined" && document.baseURI) {
    // 确保基于 index.html 所在目录进行路径解析
    const base = document.baseURI.replace(/\/[^/]*$/, "/");
    return new URL(clean, base).href;
  }

  return "/" + clean;
}
