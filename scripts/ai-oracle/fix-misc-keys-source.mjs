/**
 * task-18 收尾 2：keys.ts 的 source 字段必须是纯路径（断言校验 .js/.jsx 结尾），
 * 说明性文字拆到 sourceNote 字段。幂等。
 */
import { readFileSync, writeFileSync } from "node:fs";

const url = new URL("../../web/src/ai/original/misc/keys.ts", import.meta.url);
let text = readFileSync(url, "utf8");

// ① 接口加 sourceNote?: string
const ifaceFrom = `  /** 原版 builder 出处（相对 astrostudyui/src） */
  sourceRelPath: string;`;
const ifaceTo = `  /** 原版 builder 出处（相对 astrostudyui/src；**纯路径**，不含注释） */
  sourceRelPath: string;
  /** 出处补充说明（如同文件内的具体导出符号；不参与路径校验） */
  sourceNote?: string;`;

// ② fengshui：路径与说明拆开
const fsFrom = `    sourceRelPath: "components/fengshui/FengShuiMain.js（快照正文 builder: components/fengshui/LiqiWorkspace.js buildSnapshot）",`;
const fsTo = `    sourceRelPath: "components/fengshui/FengShuiMain.js",
    sourceNote: "快照正文 builder 在同目录 LiqiWorkspace.js:buildSnapshot（本仓逐字随包于 platform/fengshui/LiqiWorkspace.jsx:1286）",`;

const patches = [
  [ifaceFrom, ifaceTo],
  [fsFrom, fsTo],
];

let changed = 0;
for (const [from, to] of patches) {
  if (!text.includes(from)) {
    console.error(`[miss] ${from.slice(0, 60)}`);
    continue;
  }
  text = text.replace(from, to);
  changed += 1;
}
writeFileSync(url, text);
console.log(`keys.ts patched: ${changed}`);
