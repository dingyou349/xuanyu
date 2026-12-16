import type { StudioPlainHighlight, StudioPlainInsightModel } from "../../components/workbench/StudioPlainInsightDeck";
import { LAYER3_BRANCH_GUA } from "./TaiyiBoardSvg";
import {
  asTaiyiPan,
  type TaiyiGejuItem,
  type TaiyiPalaceRow,
  type TaiyiPanData,
  type TaiyiShuliInfo,
  type TaiyiVictoryInfo,
} from "./taiyiTypes";

function str(value: unknown): string {
  if (value === null || value === undefined || value === "") return "暂无数据";
  return String(value);
}

const GEJU_PLAIN_GLOSSARY: Array<{ key: string; explain: string }> = [
  { key: "掩", explain: "「掩」主客目掩蔽太乙或主方，信息受阻、宜守不宜冒进。" },
  { key: "迫", explain: "「迫」主诸将逼迫太乙前后，外部压力紧迫，切忌轻举妄动。" },
  { key: "击", explain: "「击」主始击或客将冲击，易有突发对抗、竞争加剧或外部摩擦。" },
  { key: "关", explain: "「关」主主客同位阻隔，谋划易卡壳受掣肘，需先疏通关隘。" },
  { key: "囚", explain: "「囚」主大将困顿受制，实力难以展开，宜暂避锋芒、蓄势待时。" },
  { key: "格", explain: "「格」主阴阳阻格、上下不交，推进过程易生波折与反复。" },
  { key: "对", explain: "「对」主正面对冲，双方势均力敌或直接摊牌，重在守正应对。" },
];

function explainGeju(name: string, rawText?: unknown): string {
  const raw = typeof rawText === "string" && rawText.trim() ? rawText.trim() : "";
  for (const item of GEJU_PLAIN_GLOSSARY) {
    if (name.includes(item.key)) {
      return raw ? `${item.explain}（盘面注：${raw}）` : item.explain;
    }
  }
  return raw || "触发太乙特定格局，请结合主客三算与宫位星神综合判断进退。";
}

function findPalaceIndex(_palace16: readonly TaiyiPalaceRow[], target?: unknown): string | undefined {
  if (target === null || target === undefined || target === "") return undefined;
  const text = String(target);
  const idx = LAYER3_BRANCH_GUA.findIndex(
    (palace) => palace === text || palace.includes(text) || text.includes(palace),
  );
  return idx >= 0 ? String(idx) : undefined;
}

export function buildTaiyiPlainModel(input: {
  pan: TaiyiPanData | Record<string, unknown> | null | undefined;
  isLifeStyle: boolean;
  juText: string | null | undefined;
  dun: string | null;
  victory: TaiyiVictoryInfo | null | undefined;
  shuli: TaiyiShuliInfo | null | undefined;
  geju: readonly TaiyiGejuItem[];
  palace16: readonly TaiyiPalaceRow[];
  degraded?: boolean;
}): StudioPlainInsightModel {
  const { isLifeStyle, juText, dun, victory, shuli, geju, palace16, degraded } = input;
  const pan = asTaiyiPan(input.pan);

  if (!pan) {
    return {
      eyebrow: "太乙神数 · 简明解读",
      headline: "等待起盘数据",
      lead: "太乙神数位列古代「三式」之首，以十六宫与主客定三算衡量宏观大势与攻守胜负。",
      guideLine: "设置起盘时刻与计类后，点击「起盘」生成十六宫与三算格局",
      metrics: [],
      highlights: [
        {
          id: "taiyi-empty",
          label: "尚未生成太乙盘",
          badge: "待起盘",
          tone: "neutral",
          detail: "请在左侧或抽屉设置日期、时辰与计类（年计/月计/日计/时计/命法）后点击起盘。",
        },
      ],
      primerTitle: "太乙神数识盘要领",
      primerPoints: [
        "先看「主算 / 客算 / 定算」强弱对比，辨守方（主）与攻方（客）孰优。",
        "再查「掩、迫、击、关、囚」五大凶格：清平则顺，逢凶格则宜守忌动。",
        "点选盘面十六宫，即可联动检视该宫分野、驻神与格局详情。",
      ],
      aiPrompts: [],
      proSwitchText: "切至专业研盘，查看完整十六宫表、十精、八门宿曜与古法流派六轴",
    };
  }

  if (isLifeStyle) {
    return {
      eyebrow: "太乙命法 · 简明解读",
      headline: pan.zhao ? `太乙命法：${str(pan.zhao)}` : "太乙命法十二宫盘",
      lead: "以出生刻排布十二命宫、身命飞禄与阳九百六行限，观一生气运起伏与流限关口。",
      guideLine: "先观命身十二宫与命卦，切至专业研盘可查全部行限明细。",
      metrics: [
        { label: "起盘方式", value: "太乙命法", tone: "accent" },
        { label: "太乙落宫", value: str(pan.taiyiPalace) },
        { label: "文昌 / 始击", value: `${str(pan.skyeyes)} / ${str(pan.sf)}` },
        { label: "主 / 客算", value: `${str(pan.homeCal)} / ${str(pan.awayCal)}` },
      ],
      highlights: [
        {
          id: "taiyi-life-base",
          label: `命式底盘 · ${juText || str(pan.kook?.text)}`,
          badge: dun ? `${dun}遁` : "命盘",
          tone: "accent",
          detail: `太乙临 ${str(pan.taiyiPalace)}，文昌在 ${str(pan.skyeyes)}，始击在 ${str(pan.sf)}。完整命宫、身宫、六卦与阳九/百六行限可于专业研盘「命法」页细阅。`,
        },
      ],
      primerTitle: "太乙命法读盘门径",
      primerPoints: [
        "先定命宫与身宫所在，观察飞禄、飞马、黑符等命法星曜落宫。",
        "再看阳九（阳厄）与百六（阴厄）行限区间，定位一生关键转折阶段。",
        "命法同时兼容时计基盘的三算结构，可辅助参看先天守攻秉性。",
      ],
      aiPrompts: [
        {
          label: "详析本盘太乙命法与行限关口",
          prompt: "请结合当前太乙命法盘面的命身宫位、命卦与行限数据，清晰总结先天格局特点与各阶段留意要点。",
        },
      ],
      proSwitchText: "查看完整十二命宫、出身/年月/日时六卦与阳九百六行限明细",
    };
  }

  const homeNum = Number(pan.homeCal);
  const awayNum = Number(pan.awayCal);
  const compareNote =
    Number.isFinite(homeNum) && Number.isFinite(awayNum)
      ? homeNum > awayNum
        ? `主算（${homeNum}）高于客算（${awayNum}），静态底气偏利主方/守方。`
        : awayNum > homeNum
          ? `客算（${awayNum}）高于主算（${homeNum}），外力攻势偏利客方/主动方。`
          : `主客两算同为 ${homeNum}，双方势均力敌，需重点看定算与格局导向。`
      : "当前三算部分数据暂缺，请结合完整盘面研判。";

  const verdictLine = victory?.side
    ? `${str(victory.side)}：${str(victory.verdict)}`
    : `${juText || "太乙十六宫"} · 太乙临${str(pan.taiyiPalace)}`;

  const highlights: StudioPlainHighlight[] = [
    {
      id: "taiyi-three-cals",
      label: `三算强弱：主 ${str(pan.homeCal)} · 客 ${str(pan.awayCal)} · 定 ${str(pan.setCal)}`,
      badge: victory?.side ? str(victory.side) : dun ? `${dun}遁` : "三算",
      tone: victory?.side ? "accent" : "neutral",
      detail: `${compareNote}${Array.isArray(shuli?.home) && shuli.home.length ? ` 主算数理：${shuli.home.join("、")}。` : ""}${Array.isArray(shuli?.away) && shuli.away.length ? ` 客算数理：${shuli.away.join("、")}。` : ""}`,
      focusId: findPalaceIndex(palace16, pan.taiyiPalace),
    },
  ];

  if (Array.isArray(geju) && geju.length > 0) {
    for (const item of geju.slice(0, 3)) {
      const gName = str(item?.name);
      highlights.push({
        id: `taiyi-geju-${gName}`,
        label: `格局警示：${gName}`,
        badge: "凶格留心",
        tone: "warn",
        detail: explainGeju(gName, item?.text),
        focusId: findPalaceIndex(palace16, pan.taiyiPalace),
      });
    }
  } else {
    highlights.push({
      id: "taiyi-geju-clean",
      label: "未触发掩、迫、击、关、囚等显著凶格",
      badge: "格局清平",
      tone: "auspicious",
      detail: "太乙、文昌、始击与主客诸将之间未见严重压迫或囚困，可主要依主客三算强弱顺势推进。",
      focusId: findPalaceIndex(palace16, pan.taiyiPalace),
    });
  }

  highlights.push({
    id: "taiyi-key-stars",
    label: `三核心定位：太乙 ${str(pan.taiyiPalace)} · 文昌 ${str(pan.skyeyes)} · 始击 ${str(pan.sf)}`,
    badge: "点击高亮宫位",
    tone: "shift",
    detail: `太乙为全局尊神，文昌代表主方眼目与内部谋划，始击代表客方动向与外部触发点。点击本卡即可在左侧太乙盘高亮太乙所在宫。`,
    focusId: findPalaceIndex(palace16, pan.taiyiPalace),
  });

  if (degraded) {
    highlights.push({
      id: "taiyi-degraded",
      label: "当前为基础盘推演",
      badge: "部分项目暂缺",
      tone: "caution",
      detail: "核心十六宫、主客定三算与常见格局已排定；「八门与宿曜」等高阶项目如有暂缺将在专业页标明。",
    });
  }

  return {
    eyebrow: "太乙神数 · 简明解读",
    headline: verdictLine,
    lead: `当前为${juText || "太乙盘"}${dun ? `（${dun}遁）` : ""}。太乙占天时大局：先看主/客/定三算衡量守攻实力，再查掩迫击关囚规避突发阻力。`,
    guideLine: "先看主客定三算强弱与胜负导向，再查掩迫击关囚凶格；点选十六宫即时联动详情",
    metrics: [
      { label: "局式", value: juText || "暂无数据", tone: "accent" },
      { label: "主算（守）", value: str(pan.homeCal) },
      { label: "客算（攻）", value: str(pan.awayCal) },
      { label: "定算（变）", value: str(pan.setCal) },
    ],
    highlights,
    primerTitle: "太乙神数读盘要领",
    primerPoints: [
      "「主算」由文昌数至太乙前宫，观守方底气；「客算」由始击起算，观攻方气势；「定算」校准第三变数。",
      "「掩、迫、击、关、囚」为五大禁忌格局：逢掩防蒙蔽、逢迫忌妄动、逢击防冲突、逢关防受阻、逢囚防困顿。",
      "切至专业研盘可调年/月/日/时/命五计、四积年古法与流派六轴。",
    ],
    aiPrompts: [
      {
        label: "详析本局主客攻守与进退建议",
        prompt: `请结合当前太乙盘（${juText || ""}，主算 ${str(pan.homeCal)}、客算 ${str(pan.awayCal)}、定算 ${str(pan.setCal)}，太乙临 ${str(pan.taiyiPalace)}），清晰剖析当前天时大势是宜守还是宜攻，以及须规避的阻力点。`,
      },
      {
        label: "拆解格局数理与十六宫星神互动",
        prompt: "请逐条拆解本太乙盘的数理标签、命中格局以及太乙、文昌、始击落宫的互动含义。",
      },
    ],
    proSwitchText: "查看十六宫检索表、十精、八门宿曜、断法推演与流派六轴参数",
  };
}

export function buildTaiyiProSummary(input: {
  pan: TaiyiPanData | Record<string, unknown> | null | undefined;
  juText: string | null | undefined;
  victory: TaiyiVictoryInfo | null | undefined;
  geju: readonly TaiyiGejuItem[];
  snapshotLines?: unknown;
}): string {
  if (Array.isArray(input.snapshotLines) && input.snapshotLines.length > 0) {
    return input.snapshotLines.join("\n");
  }
  const { juText, victory, geju } = input;
  const pan = asTaiyiPan(input.pan);
  if (!pan) return "";
  return [
    `【太乙神数摘要】${juText || str(pan.kook?.text)}`,
    `三算：主算 ${str(pan.homeCal)} / 客算 ${str(pan.awayCal)} / 定算 ${str(pan.setCal)}`,
    `核心落宫：太乙 ${str(pan.taiyiPalace)} · 文昌 ${str(pan.skyeyes)} · 始击 ${str(pan.sf)} · 定目 ${str(pan.se)}`,
    victory?.side ? `胜负：${str(victory.side)} — ${str(victory.verdict)}` : "",
    geju.length ? `格局：${geju.map((g) => str(g?.name)).join("、")}` : "格局：无显著掩迫关囚凶格",
  ]
    .filter(Boolean)
    .join("\n");
}
