import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * 仓库根定位：Node 骨架需要读取 docs/contract/openapi.v1.json（唯一真值）与根 Cargo.toml 版本号。
 * 依次尝试：HOROSA_REPO_ROOT → process.cwd() → 本模块所在目录，各自向上回溯 12 层，
 * 命中判据 = 同时存在 pnpm-workspace.yaml 与 docs/contract/openapi.v1.json。
 */
export function findRepoRoot(explicit?: string): string {
  const candidates: string[] = [];
  if (explicit && explicit.trim() !== "") candidates.push(resolve(explicit));
  if (process.env.HOROSA_REPO_ROOT && process.env.HOROSA_REPO_ROOT.trim() !== "") {
    candidates.push(resolve(process.env.HOROSA_REPO_ROOT));
  }
  candidates.push(process.cwd());
  candidates.push(dirname(fileURLToPath(import.meta.url)));

  for (const start of candidates) {
    let dir = start;
    for (let depth = 0; depth < 12; depth += 1) {
      if (isRepoRoot(dir)) return dir;
      const parent = dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  throw new Error(
    "[cloud-node] 找不到仓库根（需要同时存在 pnpm-workspace.yaml 与 docs/contract/openapi.v1.json）；" +
      "请设置 HOROSA_REPO_ROOT 或 HOROSA_CONTRACT_SPEC 指向契约文件。",
  );
}

function isRepoRoot(dir: string): boolean {
  return (
    existsSync(join(dir, "pnpm-workspace.yaml")) &&
    existsSync(join(dir, "docs", "contract", "openapi.v1.json"))
  );
}

/**
 * 读根 Cargo.toml 的 [workspace.package].version（Cargo.toml:36-37 = 0.1.0），
 * 作为 /api/v1/version 与 /healthz 的版本来源，避免再维护一份常量。
 * 读不到（例如部署产物只带 dist/）返回 null，由调用方回退。
 */
export function readWorkspaceVersion(repoRoot: string): string | null {
  const cargoPath = join(repoRoot, "Cargo.toml");
  if (!existsSync(cargoPath)) return null;
  const text = readFileSync(cargoPath, "utf8");
  const section = /^\[workspace\.package\]$/m.exec(text);
  if (!section) return null;
  const rest = text.slice(section.index + section[0].length);
  const next = /^\[/m.exec(rest);
  const body = next ? rest.slice(0, next.index) : rest;
  const version = /^\s*version\s*=\s*"([^"]+)"/m.exec(body);
  return version?.[1] ?? null;
}
