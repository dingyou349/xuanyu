import path from "node:path";
import { createReadStream, existsSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { Plugin } from "vite";

/**
 * Single-source asset plugin for `dianji.sqlite` (20.74 MiB).
 * Keeps only ONE copy in Git under `rust/xuanyu-core/resources/dianji/dianji.sqlite`,
 * streams it directly at `/dianji/dianji.sqlite` during Vite dev, and emits it into
 * the Vite bundle as `dianji/dianji.sqlite` on production build so `release-manifest.json`
 * tracks its exact size and SHA-256 alongside all other public web assets.
 */
export function dianjiAssetsPlugin(repoRoot: string): Plugin {
  const sourcePath = path.resolve(repoRoot, "rust/xuanyu-core/resources/dianji/dianji.sqlite");
  let isBuild = false;

  return {
    name: "xuanyu-dianji-assets",
    configResolved(config) {
      isBuild = config.command === "build";
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const pathname = (request.url ?? "").split("?", 1)[0];
        if (pathname !== "/dianji/dianji.sqlite") return next();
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
        response.setHeader("Cache-Control", "public, max-age=3600");
        if (request.method === "HEAD") {
          response.end();
          return;
        }
        createReadStream(sourcePath).pipe(response);
      });
    },
    async buildStart() {
      if (!isBuild || !existsSync(sourcePath)) return;
      this.emitFile({
        type: "asset",
        fileName: "dianji/dianji.sqlite",
        source: await readFile(sourcePath),
      });
    },
  };
}
