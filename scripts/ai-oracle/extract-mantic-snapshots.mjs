#!/usr/bin/env node
/**
 * 卜术族 AI 快照构建器「逐字提取」工具（task-17）。
 *
 * 目的：把星阙原版 `astrostudyui/src` 里的 `build*Snapshot*` 文本构建器**逐字**切出来，
 * 生成 `web/src/ai/original/mantic/<key>Snapshot.ts`（文件头带来源相对路径 + sha256），
 * 而不是手抄一份（手抄既慢又无法证明「逐字」）。
 *
 * 做法：
 * 1. 只切「顶层声明块」（function / const / let / var / class），用花括号配对切片，保持原文缩进；
 * 2. 从 roots 出发做**传递闭包**：正文里出现的标识符若在同文件有顶层声明，一并切出；
 * 3. 正文里出现但同文件没有的导入名，记进文件头 `UNRESOLVED` 注释（由人工补 shim 或裁剪）；
 * 4. 输出文件顶部固定写：来源相对路径、源文件 sha256、提取条目、生成命令。
 *
 * 用法：
 *   node scripts/ai-oracle/extract-mantic-snapshots.mjs            # 生成全部
 *   node scripts/ai-oracle/extract-mantic-snapshots.mjs bazi       # 只生成一个
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../..");
const ORIGINAL_ROOT = resolve(
  REPO,
  "../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
);
const OUT_DIR = resolve(REPO, "web/src/ai/original/mantic");

/** 每个键：输出文件名 / 源文件 / 要提取的根符号 / 期望导出名。 */
const SPECS = [
  { key: "qimen", out: "qimenSnapshot.ts", src: "components/dunjia/DunJiaCalc.js",
    roots: ["buildDunJiaSnapshotText"], exports: { buildDunJiaSnapshotText: "buildQimenSnapshotText" } },
  { key: "sixyao", out: "sixyaoSnapshot.ts", src: "components/guazhan/GuaZhanMain.js",
    roots: ["buildGuaSnapshotText"], exports: { buildGuaSnapshotText: "buildSixyaoSnapshotText" } },
  { key: "liureng", out: "liurengSnapshot.ts", src: "components/lrzhan/LiuRengMain.js",
    roots: ["buildLiuRengSnapshotText"], exports: { buildLiuRengSnapshotText: "buildLiurengSnapshotText" } },
  { key: "taiyi", out: "taiyiSnapshot.ts", src: "components/taiyi/TaiYiCalc.js",
    roots: ["buildTaiyiSnapshotText"], exports: { buildTaiyiSnapshotText: "buildTaiyiSnapshotText" } },
  { key: "sanshiunited", out: "sanshiunitedSnapshot.ts", src: "components/sanshi/SanShiUnitedMain.js",
    roots: ["buildSanShiUnitedSnapshotText"], exports: { buildSanShiUnitedSnapshotText: "buildSanshiunitedSnapshotText" } },
  { key: "jinkou", out: "jinkouSnapshot.ts", src: "components/jinkou/JinKouMain.js",
    roots: ["buildJinKouSnapshotText"], exports: { buildJinKouSnapshotText: "buildJinkouSnapshotText" } },
  { key: "guice", out: "guiceSnapshot.ts", src: "components/guice/GuiceMain.js",
    roots: ["buildGuiceSnapshotForCase"], exports: { buildGuiceSnapshotForCase: "buildGuiceSnapshotForCase" } },
  { key: "geomancy", out: "geomancySnapshot.ts", src: "components/geomancy/GeomancyMain.js",
    roots: ["buildGeomancySnapshotText"], exports: { buildGeomancySnapshotText: "buildGeomancySnapshotText" } },
  { key: "jinkouDoc", out: "jinkouDoc.ts", src: "components/jinkou/JinKouDoc.js",
    roots: ["JINKOU_SIXIANG_SHU_COLS", "JINKOU_SIXIANG_WUXING_COLS", "JINKOU_SIXIANG_SHU", "JINKOU_SIXIANG_WUXING", "JINKOU_TIANQI_TEXT"],
    exports: { JINKOU_SIXIANG_SHU_COLS: "JINKOU_SIXIANG_SHU_COLS", JINKOU_SIXIANG_WUXING_COLS: "JINKOU_SIXIANG_WUXING_COLS", JINKOU_SIXIANG_SHU: "JINKOU_SIXIANG_SHU", JINKOU_SIXIANG_WUXING: "JINKOU_SIXIANG_WUXING", JINKOU_TIANQI_TEXT: "JINKOU_TIANQI_TEXT" } },
  { key: "lingqi", out: "lingqiSnapshot.ts", src: "components/lingqi/lingqiSnapshot.js",
    roots: ["buildLingqiSnapshotForCase", "buildLingqiSnapshotText"],
    exports: { buildLingqiSnapshotForCase: "buildLingqiSnapshotForCase", buildLingqiSnapshotText: "buildLingqiSnapshotText" } },
  { key: "xiaoliuren", out: "xiaoliurenSnapshot.ts", src: "components/xiaoliuren/XiaoLiuRenMain.js",
    roots: ["buildXiaoLiuRenSnapshotForCase", "buildXiaoLiuRenSnapshotText"],
    exports: { buildXiaoLiuRenSnapshotForCase: "buildXiaoLiuRenSnapshotForCase", buildXiaoLiuRenSnapshotText: "buildXiaoLiuRenSnapshotText" } },
  { key: "feigong", out: "feigongSnapshot.ts", src: "components/feigong/FeiGongMain.js",
    roots: ["buildFeiGongSnapshotForCase", "buildFeiGongSnapshotText"],
    exports: { buildFeiGongSnapshotForCase: "buildFeiGongSnapshotForCase", buildFeiGongSnapshotText: "buildFeiGongSnapshotText" } },
  { key: "tongshefa", out: "tongshefaSnapshot.ts", src: "components/tongshefa/TongSheFaMain.js",
    roots: ["buildTongSheFaSnapshot"], exports: { buildTongSheFaSnapshot: "buildTongSheFaSnapshot" } },
  { key: "wuzhao", out: "wuzhaoSnapshot.ts", src: "components/wuzhao/WuZhaoMain.js",
    roots: ["buildSnapshotText"], exports: { buildSnapshotText: "buildWuzhaoSnapshotText" } },
  { key: "taixuan", out: "taixuanSnapshot.ts", src: "components/taixuan/TaiXuanMain.js",
    roots: ["buildSnapshotText"], exports: { buildSnapshotText: "buildTaixuanSnapshotText" } },
  { key: "jingjue", out: "jingjueSnapshot.ts", src: "components/jingjue/JingJueMain.js",
    roots: ["buildSnapshotText"], exports: { buildSnapshotText: "buildJingjueSnapshotText" } },
  { key: "shenyishu", out: "shenyishuSnapshot.ts", src: "components/shenyishu/ShenYiShuMain.js",
    roots: ["buildSnapshotText"], exports: { buildSnapshotText: "buildShenyishuSnapshotText" } },
];

const IDENT = /[A-Za-z_$][A-Za-z0-9_$]*/g;

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

/** 建立顶层符号表：name -> { start, end, text, kind, exported, depsImported } */
function indexTopLevel(source) {
  const index = new Map();
  const declRe =
    /^(?:export\s+)?(?:async\s+)?(function\s+([A-Za-z_$][\w$]*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=|class\s+([A-Za-z_$][\w$]*))/gm;
  let match;
  while ((match = declRe.exec(source))) {
    const name = match[2] || match[3] || match[4];
    const start = match.index;
    // 顶层块结束：函数/类用花括号配对；const/let 用分号 + 行首归属（保守取到配对括号或行尾分号）
    const end = findDeclEnd(source, start);
    if (end <= start) continue;
    index.set(name, {
      start,
      end,
      text: source.slice(start, end),
      exported: /^export\s/.test(match[0]),
    });
  }
  return index;
}

/** 找声明结束位置：平衡 ()/[]/{}，遇到顶层分号或行尾即止。 */
function findDeclEnd(source, start) {
  let i = start;
  let depthBrace = 0;
  let depthParen = 0;
  let depthBracket = 0;
  let seenBrace = false;
  for (; i < source.length; i += 1) {
    const c = source[i];
    if (c === '"' || c === "'" || c === "`") {
      const quote = c;
      i += 1;
      while (i < source.length && source[i] !== quote) {
        if (source[i] === "\\") i += 1;
        i += 1;
      }
      continue;
    }
    if (c === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n") i += 1;
      continue;
    }
    if (c === "/" && source[i + 1] === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i += 1;
      i += 1;
      continue;
    }
    if (c === "{") {
      depthBrace += 1;
      seenBrace = true;
    } else if (c === "}") {
      depthBrace -= 1;
      if (seenBrace && depthBrace === 0 && depthParen === 0 && depthBracket === 0) {
        // 箭头函数体或函数体结束：吞掉紧随的 `;`
        let k = i + 1;
        while (k < source.length && source[k] === " ") k += 1;
        return source[k] === ";" ? k + 1 : i + 1;
      }
    } else if (c === "(") depthParen += 1;
    else if (c === ")") depthParen -= 1;
    else if (c === "[") depthBracket += 1;
    else if (c === "]") depthBracket -= 1;
    else if (c === ";" && depthBrace === 0 && depthParen === 0 && depthBracket === 0) {
      return i + 1;
    } else if (c === "\n" && depthBrace === 0 && depthParen === 0 && depthBracket === 0) {
      // 无花括号的单行声明（如 const X = 1）
      const tail = source.slice(start, i).trim();
      if (tail && !tail.endsWith("=") && !tail.endsWith(",") && !tail.endsWith("+")) return i;
    }
  }
  return source.length;
}

function collectImports(source) {
  const imported = new Map(); // localName -> spec
  const re = /import\s+([^;]+?)\s+from\s+['"]([^'"]+)['"];?/g;
  let m;
  while ((m = re.exec(source))) {
    const clause = m[1];
    const spec = m[2];
    const named = clause.match(/\{([^}]*)\}/);
    if (named) {
      for (const part of named[1].split(",")) {
        const piece = part.trim();
        if (!piece) continue;
        const alias = piece.split(/\s+as\s+/);
        const local = (alias[1] || alias[0]).trim();
        if (local) imported.set(local, spec);
      }
    }
    const def = clause.replace(/\{[^}]*\}/, "").replace(/^\s*,|,\s*$/g, "").trim();
    if (def && !def.startsWith("*")) imported.set(def, spec);
  }
  return imported;
}

/** 从 roots 做传递闭包，返回按源文件顺序排列的块列表。 */
function closure(source, index, roots) {
  const imports = collectImports(source);
  const included = new Set();
  const unresolved = new Set();
  const missingRoots = [];
  const queue = [...roots];
  for (const root of roots) if (!index.has(root)) missingRoots.push(root);
  while (queue.length) {
    const name = queue.shift();
    if (!name || included.has(name)) continue;
    const node = index.get(name);
    if (!node) continue;
    included.add(name);
    const identifiers = new Set(node.text.match(IDENT) || []);
    for (const id of identifiers) {
      if (id === name) continue;
      if (index.has(id) && !included.has(id)) queue.push(id);
      else if (imports.has(id)) unresolved.add(`${id} ← ${imports.get(id)}`);
    }
  }
  const blocks = [...included]
    .map((name) => ({ name, ...index.get(name) }))
    .sort((a, b) => a.start - b.start);
  return { blocks, unresolved, missingRoots, imports };
}

function emit(spec, source, sourceHash, absoluteSrc) {
  const index = indexTopLevel(source);
  const { blocks, unresolved, missingRoots } = closure(source, index, spec.roots);
  const header = [
    "/**",
    ` * 卜术族 AI 快照构建器 · 逐字提取自星阙原版（任务 task-17）`,
    " *",
    ` * 来源（相对 astrostudyui/src）：${spec.src}`,
    ` * 源文件 sha256：${sourceHash}`,
    ` * 提取符号：${blocks.map((b) => b.name).join(", ") || "（无）"}`,
    ` * 生成命令：node scripts/ai-oracle/extract-mantic-snapshots.mjs ${spec.key}`,
    " *",
    " * 严禁造假：本文件只做「原版文本排版」的机械移植，不新造字段、不补默认值。",
    " * 输入必须是本仓真实计算结果（result 与后端/原生结果同构）；无结果时由调用方不保存快照。",
    " */",
    "// @ts-nocheck —— 提取自原版 JS（保留原缩进与宽松比较），不引入类型噪声。",
  ];
  if (unresolved.size) {
    header.push("/*");
    header.push(" * UNRESOLVED：以下标识符来自原版跨模块导入，需在 web/src/ai/original/mantic/index.ts");
    header.push(" * 注入等价实现（本仓同构 helper），或证明该分支在本仓不可达后裁剪：");
    for (const line of [...unresolved].sort()) header.push(` *   - ${line}`);
    header.push(" */");
  }
  if (missingRoots.length) {
    header.push(`/* MISSING ROOTS（原版源里不存在，需人工确认）：${missingRoots.join(", ")} */`);
  }
  // 若原版源里该符号本身已带 export（如 `export function buildXxx(`），再追加 `export { … }` 会触发
  // esbuild "Multiple exports with the same name"；此时跳过该条（导出已由原块自带）。
  const bodyText = blocks.map((b) => b.text).join("\n\n");
  const exportLines = Object.entries(spec.exports || {})
    .filter(([local]) => !new RegExp(`export\\s+(?:async\\s+)?(?:function|const|let|var|class)\\s+${local}\\b`).test(bodyText))
    .map(([local, exported]) => `export { ${local} as ${exported} };`);
  const body = blocks.map((b) => b.text).join("\n\n");
  return { text: [...header, "", body, "", ...exportLines, ""].join("\n"), blocks, unresolved, missingRoots };
}

function main() {
  const only = process.argv[2];
  mkdirSync(OUT_DIR, { recursive: true });
  const report = [];
  for (const spec of SPECS) {
    if (only && spec.key !== only) continue;
    const absoluteSrc = join(ORIGINAL_ROOT, spec.src);
    let source;
    try {
      source = readFileSync(absoluteSrc, "utf8");
    } catch (error) {
      report.push({ key: spec.key, status: "SOURCE-MISSING", detail: String(error.message || error) });
      continue;
    }
    const hash = sha256(source);
    const { text, blocks, unresolved, missingRoots } = emit(spec, source, hash, absoluteSrc);
    writeFileSync(join(OUT_DIR, spec.out), text, "utf8");
    report.push({
      key: spec.key,
      status: "ok",
      out: relative(REPO, join(OUT_DIR, spec.out)),
      blocks: blocks.length,
      lines: text.split("\n").length,
      unresolved: [...unresolved],
      missingRoots,
    });
  }
  console.log(JSON.stringify(report, null, 2));
}

main();
