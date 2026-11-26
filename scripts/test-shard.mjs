#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const web = resolve(fileURLToPath(new URL("../web", import.meta.url)));
const usage = "用法：pnpm --filter horosa-web test:shard 1/4 [测试筛选或 Vitest 参数]。完整覆盖需运行并检查全部分片。";

export function parseShardArgs(args) {
  const match = /^(\d+)\/(\d+)$/.exec(args[0] || "");
  const index = Number(match?.[1]);
  const count = Number(match?.[2]);
  if (!match || !Number.isSafeInteger(index) || !Number.isSafeInteger(count) || index < 1 || count < 1 || index > count ||
      args.slice(1).some((arg) => /^--shard(?:=|$)/.test(arg))) throw new Error(usage);
  return { shard: `${index}/${count}`, vitestArgs: args.slice(1) };
}

function run() {
  let parsed;
  try { parsed = parseShardArgs(process.argv.slice(2)); }
  catch (error) { console.error(error.message); return 2; }
  console.log(`▸ Vitest 分片 ${parsed.shard}；单个分片不代表完整测试集。`);
  const result = spawnSync(process.execPath, [join(web, "node_modules", "vitest", "vitest.mjs"), "run", `--shard=${parsed.shard}`, ...parsed.vitestArgs], { cwd: web, stdio: "inherit" });
  if (result.error) console.error(`Vitest 启动失败：${result.error.message}`);
  return result.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = run();
