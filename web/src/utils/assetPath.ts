import { resolveAppAssetUrl } from "../platform/appBaseUrl";

/**
 * Xuanyu 跨平台静态离线资源统一解析器
 * 适配 Android System WebView (appassets.androidplatform.net/assets/web/)、
 * HarmonyOS ArkWeb (xuanyu.local/web/)、Desktop Tauri 2 以及标准浏览器/PWA。
 */
export function resolveAssetUrl(path: string): string {
  return resolveAppAssetUrl(path);
}
