import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { copyFile, mkdir, rmdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EPHEMERIS_DIR_ENV } from "../../scripts/abi/ephemeris-files.mjs";
import { WEB_RELEASE_MANIFEST } from "../../web/scripts/public-web-manifest.mjs";
import { PUBLIC_SITE_ORIGIN, SITE_RELEASE_MANIFEST } from "./site-release.mjs";
import { SITE_ROOT, verifyPublicRelease, writeSiteRelease } from "./verify-release.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const BUILD_INPUTS = [
  ".cargo", ".gitattributes", ".nvmrc", "Cargo.toml", "Cargo.lock", "LICENSE", "OPEN_SOURCE_NOTICES.md", "README.md",
  "package.json", "patches", "pnpm-lock.yaml", "pnpm-workspace.yaml", "pc-contract", "rust", "shared",
  "site", "web", "deploy/public-web", "docs/contract", "docs/legal", "backend/gateway/gateway.mjs",
  "backend/cloud-node/package.json", "backend/skill-bridge/client-pin.json", "scripts/abi",
  "scripts/audit/gen-tokens.mjs", "scripts/tests/public-web-release.test.mjs", "scripts/tests/test_production_web.py",
];
const PUBLIC_WEB_SETTINGS = {
  VITE_CLOUD_API_BASE_URL: /^https:\/\/api\.xuanyu\.app\/?$/,
  VITE_CLOUD_ARCHIVES_ENABLED: /^(?:true|false)$/,
  VITE_CLOUD_CONVERSATION_SYNC_ENABLED: /^(?:true|false)$/,
  VITE_CLOUD_LEGACY_JOBS_ENABLED: /^(?:true|false)$/,
  VITE_TRIAL_SITEKEY: /^0x[A-Za-z0-9_-]{12,100}$/,
};

function run(executable, args, { env = process.env, capture = false } = {}) {
  const result = spawnSync(executable, args, {
    cwd: ROOT, env, encoding: "utf8", stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) throw new Error("执行失败 " + executable + " " + args[0], { cause: result.error });
  return result.stdout?.trim();
}

export function validateProductionWebEnv(text) {
  const seen = new Set();
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const entry = /^([A-Z_]+)=(\S+)$/.exec(line.trim());
    if (!entry || seen.has(entry[1]) || !Object.hasOwn(PUBLIC_WEB_SETTINGS, entry[1]) ||
        !PUBLIC_WEB_SETTINGS[entry[1]].test(entry[2])) {
      throw new Error("Web 公开配置第 " + (index + 1) + " 行超出允许范围");
    }
    seen.add(entry[1]);
  }
  if (!seen.has("VITE_CLOUD_API_BASE_URL")) throw new Error("Web 公开配置缺少账号 API 地址");
}

function checkReleaseInputs() {
  const changes = run("git", ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--", ...BUILD_INPUTS,
    ":(exclude)web/.artifacts/", ":(exclude)web/.vitest/"], { capture: true });
  if (changes) throw new Error("发布输入含未纳入此提交的改动。请逐项审核并提交，或先运行本地候选构建。");
  for (const file of ["web/.env", "web/.env.local", "web/.env.production.local", "site/.env", "site/.env.local", "site/.env.production.local"]) {
    if (existsSync(path.join(ROOT, file))) throw new Error("正式发布依赖已提交配置，请先核对本机覆盖文件 " + file);
  }
  const revision = run("git", ["rev-parse", "--verify", "HEAD"], { capture: true });
  if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error("无法确认发布提交");
  validateProductionWebEnv(run("git", ["show", revision + ":web/.env.production"], { capture: true }));
  return revision;
}

async function digestFile(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

export function packageManagerCommand(execPath, node = process.execPath) {
  if (/\.(?:[cm]?js)$/i.test(execPath ?? "")) return [node, execPath];
  if (execPath && path.isAbsolute(execPath) && !/\.(?:cmd|bat|ps1)$/i.test(execPath)) return [execPath];
  throw new Error("请通过 pnpm release:build 使用项目锁定的包管理器");
}

export function formalReleaseEnvironment(env) {
  return Object.fromEntries(Object.entries(env).filter(([name]) =>
    !/^(VITE_|HOROSA_BROWSER_|CARGO_TARGET_DIR$|HOROSA_EPHE_PATH$)/i.test(name) &&
    name.toUpperCase() !== EPHEMERIS_DIR_ENV));
}

async function buildRelease(revision) {
  const node = process.execPath;
  const python = process.platform === "win32" ? "python" : "python3";
  const [pnpm, ...pnpmArgs] = packageManagerCommand(process.env.npm_execpath, node);
  const env = formalReleaseEnvironment(process.env);
  run(python, ["-X", "utf8", "-B", "deploy/public-web/pack-browser-source.py", revision, "--verify-worktree", "--before-wasm"], { env });
  run(pnpm, [...pnpmArgs, "verify", "--only=contract,gen-ts-client,ui-sharing,public-web-release"], { env });
  run(python, ["-X", "utf8", "-B", "-m", "unittest", "discover",
    "-s", "scripts/tests", "-p", "test_production_web.py"], { env });
  const cargo = env.CARGO || "cargo";
  run(cargo, ["xtask", "check-layers"], { env });
  run(cargo, ["test", "--locked", "-p", "horosa-service", "election_scan_protocols_match_final_http_observations", "--lib"], { env });
  run(node, ["scripts/abi/build-wasm.mjs"], { env });
  run(python, ["-X", "utf8", "-B", "deploy/public-web/pack-browser-source.py", revision, "--verify-worktree"], { env });
  const source = "source/horosa-" + revision + "-source.tar.gz";
  const workingDirectory = path.join(ROOT, "target/public-web-release-prep");
  await mkdir(workingDirectory);
  const archive = path.join(workingDirectory, "browser-source.tar.gz");
  try {
    run(python, ["deploy/public-web/pack-browser-source.py", revision, archive], { env });
    run(pnpm, [...pnpmArgs, "--dir", "web", "build"], { env: {
      ...env, HOROSA_BROWSER_CALCULATION: "1", HOROSA_BROWSER_SOURCE_URL: source,
      HOROSA_BROWSER_SOURCE_SIZE: String((await stat(archive)).size), HOROSA_BROWSER_SOURCE_SHA256: await digestFile(archive),
    } });
    run(pnpm, [...pnpmArgs, "build:site"], { env: { ...env, SITE_ORIGIN: PUBLIC_SITE_ORIGIN } });
    if (checkReleaseInputs() !== revision) throw new Error("发布输入在构建期间变化，请复核后重新构建");
    const output = path.join(ROOT, "web/dist", source);
    await mkdir(path.dirname(output), { recursive: true });
    await copyFile(archive, output);
    await writeSiteRelease();
    const release = await verifyPublicRelease({ siteRoot: SITE_ROOT, sourceRevision: revision });
    const replayOutput = run(node, ["scripts/abi/smoke-browser.mjs", "--all-scans", "--release-root", "web/dist"],
      { env, capture: true });
    const calculation = JSON.parse(replayOutput.split(/\r?\n/).at(-1));
    if (calculation.webRelease !== release.version || calculation.manifestSha256 !== release.manifestSha256.web) {
      throw new Error("计算回放与已验收的 Web 发布清单不一致");
    }
    const [webManifest, siteManifest] = await Promise.all([
      digestFile(path.join(ROOT, "web/dist", WEB_RELEASE_MANIFEST)),
      digestFile(path.join(SITE_ROOT, SITE_RELEASE_MANIFEST)),
    ]);
    if (webManifest !== release.manifestSha256.web || siteManifest !== release.manifestSha256.site) {
      throw new Error("回放计算用例期间发布清单发生变化");
    }
    return { ...release, calculation };
  } finally {
    if (existsSync(archive)) await unlink(archive);
    await rmdir(workingDirectory);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const flags = process.argv.slice(2);
    if (flags.length > 1 || (flags.length === 1 && flags[0] !== "--check-inputs")) throw new Error("用法 pnpm release:build [--check-inputs]");
    const revision = checkReleaseInputs();
    if (flags.length === 1) console.log("发布输入检查通过 " + revision);
    else console.log(JSON.stringify(await buildRelease(revision)));
  } catch (error) {
    console.error("发布构建未完成：" + error.message);
    process.exitCode = 1;
  }
}
