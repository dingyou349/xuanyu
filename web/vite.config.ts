import babel from "@rolldown/plugin-babel";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { shellWorkerSource } from "./src/offline.ts";
import { WEB_RELEASE_FILE, webReleaseHtmlStamps } from "./src/platform/webRelease.ts";
import { rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin, type UserConfig } from 'vite';
import { astrodataDevelopment } from './scripts/astrodata-development.ts';
import { dianjiAssetsPlugin, resolveDianjiReleaseAssets } from './scripts/dianji-assets.ts';
import type { IncomingMessage } from 'node:http';
import { HttpsProxyAgent } from 'https-proxy-agent';
// @ts-expect-error Reviewed fallback for the pinned Base UI focus manager.
import { baseUiFocusOptimizePlugin, baseUiFocusVitePlugin } from './scripts/baseUiFocusCompat.mjs';
// @ts-expect-error The local host supervisor also runs in the Node script suite.
import { localBackendPlugin, loopbackPort } from './scripts/local-backend.mjs';
// @ts-expect-error The publishing helper is shared with the Node build tools.
import { browserCalculationBuild, browserCalculationDev } from './scripts/browser-calculation.mjs';
// @ts-expect-error Also used by the standalone Astrodata build command.
import { astrodataProduction } from './scripts/build-astrodata-ui.mjs';
// @ts-expect-error Shared with the plain Node release verifier.
import { ASTRODATA_PAGE, describeReleaseFile, releaseVersion, validateReleaseManifest, WEB_RELEASE_MANIFEST } from './scripts/public-web-manifest.mjs';
// @ts-expect-error Public file selection also runs without a TS loader.
import { publicWebFiles } from './scripts/public-web-files.mjs';
import { publicCloudV2Route } from '../shared/api/public-cloud-v2.mjs';
const taskWebDirectory = path.dirname(fileURLToPath(import.meta.url));

// 渐进启用 React Compiler 19：对已重构且通过 rules-of-hooks 验证的现代 UI 与高频互动切片生效，
// 通过顶层 include 在 Rolldown 侧精准过滤，保持构建轻量并消除高频重渲染。
const REACT_COMPILER_SLICES =
  /[/\\]src[/\\](?:dianji|archive|xuanshi|verify|planetarium|space-chart|components[/\\](?:workbench|ui|shared|glyph)|app|app-routes|auth|shell|profile|direction|hooks|design|pages[/\\](?:home|observatory|lidian|technique)|ai[/\\](?!original[/\\])|renderers[/\\](?:ziwei|bazi|qimen|liuyao|liuren|qizheng|vedic|astro|tarot|auxiliary|relative|deck|germany|shusuan|calendar|divination|acg|astroEgypt|astroSettings|arts|babylon|dice|election|geomancy|horary|mundane|planetarium|space|fenzhi|jinkou|luopan|sanshi|suzhan|taiyi|tongshefa|xianqin|yizhangjing|zeri|cetian|eastasia|lingqi|mingother|zhufang))[/\\].+\.tsx?$/;

// 默认直连单一业务后端 xuanyu-cloud (127.0.0.1:18090 / 8091)；如需旧 gateway (8092) + Rust 联调可显式设置 XUANYU_GATEWAY_TARGET。
// 当 XUANYU_LOCAL_CLOUD_DEV=1 时强制走本机后端，避免被 web/.env.development.local 里的远程地址覆盖。
function apiProxy(env: Record<string, string>, gatewayTarget: string) {
  const forceLocalCloud = (process.env.XUANYU_LOCAL_CLOUD_DEV ?? env.XUANYU_LOCAL_CLOUD_DEV)?.trim() === "1";
  const apiTarget = env.XUANYU_API_TARGET?.trim() || gatewayTarget;
  const accountApiTarget = forceLocalCloud
    ? gatewayTarget
    : env.XUANYU_ACCOUNT_API_TARGET?.trim() || env.XUANYU_API_TARGET?.trim() || gatewayTarget;
  // The legacy Java stack already selects XUANYU_API_TARGET; keep its old
  // companion predict service unless a separate target is explicitly set.
  const predictTarget = env.XUANYU_PREDICT_TARGET?.trim() || (env.XUANYU_API_TARGET?.trim() ? "http://127.0.0.1:19089" : gatewayTarget);
  // HTTPS virtual hosts require their own Host header; keep local defaults unchanged.
  const tunnel = forceLocalCloud ? "" : env.XUANYU_ACCOUNT_HTTPS_PROXY?.trim();
  const accountProxy = accountApiTarget.startsWith('https://')
    ? { target: accountApiTarget, changeOrigin: true, ...(tunnel ? { agent: new HttpsProxyAgent(tunnel) } : {}) }
    : accountApiTarget;
  const isLoopbackAccountTarget = /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:\/|$)/i.test(accountApiTarget);
  const v2Proxy = {
    ...(typeof accountProxy === 'string' ? { target: accountProxy, changeOrigin: true } : accountProxy),
    bypass(request: IncomingMessage): false | void {
      const requestPath = (request.url ?? '').split('?', 1)[0];
      const method = request.method === 'OPTIONS'
        ? String(request.headers['access-control-request-method'] ?? '').toUpperCase()
        : request.method;
      const isLocalDevSandboxPay = isLoopbackAccountTarget && method === 'POST' && /^\/api\/v2\/orders\/[^/]+\/dev-pay$/.test(requestPath);
      if (!publicCloudV2Route(method, requestPath) && !isLocalDevSandboxPay) return false;
    },
  };
  return {
    "/api/v1/auth": accountProxy,
    "/api/v1/me": accountProxy,
    "/api/v1/ai": accountProxy,
    "/api/v1/charts/calculate": apiTarget,
    "/api/v1/charts": accountProxy,
    "^/api/v1/(?:products|orders|payments)(?:/|\\?|$)": accountProxy,
    "/api/v2": v2Proxy,
    "/api": apiTarget,
    "/predict": predictTarget,
  };
}
export default defineConfig(async ({ command, mode, isPreview }): Promise<UserConfig> => {
  const env = loadEnv(mode, taskWebDirectory, 'XUANYU_');
  const repoRoot = path.resolve(taskWebDirectory, '..');
  const gatewayTarget = env.XUANYU_GATEWAY_TARGET?.trim() || "http://127.0.0.1:8091";
  const isVitest = command === "serve" && !isPreview && (mode === "test" || process.env.VITEST === "true");
  const isTauriDev = Boolean(process.env.TAURI_ENV_PLATFORM || process.env.TAURI_ENV_ARCH);
  const gatewayPort = loopbackPort(gatewayTarget);
  const singleCloudBackend = (gatewayPort === 8091 || gatewayPort === 18090) && env.XUANYU_LOCAL_BACKEND_MODE !== "legacy-gateway";
  const browserCalculation = command === "build"
    ? browserCalculationBuild(repoRoot, env)
    : (!isPreview && !isVitest && !isTauriDev
        ? browserCalculationDev(repoRoot, env, { auto: singleCloudBackend })
        : null);
  const publicSource = browserCalculation?.assets.sourceUrl;
  const dianjiAssets = !isVitest ? resolveDianjiReleaseAssets(repoRoot) : null;
  const proxy = apiProxy(env, gatewayTarget);
  // Test discovery reads the Web source graph. Load it only for Vitest.
  const test = isVitest
    ? (await import("./vitest.settings.ts")).webTestConfig(taskWebDirectory)
    : undefined;
  const piAiBrowserEnvPlugin: Plugin = {
    name: "xuanyu-pi-ai-browser-env",
    enforce: "pre",
    resolveId(source, importer) {
      if (
        importer &&
        importer.replace(/\\/g, "/").includes("/@earendil-works/pi-ai/") &&
        (source.endsWith("/provider-env.js") || source === "./provider-env.js")
      ) {
        return path.resolve(taskWebDirectory, "src/platform/piAiProviderEnvBrowser.ts");
      }
      return null;
    },
  };
  const missingDevWasmHint = command === "serve" && !isPreview && !isVitest && !isTauriDev &&
    singleCloudBackend && !browserCalculation && env.XUANYU_BROWSER_CALCULATION !== "0"
    ? {
        name: "xuanyu-browser-calculation-dev-hint",
        apply: "serve" as const,
        configureServer(server: { config: { logger: { info: (msg: string) => void } } }) {
          server.config.logger.info(
            '[xuanyu] Browser WASM engine not built yet; run "node scripts/abi/build-wasm.mjs" to enable local WASM calculation in dev.',
          );
        },
      }
    : undefined;
  const configuredBase = (process.env.XUANYU_WEB_BASE ?? env.XUANYU_WEB_BASE)?.trim();
  const base = configuredBase
    ? (configuredBase.endsWith("/") ? configuredBase : `${configuredBase}/`)
    : (publicSource ? "/app/" : "/");
  const isTauriDesktopBuild = (process.env.XUANYU_TAURI_DESKTOP_BUILD ?? env.XUANYU_TAURI_DESKTOP_BUILD) === "1";
  const isClientOfflineBundle = (process.env.XUANYU_CLIENT_OFFLINE_BUNDLE ?? env.XUANYU_CLIENT_OFFLINE_BUNDLE) === "1";
  const configuredOutDir = (process.env.XUANYU_OUT_DIR ?? env.XUANYU_OUT_DIR)?.trim();
  const resolvedOutDir = configuredOutDir || "dist";
  // Dedupes untracked uncompressed XuanShi binaries (~80 MB) and unhashed Astrodata dev files
  // from bundled client outputs without modifying web/public/.
  const clientDedupePlugin: Plugin | undefined =
    command === "build" && (isTauriDesktopBuild || isClientOfflineBundle)
      ? {
          name: "xuanyu-client-dedupe-dist",
          apply: "build",
          closeBundle() {
            const outRoot = path.resolve(taskWebDirectory, resolvedOutDir);
            const redundantPaths = [
              "data/xuanshi/bin/celestial.xybin",
              "data/xuanshi/bin/events.xybin",
              "astrodata/controls.js",
              "astrodata/controls.css",
            ];
            for (const rel of redundantPaths) {
              rmSync(path.join(outRoot, rel), { force: true });
            }
          },
        }
      : undefined;
  return {
  base,
  define: {
    ...(browserCalculation ? { __XUANYU_BROWSER_CALCULATION__: JSON.stringify(browserCalculation.assets) } : {}),
    ...(dianjiAssets ? { __XUANYU_DIANJI_ASSETS__: JSON.stringify(dianjiAssets) } : {}),
  },
  resolve: { alias: [{find:"@",replacement:path.resolve(taskWebDirectory, "src")}], dedupe:['react','react-dom'] },
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "lucide-react",
      "motion/react",
      "zustand",
      "@tanstack/react-router",
      "@tanstack/react-query",
      "@tanstack/react-table",
      "@tanstack/react-virtual",
      "@tanstack/react-form",
      "valibot",
      "lunar-javascript",
      "d3",
      "echarts",
      "astronomy-engine",
      "marked",
      "qrcode",
    ],
    rolldownOptions: { plugins: [baseUiFocusOptimizePlugin()] },
  },
  plugins: [
    astrodataDevelopment(),
    astrodataProduction(),
    dianjiAssetsPlugin(repoRoot, dianjiAssets, { skipEmitDb: isTauriDesktopBuild }),
    clientDedupePlugin,
    publicSource ? publicWebFiles(repoRoot) : undefined,
    localBackendPlugin(repoRoot, env, proxy, gatewayTarget),
    piAiBrowserEnvPlugin,
    baseUiFocusVitePlugin(),
    tailwindcss(),
    tanstackRouter({
      target: "react",
      autoCodeSplitting: false,
      routesDirectory: "./src/app-routes",
      generatedRouteTree: "./src/routeTree.gen.ts",
      routeFileIgnorePrefix: "-",
      quoteStyle: "double",
    }),
    react(),
    babel({ include: REACT_COMPILER_SLICES, presets: [reactCompilerPreset({ target: "19" })] }),
    browserCalculation?.plugin,
    missingDevWasmHint,
    {
      name: "xuanyu-web-minify",
      apply: "build",
      config(config) {
        // Honor Vite's --minify false for build checks and portless Tauri dev.
        if (config.build?.minify !== "oxc" && config.build?.minify !== true) return;
        return {
          build: {
            rolldownOptions: {
              output: {
                minify: { compress: { dropConsole: true, dropDebugger: true } },
                comments: false,
              },
            },
          },
        };
      },
    },
    {
      name: "xuanyu-static-shell",
      apply: "build",
      enforce: "post",
      generateBundle: {
        // Vite's import analysis rewrites code in its normal generateBundle hook.
        order: "post",
        handler(_options, bundle) {
          const files = Object.keys(bundle)
            .filter((name) => name === "index.html" || name === "boot-theme.js" || name.startsWith("assets/"))
            .sort();
          const shellFiles = new Set(files);
          const descriptions = Object.fromEntries(Object.entries(bundle)
            .filter(([name]) => publicSource || name === ASTRODATA_PAGE || name.startsWith("astrodata/controls-") || shellFiles.has(name))
            .map(([name, item]) => [name, describeReleaseFile(item.type === "chunk" ? item.code : item.source)]));
          const isPublicRelease = Boolean(publicSource);
          const worker = (version: string) => shellWorkerSource(version, files, browserCalculation?.legacyFiles, isPublicRelease);
          const version = releaseVersion(descriptions, { url: publicSource, file: browserCalculation?.sourceFile }, worker(""));
          const workerCode = worker(version);
          this.emitFile({ type: "asset", fileName: "sw.js", source: workerCode });
          if (publicSource) {
            const html = bundle["index.html"];
            if (!html || html.type !== "asset" || typeof html.source !== "string" || !/<\/head>/i.test(html.source)) {
              throw new Error("Public release HTML is missing its head tag");
            }
            html.source = html.source.replace(/<\/head>/i, `  ${webReleaseHtmlStamps(version)}\n  </head>`);
            const dianjiBundlePayload = (() => {
              if (!dianjiAssets) return undefined;
              const dbDesc = descriptions[dianjiAssets.db.url];
              const workerDesc = descriptions[dianjiAssets.worker.url];
              if (!dbDesc || !workerDesc) return undefined;
              const runtime = dianjiAssets.runtime
                .map((item) => {
                  const desc = descriptions[item.url];
                  return desc ? { url: item.url, size: desc.size, sha256: desc.sha256 } : null;
                })
                .filter((item): item is { url: string; size: number; sha256: string } => item !== null);
              if (runtime.length !== dianjiAssets.runtime.length) return undefined;
              const totalBytes = dbDesc.size + workerDesc.size + runtime.reduce((sum, item) => sum + item.size, 0);
              return {
                booksVersion: dbDesc.sha256.slice(0, 16),
                db: { url: dianjiAssets.db.url, size: dbDesc.size, sha256: dbDesc.sha256 },
                worker: { url: dianjiAssets.worker.url, size: workerDesc.size, sha256: workerDesc.sha256 },
                runtime,
                totalBytes,
              };
            })();
            const versionPayload = {
              version,
              ...(browserCalculation
                ? {
                    engine: {
                      engineVersion: browserCalculation.assets.engineVersion,
                      catalogVersion: browserCalculation.assets.catalogVersion,
                      wasm: browserCalculation.assets.wasm,
                      ephemeris: browserCalculation.assets.ephemeris,
                      ...(browserCalculation.assets.dataPacks?.length
                        ? { dataPacks: browserCalculation.assets.dataPacks }
                        : {}),
                    },
                  }
                : {}),
              ...(dianjiBundlePayload ? { dianji: dianjiBundlePayload } : {}),
            };
            const versionInfo = JSON.stringify(versionPayload) + "\n";
            const manifest = validateReleaseManifest({ schema: 1, version, source: publicSource, sourceFile: browserCalculation?.sourceFile, files: {
              ...descriptions,
              "index.html": describeReleaseFile(html.source),
              "sw.js": describeReleaseFile(workerCode),
              [WEB_RELEASE_FILE]: describeReleaseFile(versionInfo),
            } });
            this.emitFile({ type: "asset", fileName: WEB_RELEASE_FILE, source: versionInfo });
            this.emitFile({ type: "asset", fileName: WEB_RELEASE_MANIFEST, source: JSON.stringify(manifest) + "\n" });
          }
        },
      },
    },
  ],
  server: {
    port: 5173,
    proxy,
    warmup: {
      clientFiles: [
        "./src/main.tsx",
        "./src/startApplication.tsx",
        "./src/pages/technique/TechniquePage.tsx",
        "./src/platform/browserCalculation.ts",
      ],
    },
  },
  preview: { port: 5173, proxy },
  build: {
    outDir: resolvedOutDir,
    copyPublicDir: !publicSource,
    sourcemap: false,
    minify: "oxc",
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // 1. Eager core vendors (isolated so lazy vendors never leak into initial load)
            { name: "vendor-core", test: /node_modules[\\/](?:react|react-dom|scheduler|zustand)[\\/]/, priority: 40 },
            { name: "vendor-motion", test: /node_modules[\\/](?:motion|motion-dom|motion-utils|framer-motion)[\\/]/, priority: 35 },
            { name: "vendor-ui", test: /node_modules[\\/](?:@base-ui|lucide-react|@floating-ui|aria-hidden|tabbable)[\\/]/, priority: 30 },
            { name: "vendor-tanstack-table", test: /node_modules[\\/]@tanstack[\\/](?:react-table|table-core|react-virtual|virtual-core)[\\/]/, priority: 32 },
            { name: "vendor-tanstack-form", test: /node_modules[\\/](?:@tanstack[\\/](?:react-form|form-core)|valibot)[\\/]/, priority: 32 },
            { name: "vendor-tanstack-core", test: /node_modules[\\/]@tanstack[\\/]/, priority: 25 },
            // 2. Heavy lazy-only vendors (must remain strictly separated from initial entry)
            { name: "vendor-gfx", test: /node_modules[\\/]three[\\/]/, priority: 30 },
            { name: "vendor-echarts", test: /node_modules[\\/](?:echarts|zrender)[\\/]/, priority: 30 },
            { name: "vendor-d3", test: /node_modules[\\/]d3(?:-|[\\/])/, priority: 30 },
            { name: "vendor-lunar", test: /node_modules[\\/]lunar-javascript[\\/]/, priority: 30 },
            { name: "vendor-astro-calc", test: /node_modules[\\/](?:astronomy-engine|tz-lookup|geomagnetism)[\\/]/, priority: 30 },
            { name: "vendor-ai-sdk", test: /node_modules[\\/]@earendil-works[\\/]/, priority: 30 },
            { name: "vendor-utils", test: /node_modules[\\/](?:marked|qrcode)[\\/]/, priority: 25 },
            { name: "vendor-pdf-lib", test: /node_modules[\\/]@?pdf-lib[\\/]/, priority: 30 },
            { name: "vendor-pdfjs", test: /node_modules[\\/]pdfjs-dist[\\/]/, priority: 30 },
            { name: "vendor-doc", test: /node_modules[\\/](?:docx|mammoth|jszip)[\\/]/, priority: 30 },
            { name: "vendor-opencc-cn2t", test: /node_modules[\\/]opencc-js[\\/].*cn2t/, priority: 35 },
            { name: "vendor-opencc-t2cn", test: /node_modules[\\/]opencc-js[\\/].*t2cn/, priority: 35 },
            { name: "vendor-opencc", test: /node_modules[\\/]opencc-js[\\/]/, priority: 30 },
          ],
        },
        // 采用匿名哈希文件命名，避免暴露内部组件与业务逻辑模块命名
        chunkFileNames: "assets/[hash].js",
        entryFileNames: "assets/[hash].js",
        assetFileNames: "assets/[hash].[ext]",
      },
    },
    // Baseline 2024+ modern browser & Tauri v2 WebView target (retires legacy Chromium 83).
    target: ["chrome121", "edge121", "firefox128", "safari17.4"],
    chunkSizeWarningLimit: 1500,
  },
  ...(test ? { test } : {}),
  };
});
