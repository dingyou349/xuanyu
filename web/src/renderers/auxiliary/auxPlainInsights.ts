import type { AuxPlainModel } from "./auxPlainShared";

export {
  auxPlanetCn,
  auxSignCn,
  signedShortestArc,
  type AuxPlainHighlight,
  type AuxPlainModel,
  type AuxPlainPrompt,
} from "./auxPlainShared";
export {
  analyzeRelocationData,
  buildRelocationPlainModel,
  buildRelocationProSummary,
  type RelocationAngleDelta,
  type RelocationAngularHit,
  type RelocationHouseShift,
  type RelocationPlainInput,
} from "./auxPlainRelocation";
export {
  buildDivisionalPlainModel,
  buildDraconicPlainModel,
  buildHarmonicPlainModel,
  buildTransformPlainModel,
  buildZodiacPlainModel,
} from "./auxPlainDerived";
export {
  buildAcgPlainModel,
  buildDial90PlainModel,
  buildDicePlainModel,
  buildMidpointPlainModel,
  buildSixHousePlainModel,
} from "./auxPlainQuant";
export {
  buildElectionPlainModel,
  buildHoraryPlainModel,
  buildMundanePlainModel,
} from "./auxPlainClassical";

export function buildBabylonPlainModel(input: {
  schemeLabel: string;
  tabLabel: string;
  siderealOk: boolean;
  planetCount: number;
}): AuxPlainModel {
  return {
    eyebrow: `巴比伦古法 · ${input.tabLabel}`,
    headline: input.siderealOk
      ? `毕宿锚恒星黄道实算（${input.schemeLabel}）`
      : "等待恒星黄道（毕宿 15° 金牛）口径校验",
    lead: "巴比伦体系是希腊化与现代占星的历史源头，采用「毕宿五 = 金牛 15°」恒星黄道基座，完整承接美索不达米亚八种泥板天象文类与微黄道（2°30′）算术模型。",
    guideLine: "恒星黄道 · 毕宿锚（Aldebaran = 金牛 15°）八文类楔文古法与微黄道体系",
    tone: input.siderealOk ? "neutral" : "caution",
    metrics: [
      { label: "黄道基座", value: input.siderealOk ? "毕宿锚已校验" : "暂无数据", tone: input.siderealOk ? "auspicious" : "warn" },
      { label: "当前派系", value: input.schemeLabel, tone: "accent" },
      { label: "当前文类", value: input.tabLabel },
      { label: "实算星位", value: `${input.planetCount} 颗` },
    ],
    highlights: [
      {
        id: "bab-1",
        label: "为何与现代回归星座差约 24°？",
        badge: "恒星口径",
        tone: "shift",
        detail: "古巴比伦以固定恒星（毕宿五锚定金牛 15°）校准黄道，不采用春分点回归坐标，因此同一颗星的落座通常会比现代西方占星退后近一个星座。",
      },
      {
        id: "bab-2",
        label: "微黄道与楔文预兆逻辑",
        badge: "古法精髓",
        tone: "accent",
        detail: "塞琉古时期乌鲁克泥板将每座细分为 12 个 2°30′ 微段（后演化为希腊十二分度），配合月相满月日与星象吉凶神祇（Bēl / Ištar 等）构成完整古法。",
      },
    ],
    primerTitle: "巴比伦古法读盘导览",
    primerPoints: [
      "八种文类涵盖：个人泥板星盘、数理星历（System A/B）、微黄道网格、目标年历、月六历象、沙罗周期、天象预兆（EAE）与月宜忌历。",
      "严格遵循古典占星原典规则计算恒星口径，口径不符时绝不拿回归黄道冒充巴比伦星盘。",
    ],
    aiPrompts: [
      {
        label: "科普讲解我的巴比伦泥板星盘特点",
        prompt: `请基于我当前巴比伦占星（派系：${input.schemeLabel}，当前文类：${input.tabLabel}）的实算星位与微黄道结果，用通俗有趣的语言介绍古美索不达米亚视角的星象解读。`,
      },
    ],
    proSwitchText: "展开全部八种巴比伦文类泥板、System A/B 曲线与三派系专业对照",
  };
}
