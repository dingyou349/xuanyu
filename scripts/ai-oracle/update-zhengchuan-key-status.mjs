/** task-25 收尾 4：keys.ts 里 zhengchuan 状态改为 wired（可重入）。 */
import { readFileSync, writeFileSync } from "node:fs";
const url = new URL("../../web/src/ai/original/shusuan/keys.ts", import.meta.url);
let text = readFileSync(url, "utf8");

const from =
  '    status: "ported-only",\n' +
  '    note:\n' +
  '      "已就绪：ShuSuanBoard 公共层新增只读汇总出口 buildShuSuanSnapshotModels({canping, schools})（不改各校面板算法），"\n' +
  '      + "按原版要求判定 input.pillars 齐 + benming 在 才产文本；不齐 → 不写键。"\n' +
  '      + "现状事实：本仓正传五校面板尚未产出该包装模型（各只持有本校原生 Result），故 zhengchuan 键当前不写——"\n' +
  '      + "出口与闸门已有 3 例测试覆盖（ai-snapshot-shusuan-b.test.ts 公共层只读汇总出口）。",';

const to =
  '    status: "wired",\n' +
  '    note:\n' +
  '      "接线：各校面板把「本校真实原生结果」按原版包装登记到 renderers/shusuan/snapshotModels.ts"\n' +
  '      + "（邵子 ShaoziNativePanel、大定 DadingNativeYearPanel 已登记；六亲原生响应缺 lunarDay/gender，"\n' +
  '      + "除非调用方补真实 supplement 否则不登记）；ShuSuanBoard 的只读汇总出口 buildShuSuanSnapshotModels "\n' +
  '      + "按各校 builder 前置（tieban→benming / shaozi→xianTian / dading→year.items+steps / liuqin→shengxiao）"\n' +
  '      + "判定后交原版 buildZhengChuanSnapshotText；不齐 → 不写键。",';

if (text.includes(to)) {
  console.log("[skip] already wired");
} else if (!text.includes(from)) {
  console.error("[miss] zhengchuan note block not found");
} else {
  text = text.replace(from, to);
  writeFileSync(url, text);
  console.log("[ok] zhengchuan → wired");
}
