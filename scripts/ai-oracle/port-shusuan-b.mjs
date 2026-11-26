/**
 * task-25 逐字移植：把原版数术族 B 的快照/引擎源文件搬入 web/src/ai/original/shusuan/。
 *
 * 规则（与仓库既有 vendored 件一致）：
 *  - 文件头加 `[ported-shusuan]` 段：原版路径 + 实测 sha256 + 归一化说明；
 *  - 正文逐字，仅改 import 路径（原版 utils/ → 本目录 ./ 或本仓既有 vendored 件）；
 *  - 数据 JSON 原样复制（字节级），并记录 sha256。
 *
 * 用法：node scripts/ai-oracle/port-shusuan-b.mjs
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";

const ORIGINAL_ROOT =
  "C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src";
const TARGET_ROOT = new URL("../../web/src/ai/original/shusuan/", import.meta.url);
const DATA_DIR = new URL("./data/", TARGET_ROOT);

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

mkdirSync(TARGET_ROOT, { recursive: true });
mkdirSync(DATA_DIR, { recursive: true });

/** 源文件 → 目标文件名 + import 归一化映射（原样字符串替换） */
const files = [
  {
    from: "utils/canpingLocal.js",
    to: "canpingLocal.js",
    note: "邵子参评数本地引擎 + buildSnapshotText 快照 builder",
    imports: [["from './data/canpingTiaowen.json'", "from './data/canpingTiaowen.json'"]],
  },
  {
    from: "utils/heluoLocal.js",
    to: "heluoLocal.js",
    note: "河洛理数本地引擎 + buildSnapshotText 快照 builder",
    imports: [
      ["from './data/heluoTiaowen.json'", "from './data/heluoTiaowen.json'"],
      ["from './dateStrSafe'", "from '../../eastern/dateStrSafe'"],
      ["from './beijingTimeShift'", "from '../../../platform/zeri/beijingTimeShift.js'"],
    ],
  },
  {
    from: "utils/zhengchuanSnapshot.js",
    to: "zhengchuanSnapshot.js",
    note: "神数正传 AI 快照 builder（纯函数，无外部依赖）",
    imports: [],
  },
];

for (const item of files) {
  const srcPath = `${ORIGINAL_ROOT}/${item.from}`;
  const buf = readFileSync(srcPath);
  const text = buf.toString("utf8");
  const hash = sha256(buf);
  let body = text;
  for (const [from, to] of item.imports) {
    if (body.includes(from)) body = body.split(from).join(to);
  }
  const header = [
    `/* [ported-shusuan] 星阙原版逐字移植 · ${item.note}（task-25）`,
    ` * 原版路径: ${item.from}`,
    ` * 原版 sha256: ${hash}`,
    ` * 归一化：仅 import 路径改写（${item.imports.map(([a, b]) => `${a} → ${b}`).join("；") || "无"}）；正文逐字。`,
    ` * 落库键见 web/src/ai/original/shusuan/keys.ts`,
    ` */`,
    ``,
  ].join("\n");
  writeFileSync(new URL(item.to, TARGET_ROOT), header + body);
  console.log(`[ok] ${item.to}  sha256=${hash}  bytes=${buf.length}`);
}

// 数据 JSON：字节级复制
const dataFiles = ["utils/data/canpingTiaowen.json", "utils/data/heluoTiaowen.json"];
for (const rel of dataFiles) {
  const srcPath = `${ORIGINAL_ROOT}/${rel}`;
  const name = rel.split("/").pop();
  const buf = readFileSync(srcPath);
  const dest = new URL(name, DATA_DIR);
  writeFileSync(dest, buf);
  console.log(`[ok] data/${name}  sha256=${sha256(buf)}  bytes=${buf.length}  exists=${existsSync(dest)}`);
}
