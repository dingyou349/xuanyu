import { asArray, asRecord } from "../astro/astroTypes";
import type { AuxPlainHighlight, AuxPlainModel } from "./auxPlainShared";

interface ConsiderationItem {
  hit?: boolean;
  triggered?: boolean;
  level?: string;
  title?: string;
  label?: string;
  text?: string;
}

interface TestimonyItem {
  text?: string;
  label?: string;
}

interface HardFlagItem {
  severity?: string;
  level?: string;
  text?: string;
  title?: string;
  label?: string;
}

export function buildHoraryPlainModel(input: {
  judgment: unknown;
  schoolLabel: string;
  questionText: string;
  categoryLabel: string;
}): AuxPlainModel {
  if (!input.judgment || typeof input.judgment !== "object") {
    return {
      eyebrow: "西洋卜卦盘 · 简明导览",
      headline: "针对一件具体问题起盘直断成败",
      lead: "传统卜卦占星按「占星师领会问题之刻」或提问瞬间起盘，以命主星代表问者、用事宫主代表所问之事，结合月亮动向判断成败与应期。",
      guideLine: "写下具体问题并选定「问题类别」，按定盘考量 → 裁决倾向 → 完成与应期三步阅读",
      tone: "prompt",
      metrics: [
        { label: "当前流派", value: input.schoolLabel },
        { label: "问题类别", value: input.categoryLabel },
        { label: "核心第一步", value: "定盘考量" },
        { label: "核心第二步", value: "完成与接纳" },
      ],
      highlights: [
        {
          id: "horary-no-data",
          label: "等待真实排盘结果",
          badge: "待取数",
          tone: "caution",
          detail: "确认时间与地点无误后，系统将实时运行全套传统卜卦引擎给出判前考量、裁决倾向与应期。",
        },
      ],
      primerTitle: "西洋卜卦读盘导览",
      primerPoints: [
        "先看「定盘」：检查上升是否过早（<3° 事态未熟）或过晚（>27° 大局已定）、月亮是否空亡（事多无果）。",
        "再看「完成法」与「接纳」：两征象星能否入相成事，以及双方互容态度是真心配合还是勉强受阻。",
      ],
      aiPrompts: [],
      proSwitchText: "展开完整七页专业卜卦研盘与 7 档流派判读参数",
    };
  }

  const j = asRecord(input.judgment);
  const v = asRecord(j.verdict);
  const cons = asArray<ConsiderationItem>(asRecord(asRecord(j.radicality).considerations).items);
  const warnedCons = cons.filter((c) => c.hit || c.triggered || c.level === "refuse" || c.level === "warn");
  const posList = asArray<string | TestimonyItem>(v.positive);
  const negList = asArray<string | TestimonyItem>(v.negative);
  const headlineVerdict =
    v.profile === "v2"
      ? `${String(v.bandCn ?? "")}（置信度 ${String(v.confidence ?? "")}/100）`
      : v.leaning === "yes"
        ? "倾向可成"
        : v.leaning === "no"
          ? "倾向难成"
          : "利弊交织 · 需看条件";

  const highlights: AuxPlainHighlight[] = [];
  if (warnedCons.length) {
    highlights.push({
      id: "horary-cons",
      label: `判前考量提示（${warnedCons.length} 项触发）`,
      badge: "先看定盘",
      tone: "caution",
      detail: warnedCons
        .slice(0, 2)
        .map((c) => c.title || c.label || c.text)
        .filter(Boolean)
        .join("；") || "盘面存在古典判前考量提醒，建议核对提问时机是否成熟。",
    });
  } else {
    highlights.push({
      id: "horary-rad-ok",
      label: "盘面根本性良好，适宜研判",
      badge: "通过定盘",
      tone: "auspicious",
      detail: "未触发显著拒判红线，可以直接依据征象星的完成法与接纳关系判断走势。",
    });
  }

  if (posList.length) {
    highlights.push({
      id: "horary-pos",
      label: `有利证词（${posList.length} 条 · 权重 ${String(v.posScore ?? "—")}）`,
      badge: "助力信号",
      tone: "auspicious",
      detail: posList
        .slice(0, 2)
        .map((p) => (typeof p === "string" ? p : p.text || p.label))
        .filter(Boolean)
        .join("；"),
    });
  }
  if (negList.length) {
    highlights.push({
      id: "horary-neg",
      label: `不利证词（${negList.length} 条 · 权重 ${String(v.negScore ?? "—")}）`,
      badge: "阻力信号",
      tone: "warn",
      detail: negList
        .slice(0, 2)
        .map((n) => (typeof n === "string" ? n : n.text || n.label))
        .filter(Boolean)
        .join("；"),
    });
  }
  const timing = asRecord(j.timing);
  if (timing.text) {
    highlights.push({
      id: "horary-timing",
      label: "应期与节奏线索",
      badge: "何时显化",
      tone: "accent",
      detail: String(timing.text),
    });
  }

  return {
    eyebrow: `西洋卜卦 · ${input.categoryLabel}`,
    headline: headlineVerdict,
    lead: `${input.questionText ? `所问「${input.questionText}」：` : ""}按「${input.schoolLabel}」口径实算，有利证词 ${posList.length} 条（${String(v.posScore ?? 0)} 分）对比不利证词 ${negList.length} 条（${String(v.negScore ?? 0)} 分）。`,
    guideLine: "传统卜卦三步法：定盘考量（能不能判）→ 裁决证词（成不成）→ 完成与应期（何时成）",
    tone: !input.questionText ? "prompt" : warnedCons.length ? "caution" : "neutral",
    metrics: [
      { label: "有利证词", value: `${posList.length} 条 (${String(v.posScore ?? 0)})`, tone: "auspicious" },
      { label: "不利证词", value: `${negList.length} 条 (${String(v.negScore ?? 0)})`, tone: negList.length ? "warn" : "neutral" },
      { label: "考量提醒", value: `${warnedCons.length} 项`, tone: warnedCons.length ? "caution" : "auspicious" },
      { label: "当前流派", value: input.schoolLabel },
    ],
    highlights,
    primerTitle: "卜卦裁决读盘导览",
    primerPoints: [
      "「完成法」指问者与事项两主星在换座前形成入相（或经月亮传光/重星汇集），这是事情能否落地的关键。",
      "「接纳/互容」代表双方的主观意愿与资源配合度：有好接纳的刑相也能克服困难成事，无接纳的拱相常有心无力。",
    ],
    aiPrompts: [
      {
        label: "复盘本卦成败格局与行动建议",
        prompt: `请基于我当前西洋卜卦盘（流派：${input.schoolLabel}，类别：${input.categoryLabel}${input.questionText ? `，问题：「${input.questionText}」` : ""}）的实算裁决与证词天平，给出清晰直指的结论、关键障碍与可行建议。`,
      },
    ],
    proSwitchText: "展开 7 页完整古典卜卦面板（定盘/裁决/征象/完成/接纳/时空/描述）",
  };
}

export function buildElectionPlainModel(input: {
  judgment: unknown;
  schoolLabel: string;
  topicLabel: string;
}): AuxPlainModel {
  if (!input.judgment || typeof input.judgment !== "object") {
    return {
      eyebrow: "西方择日盘 · 简明导览",
      headline: "挑选避开红线、月亮清旺的起事吉时",
      lead: "选定用事类别与候选时刻，系统会自动排查严重红线、月亮空亡受克与用事宫主强弱，并支持一键扫描本日逐时或未来 14 天优选窗口。",
      guideLine: "先避红线，再比总分与月亮状态，支持一键扫描本日逐时或未来 14 日择优",
      tone: "prompt",
      metrics: [
        { label: "当前流派", value: input.schoolLabel },
        { label: "用事类型", value: input.topicLabel },
        { label: "第一原则", value: "先排红线" },
        { label: "第二原则", value: "月亮清旺" },
      ],
      highlights: [
        {
          id: "elec-wait",
          label: "等待择日盘实算评分",
          badge: "待取数",
          tone: "neutral",
          detail: "调整择日时间地点后即可得出总分、等级、红线清单与逐项建议。",
        },
      ],
      primerTitle: "西方择日读盘导览",
      primerPoints: [
        "传统择日重在「避凶大于求吉」：优先避开月亮空亡、燃烧、受土火刑冲与用事宫主落陷逆行。",
        "拿不准选几点时，可直接点「本日逐时择优」或「未来 14 日择优」让系统自动按分数排序。",
      ],
      aiPrompts: [],
      proSwitchText: "展开完整 9 页择日面板（总评/红线/分项/尊贵/阿拉伯点/择前考量/应期/合参/建议）",
    };
  }

  const j = asRecord(input.judgment);
  const hardFlags = asArray<HardFlagItem>(j.hardFlags);
  const severeCount = hardFlags.filter((f) => f.severity === "severe" || f.level === "severe").length;
  const recs = asArray<string>(j.recommendations);
  const score = j.score ?? j.totalScore;
  const grade = j.gradeLabel || j.grade || "已评分";

  const highlights: AuxPlainHighlight[] = [];
  if (hardFlags.length) {
    highlights.push({
      id: "elec-red",
      label: `触发 ${hardFlags.length} 条择日红线${severeCount ? `（含 ${severeCount} 条严重）` : ""}`,
      badge: "必须注意",
      tone: "warn",
      detail: hardFlags
        .slice(0, 2)
        .map((f) => f.text || f.title || f.label)
        .filter(Boolean)
        .join("；"),
    });
  } else {
    highlights.push({
      id: "elec-clean",
      label: "未触发严重择日红线",
      badge: "基础过关",
      tone: "auspicious",
      detail: "当前候选时刻在核心忌讳项上表现清净，可结合总分与分项加分进一步对比更优时段。",
    });
  }

  for (const [idx, rec] of recs.slice(0, 3).entries()) {
    highlights.push({
      id: `elec-rec-${idx}`,
      label: `要点提示 ${idx + 1}`,
      badge: idx === 0 ? "核心建议" : "补充",
      tone: idx === 0 ? "accent" : "neutral",
      detail: rec,
    });
  }

  return {
    eyebrow: `西方择日 · ${input.topicLabel}`,
    headline: `${String(grade)}${score !== undefined ? `（${String(score)} 分）` : ""}${hardFlags.length ? ` · ${hardFlags.length} 项红线提醒` : " · 无红线"}`,
    lead: `按「${input.schoolLabel}」口径为「${input.topicLabel}」评估当前候选时刻；建议配合「本日逐时择优 / 未来 14 日择优」横向比较更高分窗口。`,
    guideLine: "先排红线、再看总分与月亮状态，可随时与本命盘/时势盘合参",
    tone: severeCount > 0 ? "caution" : "neutral",
    metrics: [
      { label: "综合评分", value: score !== undefined ? `${String(score)} 分` : "—", tone: hardFlags.length ? "caution" : "auspicious" },
      { label: "综合评级", value: String(grade), tone: "accent" },
      { label: "红线提醒", value: `${hardFlags.length} 项`, tone: hardFlags.length ? "warn" : "auspicious" },
      { label: "用事类别", value: input.topicLabel },
    ],
    highlights,
    primerTitle: "择日评分读盘导览",
    primerPoints: [
      "红线（严重/较重）优先级高于分数：宁选无红线的稳健时刻，也不要选带致命红线的高分时刻。",
      "月亮在择日中象征事情的流转与公众反响，避免月亮空亡（Void of Course）启动长期项目。",
    ],
    aiPrompts: [
      {
        label: `点评此刻是否适合「${input.topicLabel}」`,
        prompt: `请基于当前择日盘（用事：${input.topicLabel}，流派：${input.schoolLabel}）的实算评分、红线与月亮状态，给我清晰的选用结论与改进建议。`,
      },
    ],
    proSwitchText: "展开完整 9 页古典择日面板、择优扫描与 7 页参考速查表",
  };
}

export function buildMundanePlainModel(input: {
  typeLabel: string;
  rulesetLabel: string;
  year?: number;
  hasChart: boolean;
}): AuxPlainModel {
  return {
    eyebrow: `世俗盘 · ${input.typeLabel}`,
    headline: `${input.typeLabel}${input.year ? `（${input.year} 年）` : ""}宏观时势观照`,
    lead: `按「${input.rulesetLabel}」规则集解读四季入境、日月食、大合相与外行星周期，从宏观格局观察地区气候、民生节奏与时代议题。`,
    guideLine: "四季入境定年景、日月食看半年至数年转折、木土大合相观二十年与时代周期",
    metrics: [
      { label: "盘类视角", value: input.typeLabel, tone: "accent" },
      { label: "判读口径", value: input.rulesetLabel },
      { label: "参考年份", value: input.year ? `${input.year} 年` : "当下" },
      { label: "盘面状态", value: input.hasChart ? "已实算" : "待排盘" },
    ],
    highlights: [
      {
        id: "mun-1",
        label: "先看四轴与落角行星",
        badge: "核心判据",
        tone: "angular",
        detail: "在世俗占星中，紧贴上升（民心态势）、天顶（治理与公共焦点）、天底（土地气候）与下降（外部关系）的行星最决定该周期基调。",
      },
      {
        id: "mun-2",
        label: "结合食相与周期互参",
        badge: "周期联动",
        tone: "shift",
        detail: "春分入境盘定一年大纲；若当年叠加日月食落入关键宫位或外行星精准合相，通常对应高关注度的结构性转折。",
      },
    ],
    primerTitle: "世俗盘读盘导览",
    primerPoints: [
      "世俗盘关注的是「群体、地域与周期趋势」，宫位含义不同于个人本命（如 1 宫代表大众民意、10 宫代表治理权威、2 宫代表财政经济）。",
      "可按需切换「四季入境 / 日月食 / 大合相 / 周期表」多维观察。",
    ],
    aiPrompts: [
      {
        label: `解读当前${input.typeLabel}世俗盘要点`,
        prompt: `请结合我当前世俗盘（${input.typeLabel}，口径：${input.rulesetLabel}）的实算星位与角星分布，用通俗客观的语言概括本周期宏观关注点。`,
      },
    ],
    proSwitchText: "展开完整世俗判读页签、大合相表、周期表与地方分野",
  };
}
