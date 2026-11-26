/**
 * task-25 收尾 3b：正传五校「只搬形状」包装模型 + 汇总接线（幂等）。
 */
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../web/src/", import.meta.url);

function patch(file, pairs) {
  const url = new URL(file, root);
  let text = readFileSync(url, "utf8");
  let changed = 0;
  for (const [from, to] of pairs) {
    if (text.includes(to)) continue;
    if (!text.includes(from)) { console.error(`[miss] ${file} → ${from.slice(0, 70).replace(/\n/g, "\\n")}`); continue; }
    text = text.split(from).join(to);
    changed += 1;
  }
  if (changed) writeFileSync(url, text);
  console.log(`[ok] ${file}: ${changed}`);
}

/* ── 1) Shaozi 面板：登记真实模型（算法/渲染零改动） ── */
patch("renderers/shusuan/ShaoziNativePanel.tsx", [
  [
    'import {buildShaoziSnapshotText,saveShusuanSnapshot} from "../../ai/original/shusuan/index";',
    `import {buildShaoziSnapshotText,saveShusuanSnapshot} from "../../ai/original/shusuan/index";
import {registerShuSuanSchoolModel} from "./snapshotModels";
import {shaoziModelFromNative} from "../../ai/original/shusuan/adapters-b";`,
  ],
  [
    " const [foundations,setFoundations]=useState<FoundationsResult|null>(null);",
    ` const [foundations,setFoundations]=useState<FoundationsResult|null>(null);
 // 正传汇总登记（task-25，只搬形状）：真实原生结果 + 面板真实输入 → 原版包装模型。
 // 模型不齐（缺 xianTian/input）时 register(null)=注销，绝不留旧模型冒充新盘。
 useEffect(() => {
   const model = shaoziModelFromNative(
     native as unknown as Record<string, any>,
     inputs as unknown as Record<string, any>,
   );
   registerShuSuanSchoolModel("shaozi", model);
   return () => registerShuSuanSchoolModel("shaozi", null);
 }, [native, inputs]);`,
  ],
]);

/* ── 2) Dading 面板：登记真实模型 ── */
patch("renderers/shusuan/DadingNativeYearPanel.tsx", [
  [
    'import {useState} from "react";',
    `import {useEffect,useState} from "react";
import {registerShuSuanSchoolModel} from "./snapshotModels";
import {dadingModelFromNative} from "../../ai/original/shusuan/adapters-b";`,
  ],
  [
    " const [native,setNative]=useState<NativeYear|null>(null);",
    ` const [native,setNative]=useState<NativeYear|null>(null);
 // 正传汇总登记（task-25，只搬形状）：NativeYear{derived,birthPillars,yearChain} → 原版包装模型。
 useEffect(() => {
   const model = dadingModelFromNative(native as unknown as Record<string, any>);
   registerShuSuanSchoolModel("dading", model);
   return () => registerShuSuanSchoolModel("dading", null);
 }, [native]);`,
  ],
]);

/* ── 3) ShuSuanBoard：zhengchuan effect 改读汇总登记处 ── */
patch("renderers/ShuSuanBoard.tsx", [
  [
    'import { ShuSuanInfoDeck } from "./shusuan/ShuSuanInfoDeck";',
    `import { ShuSuanInfoDeck } from "./shusuan/ShuSuanInfoDeck";
import { readShuSuanSchoolModels, useShuSuanSchoolModelsVersion } from "./shusuan/snapshotModels";`,
  ],
  [
    `  // zhengchuan：汇总出口只在「各校真实模型齐（input.pillars + benming）」时产文本；否则不写。
  // 目前各校面板尚未提供原版包装模型 → 本 effect 实际不写（如实，不补造）。
  useEffect(() => {
    const summary = buildShuSuanSnapshotModels({ canping: nativeCanping, schools: null });
    const text = zhengchuanSnapshotFromSchools(
      summary.zhengchuan ? { tieban: summary.zhengchuan } : null,
    );
    if (text) saveShusuanBSnapshot("zhengchuan", text, { tab: "zhengchuan" });
  }, [nativeCanping]);`,
    `  // zhengchuan：读「各校已登记的真实包装模型」（renderers/shusuan/snapshotModels.ts），
  // 由只读汇总出口判定是否足以产出原版快照；不齐 → 不写键（不补造）。
  const schoolModelsVersion = useShuSuanSchoolModelsVersion();
  useEffect(() => {
    const models = readShuSuanSchoolModels();
    const summary = buildShuSuanSnapshotModels({ canping: nativeCanping, schools: models });
    if (!summary.zhengchuan) return;
    const text = zhengchuanSnapshotFromSchools(models);
    if (text) {
      saveShusuanBSnapshot("zhengchuan", text, {
        tab: "zhengchuan",
        school: summary.zhengchuan.school,
        builder: "buildZhengChuanSnapshotText",
      });
    }
  }, [nativeCanping, schoolModelsVersion]);`,
  ],
]);
