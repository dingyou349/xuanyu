#!/usr/bin/env node
// 星历数据交付契约（task-84）。
//
// wasm32-unknown-unknown 下 swisseph 走 fmemopen 内存文件：宿主（对拍脚本 / 未来 web 胶水）
// 用 horosa_alloc 把字节写进 wasm 线性内存，再调 C 导出 horosa_ephemeris_add 注册，
// swisseph 的 fopen 兼容层按 basename 命中后返回 fmemopen 句柄。
//
// 只交付真正被用到的 6 个文件（2.16 MiB raw）：
//   sepl_18.se1   484,061 B  1800-2400 行星片段（Retflag/SEFLG_SWIEPH 必需）
//   semo_18.se1 1,304,771 B  月亮片段（缺它 SWIEPH 会静默降级到 Moshier，Moon 约 0.970 角秒误差）
//   seas_18.se1   223,004 B  恒星黄道片段（SEFLG_SIDEREAL / ayanamsa 路径；对拍实测缺它会报 not found in PATH）
//   sefstars.txt 136,618 B   固定星表（新格式，swi_fopen 首选；native 实际用的就是它）
//   fixstars.cat 106,145 B   固定星表（旧格式，仅当 sefstars.txt 缺失时退回；保持与 native 相同的回退行为）
//   seorbel.txt     6,063 B  Uranian（TNP/Cupido..Poseidon）轨道元素表；缺它会退回 swisseph 内置 Neely 表，
//                             Kronos 半长轴 64.81960 vs 表里 64.81690，实测把 germany 的 Kronos 黄经推偏 19.8″。
// 完整资源目录 120.88 MiB，这里只用 1.4%，不允许整体打包。
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

/** 允许用环境变量指定星历目录（CI / 打包机可能不在源码树原位）。 */
export const EPHEMERIS_DIR_ENV = "HOROSA_EPHE_DIR";

/** 交付清单：名字顺序即注册顺序，也是文档里的大小表格顺序。 */
export const EPHEMERIS_FILES = Object.freeze([
  "sepl_18.se1",
  "semo_18.se1",
  "seas_18.se1",
  "sefstars.txt",
  "fixstars.cat",
  // Uranian 行星（body 40..47）走 swisseph 的虚星分支 swi_osc_el_plan →
  // read_elements_file（rust/horosa-ephe/vendor/swisseph/swemplan.c:694）先 fopen(SE_FICTFILE="seorbel.txt")，
  // 打不开才退回内置 plan_oscu_elem（同文件 :522-531，SE_NEELY 段）。两侧元素表不是同一份：
  //   Kronos 半长轴  seorbel.txt:31 64.81690  vs  swemplan.c:527 内置 64.81960
  // 因此不注册 seorbel.txt 时 wasm 的 Kronos 黄经与 native 差 5.5e-3 度（≈19.8″），midpoints 再继承其一半。
  "seorbel.txt",
]);

/** 3 个文件的期望字节数（原生资源目录实测；用于发现「打包了错的星历」）。 */
export const EPHEMERIS_EXPECTED_SIZES = Object.freeze({
  "sepl_18.se1": 484061,
  "semo_18.se1": 1304771,
  // 恒星黄道（SEFLG_SIDEREAL / swe_set_sid_mode 的 ayanamsa 路径）会打开 seas_18.se1；
  // 缺它时 swisseph 在算到 sidereal 位置时报 SwissEph file 'seas_18.se1' not found in PATH。
  "seas_18.se1": 223004,
  // native 的 swi_fopen 先找 sefstars.txt、失败才退回旧的 fixstars.cat；两边的星名解析因此可能不同：
  // 派的盘里出现 ",41Ari" 这类 Bayer 名时，只带 fixstars.cat 的 wasm 会报 star ,41Ari not found（实测）。
  // 同时带两个文件才能保证 wasm 与 native 打开的是**同一份**星表。
  "sefstars.txt": 136618,
  "fixstars.cat": 106145,
  // Uranian 轨道元素表（见 EPHEMERIS_FILES 里的说明；缺它 Kronos 偏 19.8″）。
  "seorbel.txt": 6063,
});

/** 合计 2,260,662 B（2.16 MiB）。 */
export const EPHEMERIS_TOTAL_BYTES = Object.values(EPHEMERIS_EXPECTED_SIZES).reduce((a, b) => a + b, 0);

export function defaultEphemerisDir(repoRoot = resolve(HERE, '../..')) {
  return join(repoRoot, "web/src-tauri/resources/ephe");
}

/**
 * 解析星历目录：环境变量优先，其次源码树的 web/src-tauri/resources/ephe。
 * 不在这里抛错——调用方要能拿到「缺目录」的诊断信息。
 */
export function resolveEphemerisDir({ repoRoot, env = process.env } = {}) {
  const root = repoRoot ?? resolve(HERE, '../..');
  const fromEnv = (env[EPHEMERIS_DIR_ENV] ?? '').trim();
  return fromEnv.length > 0 ? resolve(fromEnv) : defaultEphemerisDir(root);
}

/**
 * 加载并校验交付清单。
 * 返回 { dir, files: [{ name, path, size, sha256, bytes }], totalBytes }；
 * 缺文件 / 大小与期望不符时抛 Error（消息里带目录与文件名，便于 CI 直接读懂）。
 */
export function loadEphemerisFiles({ repoRoot, env = process.env, verifySizes = true } = {}) {
  const dir = resolveEphemerisDir({ repoRoot, env });
  const files = [];
  const problems = [];
  for (const name of EPHEMERIS_FILES) {
    const path = join(dir, name);
    if (!existsSync(path)) {
      problems.push("缺少星历文件 " + name + "（期望在 " + dir + "）");
      continue;
    }
    const bytes = readFileSync(path);
    const size = statSync(path).size;
    const expected = EPHEMERIS_EXPECTED_SIZES[name];
    if (verifySizes && expected !== undefined && size !== expected) {
      problems.push("星历文件 " + name + " 大小不符：期望 " + expected + " B，实际 " + size + " B（" + path + "）");
    }
    files.push({ name, path, size, sha256: createHash("sha256").update(bytes).digest("hex"), bytes });
  }
  if (problems.length > 0) {
    throw new Error("星历数据交付校验失败：\n  - " + problems.join("\n  - "));
  }
  return { dir, files, totalBytes: files.reduce((sum, file) => sum + file.size, 0) };
}

const DATED_EPHEMERIS_NAME = /^se(?:as|mo|pl)([_m])(\d+)\.se1$/;

/** Same historical segments shipped with the native desktop build. */
export function extendedEphemerisNames(options) {
  return readdirSync(resolveEphemerisDir(options))
    .filter(name => (DATED_EPHEMERIS_NAME.test(name) || name === "seasnam.txt") && !EPHEMERIS_FILES.includes(name))
    .sort();
}

function readExtendedEphemeris(options) {
  const dir = resolveEphemerisDir(options);
  const names = extendedEphemerisNames(options);
  if (!names.length) throw new Error("缺少桌面版的历史星历资源");
  return names.map(name => {
    const bytes = readFileSync(join(dir, name));
    if (!bytes.length) throw new Error(`历史星历资源为空：${name}`);
    return { name, bytes };
  });
}

function extendedFileRanges(parts) {
  let offset = 0;
  return parts.map(({ name, bytes }) => {
    const file = { name, offset, size: bytes.length };
    offset += file.size;
    return file;
  });
}

function packExtendedEphemeris(parts) {
  return {
    bytes: Buffer.concat(parts.map(part => part.bytes)),
    files: extendedFileRanges(parts),
  };
}

export function loadExtendedEphemeris(options) {
  return packExtendedEphemeris(readExtendedEphemeris(options));
}

/** Package four 600-year segments per fixed interval. Browsers fetch the
 * entire set together, so dates never select a network URL. */
export function loadExtendedEphemerisBundles(options) {
  const parts = readExtendedEphemeris(options);
  const groups = new Map();
  const legacyHash = createHash("sha256");
  let legacySize = 0;
  for (const part of parts) {
    legacyHash.update(part.bytes);
    legacySize += part.bytes.length;
    const segment = DATED_EPHEMERIS_NAME.exec(part.name);
    const century = segment ? Number(segment[2]) * (segment[1] === "m" ? -1 : 1) : null;
    const group = century === null ? "tables" : Math.floor(century / 24);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(part);
  }
  return {
    bundles: Array.from(groups, ([group, entries]) => ({ group, ...packExtendedEphemeris(entries) })),
    legacy: { size: legacySize, sha256: legacyHash.digest("hex"), files: extendedFileRanges(parts) },
  };
}

/** 一行摘要，构建脚本与对拍脚本共用措辞。 */
export function describeEphemerisFiles(loaded) {
  const lines = loaded.files.map((file) => file.name.padEnd(14) + String(file.size).padStart(9) + " B  sha256 " + file.sha256.slice(0, 16));
  lines.push("合计".padEnd(13) + String(loaded.totalBytes).padStart(9) + " B（" + (loaded.totalBytes / 1048576).toFixed(2) + " MiB）");
  return lines.join("\n");
}
