import { existsSync, watch } from "node:fs";
import { basename, dirname, resolve } from "node:path";

export function resolveAlternatingBinarySlots(distDir, baseName, platform = process.platform) {
  const ext = platform === "win32" ? ".exe" : "";
  return [
    resolve(distDir, `${baseName}${ext}`),
    resolve(distDir, `${baseName}.hot${ext}`),
  ];
}

export function createReloadCoordinator({ debounceMs = 350, reloadFn }) {
  let reloading = false;
  let pendingReason = null;
  let debounceTimer = null;
  let disposed = false;

  async function runReload(reason) {
    if (disposed) return;
    if (reloading) {
      pendingReason = reason;
      return;
    }
    reloading = true;
    try {
      await reloadFn(reason);
    } finally {
      reloading = false;
      if (pendingReason && !disposed) {
        const nextReason = pendingReason;
        pendingReason = null;
        void runReload(nextReason);
      }
    }
  }

  function schedule(reason) {
    if (disposed) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void runReload(reason);
    }, debounceMs);
  }

  function triggerNow(reason) {
    if (disposed) return Promise.resolve();
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    return runReload(reason);
  }

  function dispose() {
    disposed = true;
    pendingReason = null;
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  }

  return {
    schedule,
    triggerNow,
    dispose,
    isReloading: () => reloading,
  };
}

function normalizeWatchedName(filename) {
  return String(filename ?? "").replaceAll("\\", "/").replace(/^\.\//, "");
}

/**
 * Watches Go backend sources plus OpenAPI and env files using directory-level watchers
 * for single files so atomic editor/script saves (write-tmp + rename) and newly created
 * `.env.local` files continue to trigger reloads reliably on Windows/macOS/Linux.
 */
export function watchBackendSources({
  cloudDir,
  contractSpecPath,
  repoRoot,
  runtimeDir,
  shouldReload,
  onChange,
  onWarn = () => {},
}) {
  const watchers = [];

  if (cloudDir && existsSync(cloudDir)) {
    try {
      const goWatcher = watch(cloudDir, { recursive: true }, (_eventType, filename) => {
        if (!filename) return;
        const normalized = normalizeWatchedName(filename);
        if (shouldReload(normalized)) {
          onChange(`backend/cloud-go/${normalized}`);
        }
      });
      watchers.push(goWatcher);
    } catch (error) {
      onWarn(`无法启用 Go 目录监听: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (contractSpecPath) {
    const specDir = dirname(contractSpecPath);
    const specBase = basename(contractSpecPath);
    if (existsSync(specDir)) {
      try {
        const specWatcher = watch(specDir, (_eventType, filename) => {
          if (!filename || basename(normalizeWatchedName(filename)) === specBase) {
            onChange(`contracts/openapi/${specBase}`);
          }
        });
        watchers.push(specWatcher);
      } catch {
        /* ignore */
      }
    }
  }

  if (repoRoot && existsSync(repoRoot)) {
    try {
      const rootWatcher = watch(repoRoot, (_eventType, filename) => {
        if (filename && basename(normalizeWatchedName(filename)) === ".env.local") {
          onChange(".env.local");
        }
      });
      watchers.push(rootWatcher);
    } catch {
      /* ignore */
    }
  }

  if (runtimeDir && existsSync(runtimeDir)) {
    try {
      const runtimeWatcher = watch(runtimeDir, (_eventType, filename) => {
        if (filename && basename(normalizeWatchedName(filename)) === "local-dev-stack.env") {
          onChange(".runtime/local-dev-stack.env");
        }
      });
      watchers.push(runtimeWatcher);
    } catch {
      /* ignore */
    }
  }

  return {
    count: watchers.length,
    close() {
      for (const w of watchers) {
        try {
          w.close();
        } catch {
          /* ignore */
        }
      }
      watchers.length = 0;
    },
  };
}
