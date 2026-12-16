import type { StudioPlainInsightModel } from "../../components/workbench/StudioPlainInsightDeck";

export interface CetianPlainPalace {
  branch?: number;
  stars?: string[];
}

export interface CetianPlainCore {
  ming_gong_branch?: number;
  shen_gong_branch?: number;
  ziwei_branch?: number;
  yin_yang?: string;
  gender?: string;
  wu_xing_ju_name?: string;
  palaces?: CetianPlainPalace[];
}

export interface XianqinPlainResult {
  lunar?: { year?: number; month?: number; day?: number; isLeap?: boolean };
  xianqin?: {
    stars?: Record<string, string | undefined>;
    basic_info?: Record<string, string | undefined>;
  };
}

export interface YizhangjingPlainPillar {
  star?: string;
}

export interface YizhangjingPlainDaoRow {
  dao?: string;
  count?: number;
}

export interface YizhangjingPlainModel {
  pillars?: YizhangjingPlainPillar[];
  chart?: {
    pillars?: YizhangjingPlainPillar[];
    timeStar?: string;
  };
  yearStar?: string;
  monthStar?: string;
  dayStar?: string;
  timeStar?: string;
  hourStar?: string;
  daoRows?: YizhangjingPlainDaoRow[];
  daoCounts?: Record<string, number>;
}

export function buildCetianPlainModel(input: {
  core: CetianPlainCore | null | undefined;
  method: "book" | "kentang";
  liunianYear: number;
  branchFn: (idx: number | undefined) => string;
}): StudioPlainInsightModel {
  const { core, method, liunianYear, branchFn } = input;
  const methodLabel = method === "book" ? "书法·策天本法" : "原法·标准紫微";

  if (!core) {
    return {
      eyebrow: "策天飞星 · 简明解读",
      headline: "等待策天十八飞星排盘",
      lead: "策天十八飞星以紫微为首、配十八核心星曜与十干飞化，被视为古法紫微斗数的重要早期形态。",
      guideLine: "设置出生时刻与经纬度后点击「起盘」，生成十二宫星盘、流年飞星与《移语》断诀",
      metrics: [{ label: "当前算法", value: methodLabel, tone: "accent" }],
      highlights: [
        {
          id: "cetian-empty",
          label: "尚未取到策天主盘",
          badge: "待起盘",
          tone: "neutral",
          detail: "确认日期、时辰与性别后点击「起盘」，即可查看十二宫主星落位、大限与流年飞星。",
        },
      ],
      primerTitle: "策天十八飞星识盘门径",
      primerPoints: [
        "策天体系以十八核心星曜（紫微、天虚、天贵、天印、天寿、红鸾等）为纲，重点观星曜庙旺与飞化联动。",
        "「命宫」看先天禀赋，「身宫」看后天行动力与中晚年重心，「紫微所在宫」定全局枢纽。",
        "「书法·策天本法」保留道藏古籍《移语》排法与神煞四表；「原法」对应标准紫微四化格局。",
      ],
      aiPrompts: [],
      proSwitchText: "切至专业研盘，查看十二宫全星、流年七煞、神煞四表与道藏古籍原文",
    };
  }

  const mingBranch = branchFn(core.ming_gong_branch);
  const shenBranch = branchFn(core.shen_gong_branch);
  const ziweiBranch = branchFn(core.ziwei_branch);
  const mingPalace = Array.isArray(core.palaces)
    ? core.palaces.find((p) => p.branch === core.ming_gong_branch)
    : null;
  const mingStars = mingPalace?.stars?.length ? mingPalace.stars.join("、") : "借对宫察看";

  return {
    eyebrow: "策天飞星 · 简明解读",
    headline: `命宫在${mingBranch}（${mingStars}）· 紫微坐${ziweiBranch}`,
    lead: `当前采用「${methodLabel}」，${core.yin_yang || ""}命${core.gender || ""}造，流年聚焦 ${liunianYear} 年飞星与大限走势。`,
    guideLine: "先看命宫、身宫与紫微落位，再查当前大限区间与流年飞星。",
    metrics: [
      { label: "命宫 / 身宫", value: `${mingBranch}宫 / ${shenBranch}宫`, tone: "accent" },
      { label: "紫微落宫", value: `${ziweiBranch}宫` },
      { label: "算法口径", value: method === "book" ? "策天本法" : "标准紫微" },
      { label: "流年视图", value: `${liunianYear} 年` },
    ],
    highlights: [
      {
        id: "cetian-ming",
        label: `命宫正曜：${mingStars}`,
        badge: `${mingBranch}宫`,
        tone: "accent",
        detail: `命宫主先天性情与核心人生底色；身宫落${shenBranch}宫反映后天用力方向与中晚年重心。`,
      },
      {
        id: "cetian-ziwei",
        label: `紫微星坐${ziweiBranch}宫 · ${core.wu_xing_ju_name || `${core.yin_yang || ""}命`}`,
        badge: "主星枢纽",
        tone: "shift",
        detail: `紫微为群星之尊，其落宫与三合会照决定格局层次与资源汇聚领域。`,
      },
      {
        id: "cetian-annual",
        label: `${liunianYear} 年流年飞星与运限`,
        badge: "岁运跟踪",
        tone: "neutral",
        detail: "可在顶栏「参数」内切换任意流年年份，即时联动十七飞星、流年七煞与十干变曜。",
      },
    ],
    primerTitle: "策天十八飞星读盘门径",
    primerPoints: [
      "先看四×四宫格中的「命」「身」与「紫微」三处坐标，明确主轴落点。",
      "再看主星庙旺亮度：庙旺主星力充沛易发挥，陷弱则需借三方四正或运限帮扶。",
      "专业研盘收拢三日宫分野、十干变曜、凶限提示与《正命二十八宿移语》典籍全文。",
    ],
    aiPrompts: [
      {
        label: "详析本盘策天命身格局与今年流年",
        prompt: `请结合我当前策天十八飞星盘（命宫${mingBranch}：${mingStars}，身宫${shenBranch}，紫微${ziweiBranch}，流年${liunianYear}年），清晰分析核心性格优势、大限节奏与今年留意事项。`,
      },
    ],
    proSwitchText: "查看十二宫全星、流年飞星、神煞四表、断诀与《移语》全文",
  };
}

export function buildXianqinPlainModel(input: { result: XianqinPlainResult | null | undefined }): StudioPlainInsightModel {
  const { result } = input;
  if (!result) {
    return {
      eyebrow: "演禽 · 万化仙禽 · 简明解读",
      headline: "等待演禽命盘计算",
      lead: "演禽术以二十八宿配二十八禽兽之象，通过命星、身星、胎星的锁泊、化道与吞啖生克推断人生格局。",
      guideLine: "确认出生日期、时刻、时区与性别后点击「起盘」，生成十二宫禽星盘。",
      metrics: [],
      highlights: [
        {
          id: "xianqin-empty",
          label: "尚未生成万化仙禽主盘",
          badge: "待起盘",
          tone: "neutral",
          detail: "核对出生资料后点击「起盘」，或切至专业研盘「演法」面板进行演禽占事推演。",
        },
      ],
      primerTitle: "万化仙禽识盘门径",
      primerPoints: [
        "二十八宿各配一禽（如角木蛟、亢金龙、氐土貉、房日兔等），依禽性习俗与生克关系取象。",
        "「命星、身星、胎星」是三颗核心禽星，决定先天秉性、行动风格与潜在依托。",
        "「吞啖合战」观察强禽与弱禽之间的制化关系，判别职场竞争与人际贵忌。",
      ],
      aiPrompts: [],
      proSwitchText: "查看十二宫禽星全表、吞啖合战规则、大小限与演法工具",
    };
  }

  const stars = result.xianqin?.stars ?? {};
  const basic = result.xianqin?.basic_info ?? {};
  const ming = String(stars.ming_xing || "暂无数据").replaceAll("馬", "马").replaceAll("雞", "鸡");
  const shen = String(stars.shen_xing || "暂无数据").replaceAll("馬", "马").replaceAll("雞", "鸡");
  const tai = String(stars.tai_xing || "暂无数据").replaceAll("馬", "马").replaceAll("雞", "鸡");
  const sanYuan = basic.san_yuan || "暂无数据";

  return {
    eyebrow: "演禽 · 万化仙禽 · 简明解读",
    headline: `命星「${ming}」· 身星「${shen}」· 胎星「${tai}」`,
    lead: `农历 ${result.lunar?.year}年${result.lunar?.isLeap ? "闰" : ""}${result.lunar?.month}月${result.lunar?.day}日（${sanYuan}）。以二十八宿禽象观性情秉赋、锁泊强弱与吞啖生克。`,
    guideLine: "先识命星、身星、胎星三禽习性，再查吞啖合战与大限流年。",
    metrics: [
      { label: "命星", value: ming, tone: "accent" },
      { label: "身星", value: shen },
      { label: "胎星", value: tai },
      { label: "三元", value: String(sanYuan) },
    ],
    highlights: [
      {
        id: "xianqin-three-stars",
        label: `三星主象：命${ming} / 身${shen} / 胎${tai}`,
        badge: String(sanYuan),
        tone: "accent",
        detail: "命星代表本我性情与根器，身星主后天行事作风，胎星看先天隐性助力与起势环境。",
      },
      {
        id: "xianqin-swallow",
        label: "重点核查「吞啖合战」与「情性格局」",
        badge: "禽星制化",
        tone: "shift",
        detail: "演禽以禽兽相制相生比拟人事竞争与贵人扶助：得时得地则威，逢克受制宜借力避锋。",
      },
    ],
    primerTitle: "万化仙禽读盘门径",
    primerPoints: [
      "二十八宿分属日月五星与四象（青龙/白虎/朱雀/玄武），禽星五行与日夜出没决定得时与否。",
      "十二宫方阵与四柱排布共同呈现禽星落位，每宫对应十年大限区间。",
      "切至专业研盘「演法」页签可按古法演禽进行即时事占与案卷归档。",
    ],
    aiPrompts: [
      {
        label: `详析「${ming} / ${shen} / ${tai}」禽星格局`,
        prompt: `请结合我的万化仙禽盘（命星：${ming}，身星：${shen}，胎星：${tai}，三元：${sanYuan}），生动清晰地解析这三颗宿禽的性格象意、优势短板与吞啖应对之道。`,
      },
    ],
    proSwitchText: "查看十二宫全表、衍生星、吞啖合战规则、大小限与演法专盘",
  };
}

export function buildYizhangjingPlainModel(input: {
  model: YizhangjingPlainModel | null | undefined;
  presetLabel: string;
}): StudioPlainInsightModel {
  const { model, presetLabel } = input;
  if (!model) {
    return {
      eyebrow: "达摩一掌经 · 简明解读",
      headline: "等待生辰起掌诀",
      lead: "《达摩一掌经》以左手十二宫纳地支，由出生年、月、日、时顺逆轮转定四世星曜与六道归属。",
      guideLine: "输入出生日期、时辰与性别后点击「起盘」，速览年/月/日/时四星与六道分布。",
      metrics: [{ label: "当前流派", value: presetLabel, tone: "accent" }],
      highlights: [
        {
          id: "yzj-empty",
          label: "尚未取到一掌经盘面",
          badge: "待起盘",
          tone: "neutral",
          detail: "补全出生资料后点击「起盘」，查看十二宫掌图、四世权重、六道分布与品级断语。",
        },
      ],
      primerTitle: "达摩一掌经识盘门径",
      primerPoints: [
        "四柱对应人生四维：年柱看祖上早年、月柱看父母事业、日柱看夫妻中段、时柱看自身主星与晚景。",
        "十二星归入佛道、仙道、人道、修罗道、畜生道、鬼道六道，刻画性格偏向、心性追求与宿缘。",
        "专业研盘提供逐年大运、流年十二神、古籍诗文与四柱文献对照。",
      ],
      aiPrompts: [],
      proSwitchText: "查看格局、十二宫、运限、流年十二神、诗文与四柱文献全部 8 页",
    };
  }

  const pillarStars = Array.isArray(model.pillars)
    ? model.pillars.map((p) => p?.star)
    : Array.isArray(model.chart?.pillars)
      ? model.chart.pillars.map((p) => p?.star)
      : [];
  const yearStar = String(pillarStars[0] || model.yearStar || "暂无数据");
  const monthStar = String(pillarStars[1] || model.monthStar || "暂无数据");
  const dayStar = String(pillarStars[2] || model.dayStar || "暂无数据");
  const hourStar = String(pillarStars[3] || model.timeStar || model.hourStar || model.chart?.timeStar || "暂无数据");
  const stars = [yearStar, monthStar, dayStar, hourStar].filter((s) => s && s !== "暂无数据");
  const daoSummary = Array.isArray(model.daoRows) && model.daoRows.length
    ? model.daoRows
        .filter((d) => Number(d?.count) > 0)
        .sort((a, b) => Number(b.count) - Number(a.count))
        .map((d) => `${d.dao}×${d.count}`)
        .join(" · ")
    : model.daoCounts
      ? Object.entries(model.daoCounts)
          .filter(([, n]) => Number(n) > 0)
          .sort((a, b) => Number(b[1]) - Number(a[1]))
          .map(([k, n]) => `${k}×${n}`)
          .join(" · ")
      : "见盘面分布";

  return {
    eyebrow: "达摩一掌经 · 简明解读",
    headline: `时柱主星「${hourStar}」· 四星 ${stars.join(" / ") || "暂无数据"}`,
    lead: `当前流派「${presetLabel}」。以年（祖上）、月（父母事业）、日（夫妻）、时（自身主星）四柱轮转定心性根基与六道倾向。`,
    guideLine: "先看时柱自身主星与六道分布，再核年、月、日三柱星曜。",
    metrics: [
      { label: "年 · 祖上", value: yearStar },
      { label: "月 · 事业", value: monthStar },
      { label: "日 · 夫妻", value: dayStar },
      { label: "时 · 自身", value: hourStar, tone: "accent" },
    ],
    highlights: [
      {
        id: "yzj-hour-star",
        label: `自身主星：${hourStar}`,
        badge: "核心主星",
        tone: "accent",
        detail: "一掌经论命最重时柱落星，代表真实自我底色、内在驱动与晚年归宿。",
      },
      {
        id: "yzj-dao",
        label: `六道分布：${daoSummary}`,
        badge: "四世权重",
        tone: "shift",
        detail: "佛道主慈悲悟性，仙道主清雅才智，人道主务实仁厚，修罗主果敢进取，畜生/鬼道主执念与敏锐直觉，无绝对优劣，重在察觉转化。",
      },
    ],
    primerTitle: "达摩一掌经读盘门径",
    primerPoints: [
      "顺读四星顺序（年 → 月 → 日 → 时），可见早年起点、中年展开到晚年收敛的人生脉络。",
      "若同一星在四柱重见，说明该星所主的性情与课题尤为突出。",
      "切至专业研盘「运限」页可按流年地支查看当年十二神与运×时组合断语。",
    ],
    aiPrompts: [
      {
        label: `详析「${stars.join("·")}」四柱与六道特质`,
        prompt: `请结合我的达摩一掌经四柱落星（年：${yearStar}、月：${monthStar}、日：${dayStar}、时：${hourStar}，六道分布：${daoSummary}），清晰温和地解读我的性格优势、关系模式与成长建议。`,
      },
    ],
    proSwitchText: "查看格局、十二宫、大小运、流年十二神、神煞、诗文与四柱文献",
  };
}

export function buildEastAsiaPlainModel(input: {
  tabLabel: string;
  year: number;
  hasModel: boolean;
  emptyReason?: string;
}): StudioPlainInsightModel {
  return {
    eyebrow: "东亚诸术 · 简明解读",
    headline: input.hasModel ? `${input.tabLabel} · ${input.year} 流年对照` : "等待东亚诸术排盘",
    lead: "汇集日本算命学（人体星图/天中杀）、九星气学、密教宿曜、藏历时轮与易卦星卦等东亚经典历算命理体系。",
    guideLine: "切换各东亚术数专盘并翻动流年年份，即时联动八卦与洛书流年盘。",
    metrics: [
      { label: "当前专盘", value: input.tabLabel, tone: "accent" },
      { label: "流年年份", value: `${input.year} 年` },
      { label: "计算状态", value: input.hasModel ? "已成盘" : "待核参数", tone: input.hasModel ? "auspicious" : "caution" },
    ],
    highlights: [
      {
        id: "eastasia-overview",
        label: input.hasModel ? `当前聚焦：${input.tabLabel}` : "当前资料暂未出盘",
        badge: input.hasModel ? `${input.year} 年` : "参数提示",
        tone: input.hasModel ? "accent" : "caution",
        detail: input.hasModel
          ? "同出生资料一次起出多套东亚体系，便于横向比对性格原型、方位吉凶与流年节律。"
          : input.emptyReason || "请检查出生日期是否在干支历覆盖范围内（公元 1 年以后）。",
      },
      {
        id: "eastasia-guide",
        label: "东亚诸术选读速查",
        badge: "体系导览",
        tone: "shift",
        detail: "观性格与社会角色 → 算命学人体星图；观年度吉方出行 → 九星气学；观人际缘分 → 宿曜；观藏历五行与易卦 → 对应专页。",
      },
    ],
    primerTitle: "东亚诸术识盘门径",
    primerPoints: [
      "算命学以干支藏干演化十大主星与十二大从星，构成「人体星图」，直观定位社会角色。",
      "九星气学以本命星与月命星配合九宫飞泊，判断年度吉凶方位与运势周期。",
      "藏历按出生地平太阳时 5 点换日，易卦读取同出生资料的真实本命星位合入卦象。",
    ],
    aiPrompts: [
      {
        label: `详析「${input.tabLabel}」(${input.year}年)要点`,
        prompt: `请结合我当前东亚诸术「${input.tabLabel}」与 ${input.year} 年流年的排盘结果，清晰提炼性格特质、有利方向与年度建议。`,
      },
    ],
    proSwitchText: "展开完整多派数据表、藏干口径与易卦合入专业设置",
  };
}

export function buildZhufangPlainModel(input: {
  tabLabel: string;
  hasLocal: boolean;
  hasRemote: boolean;
  mayanCorrelation: number;
  hdTrueNode: boolean;
}): StudioPlainInsightModel {
  return {
    eyebrow: "诸方杂术 · 简明解读",
    headline: input.hasLocal ? `当前视角：${input.tabLabel}` : "等待有效出生日期",
    lead: "整合玛雅十三月亮历（卓尔金 Kin）、人类图（太阳前 88° 设计时刻）、生命灵数与西方灵名字母等跨文化体系。",
    guideLine: "切换专盘横向对照玛雅历、人类图、数字学与灵名，参数栏可调关联常数与交点口径。",
    metrics: [
      { label: "当前体系", value: input.tabLabel, tone: "accent" },
      { label: "玛雅关联常数", value: String(input.mayanCorrelation) },
      { label: "人类图交点", value: input.hdTrueNode ? "真交点" : "平交点" },
      { label: "星历扩展", value: input.hasRemote ? "已同步" : "本地历法", tone: input.hasRemote ? "auspicious" : "neutral" },
    ],
    highlights: [
      {
        id: "zhufang-current",
        label: `当前体系：${input.tabLabel}`,
        badge: input.hasLocal ? "已成盘" : "缺少日期",
        tone: input.hasLocal ? "accent" : "caution",
        detail: "玛雅十三月亮历固定 2 月 29 日不计数、7 月 25 日为无时间日；人类图设计盘精确搜索出生前太阳回溯 88° 时刻。",
      },
      {
        id: "zhufang-map",
        label: "跨文化体系对照看点",
        badge: "多维互证",
        tone: "shift",
        detail: "人类图看能量类型、内在权威与人生角色；玛雅历看主印记、调性与波符课题；数字与灵名看数理共振主题。",
      },
    ],
    primerTitle: "诸方杂术读盘导览",
    primerPoints: [
      "人类图结合易经 64 卦与占星黄经，分为黑色「个性（出生刻）」与红色「设计（出生前 88° 太阳刻）」两组闸门。",
      "玛雅卓尔金历由 20 图腾 × 13 调性构成 260 Kin 周期，用于觉察天赋能量与流日共振。",
      "专业研盘保留玛雅关联常数（如 584283 GMT）、人类图真/平交点与灵名象限全部开关。",
    ],
    aiPrompts: [
      {
        label: `解读本盘「${input.tabLabel}」核心特质`,
        prompt: `请结合我当前诸方杂术「${input.tabLabel}」的排盘结果，清晰总结核心天赋模式、决策方式与当下生活启发。`,
      },
    ],
    proSwitchText: "查看全量闸门/通道/波符/灵名明细表与专业天文历法参数",
  };
}
