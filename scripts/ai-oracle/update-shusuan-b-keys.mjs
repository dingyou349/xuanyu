/** task-25 收尾 2b：keys.ts 三键状态更新（改用普通字符串拼接，避免模板内反引号）。 */
import { readFileSync, writeFileSync } from "node:fs";
const url = new URL("../../web/src/ai/original/shusuan/keys.ts", import.meta.url);
let text = readFileSync(url, "utf8");
let changed = 0;
function rep(from, to) {
  if (text.includes(to)) { console.log("[skip] already"); return; }
  if (!text.includes(from)) { console.error("[miss] " + from.slice(0, 60)); return; }
  text = text.replace(from, to);
  changed += 1;
}

const canpingFrom =
  '    status: "ported-only",\n' +
  '    note:\n' +
  '      "阻塞事实：原版 CanPingMain 先用本地引擎 calculate() 得到**完整模型**（benming/verses/dayun/liunian）再 buildSnapshotText；"\n' +
  '      + "本仓面板为原生端点面板，只拿到 Annual{rows,dayun,qiyunDetail}，缺 benming/verses（顺逆数与辞），"\n' +
  '      + "直接喂会把顺逆辞渲染成 undefined → 故本批**不落键**（不半接线、不补造）。需先补 native→model 适配层。",';
const canpingTo =
  '    status: "wired",\n' +
  '    note:\n' +
  '      "接线：ShuSuanBoard 的原生参评盘（chart.kind===canping 的 chart.result）本就是原版完整模型"\n' +
  '      + "（element/partName/benming.verses/dayun/qiyunAge/dayunRule/fourPillars）；"\n' +
  '      + "经 ai/original/shusuan/adapters-b.ts:canpingModelFromNative 只做四柱字段名归一后交原版 builder；"\n' +
  '      + "真实模型不齐（缺本命顺逆数/日宫支/命宫/大运数组/起运岁）→ 不写键。",';
rep(canpingFrom, canpingTo);

const heluoFrom =
  '    status: "ported-only",\n' +
  '    note:\n' +
  '      "阻塞事实：原版 HeLuoMain 的 buildSnapshotText 需要本地引擎 calculate() 的三段模型（chart/jg/dy）+ 节气/流派 opts；"\n' +
  '      + "本仓面板取原生 reading/daYun/selected/texts 形状（字段名与嵌套均不同），需先写形状适配层。故本批**不落键**。",';
const heluoTo =
  '    status: "wired",\n' +
  '    note:\n' +
  '      "接线：HeluoNativePeriodPanel 的原生响应 Result.reading 与原版 chart 同字段（xian/hou/tian/di），"\n' +
  '      + "daYun.all 与原版 dy.all 同字段 → adapters-b.ts:heluoModelFromNative 只搬形状"\n' +
  '      + "（jg 原生未回传 → null，原版 builder 自动省略命运篇段；yangLing 缺则取请求里的真实 monthYangLing）；"\n' +
  '      + "缺先天/后天卦或天地数 → 不写键。",';
rep(heluoFrom, heluoTo);

const zcFrom =
  '    status: "ported-only",\n' +
  '    note:\n' +
  '      "阻塞事实：buildZhengChuanSnapshotText(model, verses) 需要**汇总模型**（含 input.pillars/benming 等），"\n' +
  '      + "本仓正传五校是彼此独立的原生面板（各只拿本校 Result），汇总模型由 ShuSuanBoard 公共注册层组装——"\n' +
  '      + "该文件属公共索引（任务禁止擅改）。故本批**不落键**，待公共层确权后再接。",';
const zcTo =
  '    status: "ported-only",\n' +
  '    note:\n' +
  '      "已就绪：ShuSuanBoard 公共层新增只读汇总出口 buildShuSuanSnapshotModels({canping, schools})（不改各校面板算法），"\n' +
  '      + "按原版要求判定 input.pillars 齐 + benming 在 才产文本；不齐 → 不写键。"\n' +
  '      + "现状事实：本仓正传五校面板尚未产出该包装模型（各只持有本校原生 Result），故 zhengchuan 键当前不写——"\n' +
  '      + "出口与闸门已有 3 例测试覆盖（ai-snapshot-shusuan-b.test.ts 公共层只读汇总出口）。",';
rep(zcFrom, zcTo);

writeFileSync(url, text);
console.log("keys.ts updated: " + changed);
