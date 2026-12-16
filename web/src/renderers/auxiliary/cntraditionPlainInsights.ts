import type { StudioPlainInsightModel } from "../../components/workbench/StudioPlainInsightDeck";

export type CnTraditionToolKind = "guasym" | "gong12" | "bazipithy";

export function buildCnTraditionPlainModel(input: {
  kind: CnTraditionToolKind;
  guaSummary?: { name: string; inverseName?: string; huText?: string } | null;
  gong12Summary?: { basis?: string; loaded: boolean; hasQuery: boolean } | null;
  pithySummary?: { loaded: boolean; sectionCount: number } | null;
}): { model: StudioPlainInsightModel; summaryText: string } {
  if (input.kind === "guasym") {
    const g = input.guaSummary;
    return {
      model: {
        eyebrow: "八卦类象速查 · 简明解读",
        headline: g ? `当前检视：${g.name}${g.inverseName ? `（对照：${g.inverseName}）` : ""}` : "六十四卦与梅花万物类象速查",
        lead: "快速对照上下经卦组合、互卦/错卦/综卦演变，以及梅花易数「天时、地理、人物、身体、器物」分类取象。",
        guideLine: "先选上卦与下卦定出六十四卦，再切换本卦/互卦/旁通/覆卦对照万物类象",
        metrics: g
          ? [
              { label: "所选卦", value: g.name, tone: "accent" },
              { label: "对照卦", value: g.inverseName || "—", tone: "shift" },
              ...(g.huText ? [{ label: "上下互卦", value: g.huText }] : []),
            ]
          : [{ label: "收录范围", value: "8 经卦 × 64 别卦 · 梅易类象", tone: "accent" }],
        highlights: [
          {
            id: "gua-how",
            label: g ? `已展开「${g.name}」与上下经卦梅易类象` : "在下方选择上卦与下卦即可实时推演",
            badge: g ? "已定位" : "等待选择",
            tone: g ? "auspicious" : "neutral",
            detail: "本工具同步算出上互卦与下互卦，支持一键对照旁通（错卦）与覆卦（综卦），是学习梅花、六爻与小成图的高频词典。",
          },
        ],
        primerTitle: "八卦类象表查阅门径",
        primerPoints: [
          "上卦多象外部环境、结果或对方，下卦多象内部状态、起因或自己；互卦揭示中段隐含演变。",
          "错卦（旁通，六爻全变）看对立面与备选方案；综卦（覆卦，上下颠倒）看换位后的对方视角。",
          "切至专业研盘可完整展开分类条目与古籍释义。",
        ],
        aiPrompts: [
          {
            label: g ? `详析「${g.name}」的现代取象示例` : "梳理八卦万物类象记忆法",
            prompt: g
              ? `请将「${g.name}」的卦象、互卦与梅花万物类象转化为贴近现代生活的典型场景与应用示例。`
              : "请结合贴近日常的现代生活场景，帮我梳理乾坤震巽坎离艮兑八卦的核心类象脉络。",
          },
        ],
        proSwitchText: "切至专业研盘，全幅浏览完整八卦类象与梅易全目",
      },
      summaryText: g ? `【八卦类象】${g.name}${g.inverseName ? ` · 对照 ${g.inverseName}` : ""}` : "【八卦类象速查】",
    };
  }

  if (input.kind === "gong12") {
    const info = input.gong12Summary;
    const basis = info?.basis || "";
    return {
      model: {
        eyebrow: "十二串宫速查 · 简明解读",
        headline: basis && info?.hasQuery ? `太岁基点「${basis}」双派串宫已成表` : "十二串宫压运（苏国圣 / 金镖门双派对照）",
        lead: "盲派与流年命理常用的十二太岁神煞串宫法：按太岁基点顺排十二宫神煞，定位流年吉凶应事与心性象意。",
        guideLine: "先在说明页识星象，再于查询页选定太岁基点即出双派串宫分布。",
        metrics: [
          { label: "收录流派", value: "苏国圣 × 金镖门双派", tone: "accent" },
          { label: "当前基点", value: basis || "未选择基点", tone: basis ? "auspicious" : "neutral" },
          { label: "数据状态", value: info?.loaded ? "词典已载入" : "按需加载中" },
        ],
        highlights: [
          {
            id: "gong12-guide",
            label: basis && info?.hasQuery ? `已按基点「${basis}」查得天干与地支四列串宫` : "切至「查询」页并任选 22 个干支基点",
            badge: basis ? `基点 ${basis}` : "双派速查",
            tone: basis ? "auspicious" : "accent",
            detail: "悬浮或点选任意星名即可弹出详细事象与心性判词，随查随用。",
          },
        ],
        primerTitle: "十二串宫压运门径",
        primerPoints: [
          "以流年或命局干支为太岁起点，依次将青龙、丧门、六合、官符、小耗、大耗、朱雀、白虎、贵神、吊客、病符等星压入原局干支。",
          "吉星压喜用多主升迁喜庆与贵人相助，凶星压忌神或冲克处则提示当年须防口舌、破耗或健康波动。",
          "同步提供两套流传体系对照，便于不同师承口径交叉核验。",
        ],
        aiPrompts: [
          {
            label: "详析十二串宫配合流年的断法",
            prompt: basis
              ? `请结合太岁基点「${basis}」的十二串宫排布，清晰讲解实际推演流年时应如何配合命局四柱参看。`
              : "请清晰讲解十二串宫（串宫压运）的基本原理，以及推演流年时最应先抓哪几颗关键星煞。",
          },
        ],
        proSwitchText: "切至专业研盘，直接查阅完整串宫说明与干支查询表",
      },
      summaryText: basis ? `【十二串宫】太岁基点：${basis}` : "【十二串宫速查】苏国圣 / 金镖门双派对照",
    };
  }

  const p = input.pithySummary;
  return {
    model: {
      eyebrow: "八字断语规则 · 简明解读",
      headline: p?.loaded ? `已载入传统八字口诀与 ${p.sectionCount} 项分类规则` : "传统八字三字诀、四字诀与纳音断运词典",
      lead: "收纳「四柱加三垣」天干/地支三字诀、四字诀、日柱纳音见大运地支、五行颠倒与从格等经典实战速查口诀。",
      guideLine: "先用三字诀与四字诀建立干支象意直觉，再结合纳音断运与从格条例验盘。",
      metrics: [
        { label: "核心口诀", value: "三字诀 · 四字诀 · 纳音断运", tone: "accent" },
        { label: "规则分目", value: p?.loaded ? `${p.sectionCount + 5} 大类` : "读取中…" },
      ],
      highlights: [
        {
          id: "pithy-study",
          label: "口诀须结合旺衰、喜忌与原局组合活用，切忌单句硬套",
          badge: "实战心法",
          tone: "shift",
          detail: "传统断语高度凝练，适合作为排定八字命盘后的联想提示与交叉验盘清单，而不脱离全局孤立套用。",
        },
      ],
      primerTitle: "八字规则速查门径",
      primerPoints: [
        "「三字诀 / 四字诀」聚焦四柱加三垣（胎元、命宫、身宫）的干支核心特性，便于提纲挈领。",
        "「日柱纳音见大运地支」提供六十甲子纳音配运势的传统切入视角。",
        "「五行颠倒」与「从格」列举特殊格局的辨识要点，适合进阶研盘时对照核查。",
      ],
      aiPrompts: [
        {
          label: "拆解三字诀、纳音断运与从格用法",
          prompt: "请清晰说明八字规则中的「三字诀」「四字诀」「日柱纳音见大运地支」与「五行颠倒」各自适合在看盘的哪一步参用。",
        },
      ],
      proSwitchText: "切至专业研盘，全景展开完整断语速查多栏视图",
    },
    summaryText: "【八字规则速查】三字诀 · 四字诀 · 纳音断运 · 五行颠倒 · 从格",
  };
}
