import { createHash } from "node:crypto";
import path from "node:path";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { Plugin } from "vite";
import type { DianjiReleaseAssets, DianjiReleaseFile } from "../src/platform/dianjiReleaseAssets.ts";

const DIANJI_WORKER_REL = "dianji/dianji-worker.js";
const DIANJI_RUNTIME_RELS = [
  "astrodata/vendor/sql-wasm.js",
  "astrodata/vendor/sql-wasm.wasm",
  "astrodata/vendor/fflate.min.js",
] as const;

function hashFileSync(filePath: string): { size: number; sha256: string } {
  const bytes = readFileSync(filePath);
  return {
    size: bytes.byteLength,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

/**
 * Computes deterministic, content-addressed metadata for the 186-book DianJi
 * offline database and its browser worker/runtime dependencies.
 */
export function resolveDianjiReleaseAssets(repoRoot: string): DianjiReleaseAssets | null {
  const dbSource = path.resolve(repoRoot, "rust/xuanyu-core/resources/dianji/dianji.sqlite");
  const publicRoot = path.resolve(repoRoot, "web/public");
  const workerSource = path.join(publicRoot, DIANJI_WORKER_REL);
  if (!existsSync(dbSource) || !existsSync(workerSource)) return null;

  const dbDigest = hashFileSync(dbSource);
  const dbUrl = `dianji/${dbDigest.sha256.slice(0, 24)}-dianji.sqlite`;
  const workerDigest = hashFileSync(workerSource);

  const runtime: DianjiReleaseFile[] = [];
  for (const rel of DIANJI_RUNTIME_RELS) {
    const filePath = path.join(publicRoot, rel);
    if (!existsSync(filePath)) return null;
    const digest = hashFileSync(filePath);
    runtime.push({ url: rel, size: digest.size, sha256: digest.sha256 });
  }

  const totalBytes =
    dbDigest.size +
    workerDigest.size +
    runtime.reduce((sum, item) => sum + item.size, 0);

  return {
    booksVersion: dbDigest.sha256.slice(0, 16),
    db: { url: dbUrl, size: dbDigest.size, sha256: dbDigest.sha256 },
    worker: { url: DIANJI_WORKER_REL, size: workerDigest.size, sha256: workerDigest.sha256 },
    runtime,
    totalBytes,
  };
}

/**
 * Single-source asset plugin for `dianji.sqlite` (20.74 MiB).
 * Keeps only ONE copy in Git under `rust/xuanyu-core/resources/dianji/dianji.sqlite`,
 * streams it at both `/dianji/<hash24>-dianji.sqlite` and legacy `/dianji/dianji.sqlite`
 * during Vite dev, and emits the content-addressed `dianji/<hash24>-dianji.sqlite`
 * into the Vite bundle on production build so CDN/browser caches update cleanly.
 */
export function dianjiAssetsPlugin(
  repoRoot: string,
  precomputed?: DianjiReleaseAssets | null,
  options?: { skipEmitDb?: boolean },
): Plugin {
  const sourcePath = path.resolve(repoRoot, "rust/xuanyu-core/resources/dianji/dianji.sqlite");
  let isBuild = false;
  let resolvedAssets: DianjiReleaseAssets | null = precomputed ?? null;
  const skipEmitDb = Boolean(options?.skipEmitDb);

  const ensureAssets = () => {
    if (!resolvedAssets) {
      resolvedAssets = resolveDianjiReleaseAssets(repoRoot);
    }
    return resolvedAssets;
  };

  return {
    name: "xuanyu-dianji-assets",
    configResolved(config) {
      isBuild = config.command === "build";
    },
    configureServer(server) {
      const workerSource = path.resolve(repoRoot, "web/public", DIANJI_WORKER_REL);
      server.watcher.on("change", (changedFile) => {
        if (path.resolve(changedFile) === workerSource) {
          resolvedAssets = resolveDianjiReleaseAssets(repoRoot);
          void server.restart();
        }
      });
      server.middlewares.use((request, response, next) => {
        const pathname = (request.url ?? "").split("?", 1)[0];
        const assets = ensureAssets();
        const hashedPath = assets ? `/${assets.db.url}` : "";
        const isDianjiDb =
          pathname === "/dianji/dianji.sqlite" ||
          (hashedPath !== "" && pathname === hashedPath);
        if (!isDianjiDb) return next();
        if (request.method !== "GET" && request.method !== "HEAD") return next();
        if (!existsSync(sourcePath)) {
          response.statusCode = 404;
          response.end("dianji.sqlite not found");
          return;
        }
        const stat = statSync(sourcePath);
        response.statusCode = 200;
        response.setHeader("Content-Type", "application/octet-stream");
        response.setHeader("Content-Length", String(stat.size));
        response.setHeader(
          "Cache-Control",
          pathname === hashedPath ? "public, max-age=31536000, immutable" : "public, max-age=3600",
        );
        if (assets) {
          response.setHeader("ETag", `"${assets.db.sha256}"`);
        }
        if (request.method === "HEAD") {
          response.end();
          return;
        }
        createReadStream(sourcePath).pipe(response);
      });
    },
    async buildStart() {
      if (!isBuild || skipEmitDb || !existsSync(sourcePath)) return;
      const assets = ensureAssets();
      const fileName = assets?.db.url ?? "dianji/dianji.sqlite";
      this.emitFile({
        type: "asset",
        fileName,
        source: await readFile(sourcePath),
      });
    },
  };
}
