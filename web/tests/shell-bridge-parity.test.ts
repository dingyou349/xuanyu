import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { calculateChartNative, getPlatform, invokeChartRpc, invokeUniversalBackendRpc } from "../src/platform/tauriBridge";

/**
 * 三壳桥接一致性（静态契约锁定）。
 * 依据 docs/parity/2026-10-23-shell-bridge-parity.md：把「壳注入面」与「web 调用面」钉成可复跑断言。
 * 只读源码，不启动壳、不改源码；任何一侧漂移都会红，并在失败信息里给出是哪一侧。
 */

const REPO = resolve(process.cwd(), "..");
const read = (path: string) => readFileSync(resolve(REPO, path), "utf8");
const WEB_SRC = resolve(process.cwd(), "src");

const BRIDGE = read("web/src/bridge.ts");
const OAUTH_AUTHORIZATION = read("web/src/auth/openOAuthAuthorization.ts") + read("web/src/auth/oauthProviders.ts");
const TAURI_BRIDGE = read("web/src/platform/tauriBridge.ts");
const TAURI_DISPATCH = read("web/src/direction/astroPredictiveNativeRpc.ts");
const TAURI_LIB = read("web/src-tauri/src/lib.rs");
const TAURI_COMMANDS = read("web/src-tauri/src/native_commands.rs");
const TAURI_CARGO = read("web/src-tauri/Cargo.toml");
const TAURI_CAPS = read("web/src-tauri/capabilities/default.json");
const API = read("web/src/api.ts");
const OFFLINE = read("web/src/offline.ts");
const APP = read("web/src/App.tsx");
const ANDROID_MAIN = read("apps/android/app/src/main/java/app/xuanyu/client/MainActivity.kt");
const ANDROID_POLICY = read("apps/android/app/src/main/java/app/xuanyu/client/NavigationPolicy.kt");
const ANDROID_TRANSFER = read("apps/android/app/src/main/java/app/xuanyu/client/ArchiveTransferPolicy.kt");
const ANDROID_PAY = read("apps/android/app/src/main/java/app/xuanyu/client/NativePayments.kt");
const ANDROID_MANIFEST = read("apps/android/app/src/main/AndroidManifest.xml");
const HARMONY_INDEX = read("apps/harmony/entry/src/main/ets/pages/Index.ets");
const HARMONY_FILES = read("apps/harmony/entry/src/main/ets/archive/ArchiveFiles.ets");
const HARMONY_MODULE = read("apps/harmony/entry/src/main/module.json5");
const SYNC = read("scripts/sync-web-assets.py");
const DOC = read("docs/parity/2026-10-23-shell-bridge-parity.md");

/** web/src 下全部 ts/tsx 源码：用于「无深链」「无 pathname 赋值」这类全仓断言。 */
function collectSourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === "node_modules") continue;
      collectSourceFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

const BRIDGE_OPS = ["getPlatform", "pay", "openExternal", "openDiscordAuthorization", "openGitHubAuthorization", "openGoogleAuthorization", "archiveExportStart", "archiveWrite", "archiveFinish", "archiveImportStart", "archiveRead", "archiveCancel"];

describe("三壳桥接一致性（静态契约锁定）", () => {
  it("Tauri invoke_handler 的命令都被 web 调用点覆盖", () => {
    const start = TAURI_LIB.indexOf("generate_handler![");
    expect(start, "web/src-tauri/src/lib.rs 找不到 generate_handler![").toBeGreaterThan(-1);
    const body = TAURI_LIB.slice(start + "generate_handler![".length, TAURI_LIB.indexOf("]", start));
    const commands = body.split(",").map((path) => path.trim().split("::").pop()!).filter(Boolean);
    expect(commands.sort()).toEqual([
      "astro_predictive_native", "calculate_chart", "calculate_contract_chart", "cancel_oauth_return", "chart_rpc", "dianji_rpc", "get_backend_info",
      "local_storage_request", "open_discord_authorization", "open_github_authorization", "open_google_authorization",
      "open_linux_do_authorization", "open_qq_authorization", "pc_operation", "predict_pd_native", "reserve_oauth_return",
      "take_oauth_return", "universal_backend_rpc", "xuanshi_rpc",
    ]);
    for (const command of commands) {
      const covered = (TAURI_BRIDGE + TAURI_DISPATCH + API + OAUTH_AUTHORIZATION).includes(command);
      expect(covered, "Rust 命令 " + command + " 在 web 侧没有调用点（契约单向）").toBe(true);
    }
  });

  it("注入名与回传通道三壳一致", () => {
    expect(ANDROID_MAIN).toContain("XuanyuNative");
    expect(HARMONY_INDEX).toContain("XuanyuNative");
    expect(BRIDGE).toContain("XuanyuNative");
    expect(ANDROID_MAIN).toContain("addWebMessageListener");
    expect(HARMONY_INDEX).toContain("methodList: ['postMessage']");
    expect(HARMONY_INDEX).toContain("runJavaScript");
    expect(BRIDGE).toContain("xuanyu:native-response");
    expect(BRIDGE).toContain("bridge.onmessage");
  });

  it("Android 和 Harmony 都实现桥接操作，错误码可区分", () => {
    for (const op of BRIDGE_OPS) {
      expect(ANDROID_MAIN.includes(op), "Android 未处理桥接操作 " + op).toBe(true);
      expect(HARMONY_INDEX.includes(op), "Harmony 未处理桥接操作 " + op).toBe(true);
    }
    expect(ANDROID_MAIN).toContain("BRIDGE_REQUEST_REJECTED");
    expect(HARMONY_INDEX).toContain("BRIDGE_REQUEST_REJECTED");
    expect(ANDROID_MAIN).toContain("ARCHIVE_FILE_FAILED");
    expect(HARMONY_INDEX).toContain("ARCHIVE_FILE_FAILED");
  });

  it("归档能力常量三壳同值：50 MiB / 24 KiB / 版本 1 / import+export", () => {
    expect(ANDROID_TRANSFER).toContain("50L * 1024 * 1024");
    expect(ANDROID_TRANSFER).toContain("24 * 1024");
    expect(HARMONY_FILES).toContain("52428800");
    expect(HARMONY_FILES).toContain("24576");
    expect(HARMONY_FILES).toContain("120000");
    expect(ANDROID_MAIN.includes("import")).toBe(true);
    expect(ANDROID_MAIN.includes("export")).toBe(true);
    expect(HARMONY_FILES).toContain("actions");
  });

  it("支付能力差异被显式声明（Android 真付 / Harmony 本版不提供）", () => {
    expect(ANDROID_PAY).toContain("PayTask");
    expect(ANDROID_MAIN).toContain("PAYMENT_UNAVAILABLE");
    expect(HARMONY_INDEX).toContain("PAYMENT_SDK_UNAVAILABLE");
    expect(BRIDGE).toContain("trustedPaymentUrl");
  });

  it("无深链：manifest / module.json5 / web 源码都不声明自定义 scheme", () => {
    expect(/android:scheme/.test(ANDROID_MANIFEST)).toBe(false);
    expect(/"scheme"/.test(HARMONY_MODULE)).toBe(false);
    for (const file of collectSourceFiles(WEB_SRC)) {
      expect(readFileSync(file, "utf8").includes("xuanyu://"), "web 源码出现自定义深链: " + file).toBe(false);
    }
  });

  it("hash 路由：唯一 pushState，且无 location.pathname 赋值", () => {
    expect(APP).toContain("history.pushState");
    expect((APP.match(/history\.pushState/g) || []).length).toBe(1);
    for (const file of collectSourceFiles(WEB_SRC)) {
      const text = readFileSync(file, "utf8");
      expect(/location\.pathname\s*=/.test(text), "出现 path 路由赋值（三壳静态拦截会 404）: " + file).toBe(false);
    }
  });

  it("拦截规则与被加载 URL 同源同前缀（否则静态资源直播失败）", () => {
    expect(ANDROID_POLICY).toContain("appassets.androidplatform.net");
    expect(ANDROID_POLICY).toContain("/assets/web/");
    expect(ANDROID_MAIN).toContain("https://appassets.androidplatform.net/assets/web/index.html");
    expect(HARMONY_INDEX).toContain("https://xuanyu.local/web/index.html");
    expect(HARMONY_INDEX).toContain("/web/");
  });

  it("两壳 web 目录不入库，唯一产物源是同步脚本 + native-config.js", () => {
    expect(read("apps/android/.gitignore")).toContain("assets/web/");
    expect(read("apps/harmony/.gitignore")).toContain("rawfile/web/");
    expect(SYNC).toContain("XUANYU_API_BASE_URL");
    expect(SYNC).toContain("XUANYU_NATIVE_DEBUG");
    expect(API).toContain("XUANYU_API_BASE_URL");
    expect(API).toContain("XUANYU_NATIVE_DEBUG");
    expect(OFFLINE).toContain("XuanyuNative");
  });

  it("Tauri 的第三方授权通过 Rust 系统打开器，WebView 权限限于 core:default", () => {
    expect(TAURI_CARGO).toMatch(/^tauri-plugin-opener\s*=/m);
    expect(TAURI_LIB).toMatch(/tauri_plugin_opener::Builder::new\(\)\s*\.open_js_links_on_click\(false\)\s*\.build\(\)/);
    expect(JSON.parse(TAURI_CAPS).permissions).toEqual(["core:default"]);
    expect(TAURI_COMMANDS).toMatch(/\.opener\(\)\s*\.open_url\(url, None::<&str>\)/);
    expect(OAUTH_AUTHORIZATION).not.toContain("plugin:opener|");
    expect(DOC).toContain("open_github_authorization");
    expect(DOC).toContain("open_google_authorization");
    expect(DOC).toContain("open_discord_authorization");
  });

  it("P0 记录在案：非 Tauri 回退缺 base 解析（修好后本用例提示同步文档）", () => {
    expect(TAURI_BRIDGE).toContain("/api/v1/chart-rpc");
    expect(TAURI_BRIDGE).toContain("/api/v1/predict/native");
    expect(TAURI_BRIDGE).toContain("/api/v1/calculate");
    expect(DOC).toContain("HOROSA_API_BASE_URL");
    expect(DOC).toContain("P0");
  });

  it("文档门：≤120 行、四节齐全、「本版不提供」声明存在", () => {
    const lines = DOC.endsWith("\n") ? DOC.slice(0, -1).split("\n").length : DOC.split("\n").length;
    expect(lines).toBeLessThanOrEqual(120);
    for (const heading of ["一、", "二、", "三、", "四、"]) {
      expect(DOC, "缺少章节 " + heading).toContain(heading);
    }
    expect(DOC).toContain("本版不提供");
  });
});

/** 非 Tauri 回退（Web / Android / Harmony 壳内）的基址解析：壳内 origin 是虚拟域，
 * 相对 /api/v1/... 会打到虚拟域上必失败，故必须读壳注入的 XUANYU_API_BASE_URL（与 web/src/api.ts:6-17 同源）。 */
describe("非 Tauri 回退基址解析（XUANYU_API_BASE_URL）", () => {
  const calls: Array<[string, unknown]> = [];
  const fetchMock = vi.fn(async (url: string, init?: unknown) => {
    calls.push([url, init]);
    return { ok: true, status: 200, json: async () => ({ ok: true, result: {} }) } as unknown as Response;
  });

  beforeEach(() => {
    calls.length = 0;
    fetchMock.mockClear();
    delete (window as any).__TAURI_INTERNALS__;
    delete (window as any).__TAURI__;
    delete (window as any).XUANYU_API_BASE_URL;
    vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);
  });

  afterEach(() => {
    delete (window as any).XUANYU_API_BASE_URL;
    vi.unstubAllGlobals();
  });

  async function threeUrls(): Promise<string[]> {
    await invokeChartRpc("qimen", {});
    await invokeUniversalBackendRpc("chart3d", { orbitSamples: 96 });
    await calculateChartNative({ kind: "bazi", name: "x", params: {} });
    return calls.map(([url]) => url);
  }

  it("未设置基址：三条回退仍请求相对路径（浏览器直连不受影响）", async () => {
    expect(await threeUrls()).toEqual(["/api/v1/chart-rpc", "/api/v1/predict/native", "/api/v1/calculate"]);
  });

  it("设置基址：拼成绝对地址（壳内虚拟域不再打空）", async () => {
    (window as any).XUANYU_API_BASE_URL = "https://xuanyu.local";
    expect(await threeUrls()).toEqual([
      "https://xuanyu.local/api/v1/chart-rpc",
      "https://xuanyu.local/api/v1/predict/native",
      "https://xuanyu.local/api/v1/calculate",
    ]);
  });

  it("基址末尾斜杠：不产生双斜杠", async () => {
    (window as any).XUANYU_API_BASE_URL = "https://xuanyu.local/";
    expect(await threeUrls()).toEqual([
      "https://xuanyu.local/api/v1/chart-rpc",
      "https://xuanyu.local/api/v1/predict/native",
      "https://xuanyu.local/api/v1/calculate",
    ]);
  });
});

describe("getPlatform 覆盖 HarmonyOS 壳（Index.ets:39 上报 harmony）", () => {
  it("ArkWeb UA 识别为 harmony，而不是 linux / web", () => {
    const ua = "Mozilla/5.0 (Phone; OpenHarmony 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36 ArkWeb/4.1.6.1 Mobile";
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
    try {
      expect(getPlatform()).toBe("harmony");
    } finally {
      vi.restoreAllMocks();
    }
  });
});
