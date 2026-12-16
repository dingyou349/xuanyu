import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { createServer, type ViteDevServer } from "vite";

const run = promisify(execFile);

export function findChromiumHeadlessShell(): string | undefined {
  const cache = join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
  const shells = existsSync(cache)
    ? readdirSync(cache)
        .filter((name) => name.startsWith("chromium_headless_shell-"))
        .sort()
        .reverse()
        .map((name) => join(cache, name, "chrome-headless-shell-win64", "chrome-headless-shell.exe"))
    : [];
  return [process.env.CHROME_HEADLESS_SHELL, ...shells, "/usr/bin/chromium-headless-shell"].find(
    (candidate): candidate is string => !!candidate && existsSync(candidate),
  );
}

export function contrast(
  color: string,
  background: string,
  { allowTranslucent = false }: { allowTranslucent?: boolean } = {},
): number {
  const luminance = (value: string) => {
    const parts = value.match(/[\d.]+/g)?.map(Number) ?? [];
    if (parts.length < 3 || (parts.length > 3 && (allowTranslucent ? parts[3] === 0 : parts[3] < 1))) return null;
    const linear = parts.slice(0, 3).map((channel) => {
      const n = channel / 255;
      return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
    });
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  };
  const a = luminance(color);
  const b = luminance(background);
  return a === null || b === null ? 0 : (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export interface ChromiumFixtureOptions {
  cachePrefix: string;
  entry: string;
  route: string;
  doneRoute: string;
  label?: string;
  include?: string[];
  timeoutMs?: number;
  maxBuffer?: number;
  errorTail?: number;
}

export interface ChromiumFixtureHandle {
  origin: string;
  capture: (flags?: string[], query?: string, overrides?: { timeoutMs?: number }) => Promise<Record<string, any>>;
  screenshot: (target: string, size: string, query?: string, timeoutMs?: number) => Promise<void>;
  close: () => Promise<void>;
}

export async function startChromiumFixture(
  browser: string,
  options: ChromiumFixtureOptions,
): Promise<ChromiumFixtureHandle> {
  const cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), options.cachePrefix));
  const include = options.include?.length ? options.include : ["use-sync-external-store/shim"];
  const server: ViteDevServer = await createServer({
    cacheDir: cacheDirectory,
    configFile: "vite.config.ts",
    logLevel: "error",
    clearScreen: false,
    optimizeDeps: { entries: [options.entry], include },
    server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, watch: null },
    plugins: [
      {
        name: `${options.cachePrefix}-fixture`,
        configureServer(vite) {
          let pending: ServerResponse | undefined;
          vite.middlewares.use(options.doneRoute, (_req, res) => {
            pending?.end();
            pending = undefined;
            res.end("ok");
          });
          vite.middlewares.use(options.route, (_req, res) => {
            pending = res;
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.error?.stack||e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.reason?.stack||String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch(${JSON.stringify(options.doneRoute)})}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import(${JSON.stringify("/" + options.entry)}).catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e?.stack||String(e)}));</script></body></html>`);
          });
        },
      },
    ],
  });
  await server.listen();
  await server.environments.client.transformRequest("/" + options.entry);
  await server.environments.client.waitForRequestsIdle();
  const addr = server.httpServer!.address();
  if (!addr || typeof addr === "string") throw new Error("Vite did not open a TCP port");
  const origin = `http://127.0.0.1:${addr.port}`;
  const label = options.label ?? options.cachePrefix;

  return {
    origin,
    async capture(flags: string[] = [], query = "", overrides?: { timeoutMs?: number }) {
      const { stdout } = await run(
        browser,
        ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run", "--dump-dom", ...flags, `${origin}${options.route}${query}`],
        { timeout: overrides?.timeoutMs ?? options.timeoutMs ?? 90000, maxBuffer: options.maxBuffer ?? 12_000_000 },
      );
      const data = stdout.match(/<output id="result"[^>]*>([^<]+)<\/output>/)?.[1];
      if (!data) throw new Error(`${label} did not finish: ${stdout.slice(-(options.errorTail ?? 1200))}`);
      const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
      if (parsed.error) throw new Error(parsed.error);
      return parsed;
    },
    async screenshot(target: string, size: string, query = "", timeoutMs = 90000) {
      if (existsSync(target)) throw new Error("Screenshot already exists: " + target);
      await run(
        browser,
        ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run", `--window-size=${size}`, `--screenshot=${target}`, `${origin}${options.route}${query}`],
        { timeout: timeoutMs },
      );
    },
    async close() {
      await server?.close();
      if (!cacheDirectory || !existsSync(cacheDirectory)) return;
      const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules")));
      const actual = resolve(realpathSync(cacheDirectory));
      if (dirname(actual) !== parent || !basename(actual).startsWith(options.cachePrefix)) {
        throw new Error("Unexpected cache path: " + actual);
      }
      rmSync(actual, { recursive: true });
    },
  };
}
