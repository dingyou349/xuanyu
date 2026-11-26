/**
 * task-18 收尾：把 keys.ts 里 mundane/fengshui/zeri/jieqi 的「未落地」状态更新为最终事实。
 * 幂等：重复运行只在尚未更新时改写。
 */
import { readFileSync, writeFileSync } from "node:fs";

const url = new URL("../../web/src/ai/original/misc/keys.ts", import.meta.url);
let text = readFileSync(url, "utf8");

const patches = [
  // mundane：授权后已接线（原版无 saveModuleAISnapshot 生产者 → 以面板真实快照文本落库）
  [
    `    key: "mundane", label: "世俗盘", panel: "（writeScope 未含 renderers/mundane/**，本轮未接线）",
    sourceRelPath: "components/mundane/MundaneMain.js",
    sourceSha256: "18794dccbe4cec9602e1021d332893dfb66ab42273ec5b675df2851ecca700d2",
    form: "not-in-scope", impl: "（未落地）",`,
    `    key: "mundane", label: "世俗盘", panel: "renderers/mundane/MundanePanel.tsx",
    sourceRelPath: "components/mundane/MundaneMain.js",
    sourceSha256: "18794dccbe4cec9602e1021d332893dfb66ab42273ec5b675df2851ecca700d2",
    // 事实：原版全库 grep saveModuleAISnapshot('mundane') = 0 命中（该键在 AI 挂载表内但无模块快照生产者）。
    // 本仓以 MundanePanel 已产出的真实世俗快照文本（mundane.pan 同文本）落库，不新增字段、不补造。
    form: "ported", impl: "renderers/mundane/MundanePanel.tsx（mundane.pan 真实文本落库）",`,
  ],
  // fengshui：授权后已接线（LiqiWorkspace 原版 buildSnapshot → moduleAiSnapshot shim → 桥进持久化仓库）
  [
    `    key: "fengshui", label: "风水", panel: "（writeScope 未含风水面板目录，本轮未接线）",
    sourceRelPath: "components/fengshui/FengShuiMain.js",
    sourceSha256: "93c92e5c431664e00ef703c77e8b8654d4208f4b5c3fa34c525ce3a7c75bcd3f",
    form: "not-in-scope", impl: "（未落地）",`,
    `    key: "fengshui", label: "风水", panel: "renderers/FengshuiEngineWorkspacePanel.tsx（理气工作台桥接）",
    sourceRelPath: "components/fengshui/FengShuiMain.js（快照正文 builder: components/fengshui/LiqiWorkspace.js buildSnapshot）",
    sourceSha256: "93c92e5c431664e00ef703c77e8b8654d4208f4b5c3fa34c525ce3a7c75bcd3f",
    // 正文 builder 已随包逐字：platform/fengshui/LiqiWorkspace.jsx:1286 buildSnapshot（fengshui parity 测试守护）。
    form: "vendored", impl: "platform/fengshui/LiqiWorkspace.jsx buildSnapshot → moduleAiSnapshot shim → 本仓桥接落库",`,
  ],
  // jieqi：部分落地（astro 依赖已就绪；2 件缺）
  [
    `    key: "jieqi", label: "节气盘", panel: "renderers/FenZhiJieQiBoard.tsx",
    sourceRelPath: "components/jieqi/JieQiChartsMain.js",
    sourceSha256: "6ddf58e0b133e12132d181ed1061181ac13255f57ecbcea7fb8e35482b196ee3",
    form: "ported", impl: "ai/original/misc/jieqiSnapshot.ts",`,
    `    key: "jieqi", label: "节气盘", panel: "renderers/FenZhiJieQiBoard.tsx",
    sourceRelPath: "components/jieqi/JieQiChartsMain.js",
    sourceSha256: "6ddf58e0b133e12132d181ed1061181ac13255f57ecbcea7fb8e35482b196ee3",
    // 依赖事实（逐条核查，2026-10-18）：
    //  ① buildAstroSnapshotContent —— 已就绪：ai/original/astro/astroAiSnapshot.ts:1713（逐字移植）→ 直接复用。
    //  ② getJieqiFourColumns —— 本仓无同名本地函数（仅 native 端点 trad/source-multi{family:jieqi}）→ 参数注入，缺省 {};
    //     [二十四节气] 表四柱列留空并输出「四柱：未取数（原版 getJieqiFourColumns 本仓无本地实现…）」。
    //  ③ buildJieQiSuSection（依赖 Su28Helper 二十八宿表）—— 本仓 grep 0 命中 → 参数注入，缺省 ""，
    //     原版既有兜底「|| 无数据」生效 → [分至宿盘] 段如实「无数据」。
    //  ④ paramsToFields —— 省略该层（星盘/宿盘段改用 chartWrap.params 回退），避免未核对的字段映射。
    form: "ported", impl: "ai/original/misc/jieqiSnapshot.ts",`,
  ],
  // zeri 十键：落库已接线（共用 useZeriAiSnapshot + 标题→键真值表）
  [
    `  { key: "tianxing", label: "天星择日", panel: "renderers/zeri/TianxingZeriPanel.tsx",`,
    `  // 十册落库统一走 renderers/zeri/zeriPanelBits.tsx 的 useZeriAiSnapshot + ZERI_MODULE_KEY_BY_TITLE（唯一真值表）。
  { key: "tianxing", label: "天星择日", panel: "renderers/zeri/TianxingZeriPanel.tsx",`,
  ],
];

let changed = 0;
for (const [from, to] of patches) {
  if (text.includes(to) && !text.includes(from)) {
    console.log("[skip] already patched");
    continue;
  }
  if (!text.includes(from)) {
    console.error(`[miss] ${from.slice(0, 70)}`);
    continue;
  }
  text = text.replace(from, to);
  changed += 1;
}
writeFileSync(url, text);
console.log(`keys.ts patched: ${changed}`);
