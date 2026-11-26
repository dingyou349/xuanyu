import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { shellWorkerSource } from "./src/offline";
import { WEB_RELEASE_FILE, webReleaseStamp } from "./src/platform/webRelease";
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type UserConfig } from 'vite';
import { astrodataDevelopment } from './scripts/astrodata-development';
import type { IncomingMessage } from 'node:http';
import { HttpsProxyAgent } from 'https-proxy-agent';
// @ts-expect-error Reviewed fallback for the pinned Base UI focus manager.
import { baseUiFocusOptimizePlugin, baseUiFocusVitePlugin } from './scripts/baseUiFocusCompat.mjs';
// @ts-expect-error The local host supervisor also runs in the Node script suite.
import { localBackendPlugin } from './scripts/local-backend.mjs';
// @ts-expect-error The publishing helper is shared with the Node build tools.
import { browserCalculationBuild } from './scripts/browser-calculation.mjs';
// @ts-expect-error Also used by the standalone Astrodata build command.
import { astrodataProduction } from './scripts/build-astrodata-ui.mjs';
// @ts-expect-error Shared with the plain Node release verifier.
import { ASTRODATA_PAGE, describeReleaseFile, releaseVersion, validateReleaseManifest, WEB_RELEASE_MANIFEST } from './scripts/public-web-manifest.mjs';
// @ts-expect-error Public file selection also runs without a TS loader.
import { publicWebFiles } from './scripts/public-web-files.mjs';
import { publicCloudV2Route } from '../shared/api/public-cloud-v2.mjs';
const taskWebDirectory = path.dirname(fileURLToPath(import.meta.url));

// 默认通过本机统一网关；旧服务地址仅在显式配置时保留兼容。
function apiProxy(env: Record<string, string>, gatewayTarget: string) {
  const apiTarget = env.HOROSA_API_TARGET?.trim() || gatewayTarget;
  const accountApiTarget = env.HOROSA_ACCOUNT_API_TARGET?.trim() || env.HOROSA_API_TARGET?.trim() || gatewayTarget;
  // The legacy Java stack already selects HOROSA_API_TARGET; keep its old
  // companion predict service unless a separate target is explicitly set.
  const predictTarget = env.HOROSA_PREDICT_TARGET?.trim() || (env.HOROSA_API_TARGET?.trim() ? "http://127.0.0.1:19089" : gatewayTarget);
  // HTTPS virtual hosts require their own Host header; keep local defaults unchanged.
  const tunnel = env.HOROSA_ACCOUNT_HTTPS_PROXY?.trim();
  const accountProxy = accountApiTarget.startsWith('https://')
    ? { target: accountApiTarget, changeOrigin: true, ...(tunnel ? { agent: new HttpsProxyAgent(tunnel) } : {}) }
    : accountApiTarget;
  const v2Proxy = {
    ...(typeof accountProxy === 'string' ? { target: accountProxy, changeOrigin: true } : accountProxy),
    bypass(request: IncomingMessage): false | void {
      const requestPath = (request.url ?? '').split('?', 1)[0];
      const method = request.method === 'OPTIONS'
        ? String(request.headers['access-control-request-method'] ?? '').toUpperCase()
        : request.method;
      if (!publicCloudV2Route(method, requestPath)) return false;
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
  const env = loadEnv(mode, taskWebDirectory, 'HOROSA_');
  const repoRoot = path.resolve(taskWebDirectory, '..');
  const browserCalculation = command === "build" ? browserCalculationBuild(repoRoot, env) : null;
  const publicSource = browserCalculation?.assets.sourceUrl;
  const gatewayTarget = env.HOROSA_GATEWAY_TARGET?.trim() || "http://127.0.0.1:8092";
  const proxy = apiProxy(env, gatewayTarget);
  // Test discovery reads the Web source graph. Load it only for Vitest.
  const test = command === "serve" && !isPreview && (mode === "test" || process.env.VITEST === "true")
    ? (await import("./vitest.settings")).webTestConfig(taskWebDirectory)
    : undefined;
  return {
  base: "./",
  define: browserCalculation ? { __HOROSA_BROWSER_CALCULATION__: JSON.stringify(browserCalculation.assets) } : {},
  resolve: { alias: [{find:"@",replacement:path.resolve(taskWebDirectory, "src")}], dedupe:['react','react-dom'] },
  optimizeDeps: {
    rolldownOptions: { plugins: [baseUiFocusOptimizePlugin()] },
  },
  plugins: [
    astrodataDevelopment(),
    astrodataProduction(),
    publicSource ? publicWebFiles(repoRoot) : undefined,
    localBackendPlugin(repoRoot, env, proxy, gatewayTarget),
    baseUiFocusVitePlugin(),
    tailwindcss(),
    react(),
    browserCalculation?.plugin,
    {
      name: "horosa-web-minify",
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
      name: "horosa-static-shell",
      apply: "build",
      enforce: "post",
      generateBundle: {
        // Vite's import analysis rewrites code in its normal generateBundle hook.
        order: "post",
        handler(_options, bundle) {
          const files = Object.keys(bundle)
            .filter((name) => name === "index.html" || name.startsWith("assets/"))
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
            html.source = html.source.replace(/<\/head>/i, `  ${webReleaseStamp(version)}\n  </head>`);
            const versionInfo = JSON.stringify({ version }) + "\n";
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
  server: { port: 5173, proxy },
  preview: { port: 5173, proxy },
  build: {
    copyPublicDir: !publicSource,
    sourcemap: false,
    minify: "oxc",
    rolldownOptions: {
      output: {
        manualChunks(id) {
          // 1. Vendor core (React & DOM)
          if (id.includes("node_modules/react") || id.includes("node_modules/react-dom")) {
            return "vendor-core";
          }
          // 2. Vendor 3D / Graphics (Three.js)
          if (id.includes("node_modules/three")) {
            return "vendor-gfx";
          }
          // 3. Vendor Data visualization (Echarts & D3)
          if (id.includes("node_modules/echarts") || id.includes("node_modules/zrender")) {
            return "vendor-echarts";
          }
          if (id.includes("node_modules/d3") || id.includes("node_modules/d3-")) {
            return "vendor-d3";
          }
          // 4. Vendor UI primitives & Icons (Base UI, Lucide)
          if (
            id.includes("node_modules/@base-ui") ||
            id.includes("node_modules/lucide-react")
          ) {
            return "vendor-ui";
          }
          // 5. Vendor Utilities (lunar-javascript, marked, qrcode)
          if (id.includes("node_modules/lunar-javascript")) {
            return "vendor-lunar";
          }
          if (id.includes("node_modules/marked") || id.includes("node_modules/qrcode")) {
            return "vendor-utils";
          }
        },
        // 采用匿名哈希文件命名，避免暴露内部组件与业务逻辑模块命名
        chunkFileNames: "assets/[hash].js",
        entryFileNames: "assets/[hash].js",
        assetFileNames: "assets/[hash].[ext]",
      },
    },
    // Android's supported system WebView includes Chromium 83. Lower newer
    // syntax in every lazy chunk as well as the application entry point.
    target: "chrome83",
    chunkSizeWarningLimit: 1500,
  },
  ...(test ? { test } : {}),
  };
});
