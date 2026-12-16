import type {
  StudioPlainHighlight,
  StudioPlainInsightModel,
  StudioPlainMetric,
} from "../../components/workbench/StudioPlainInsightDeck";
import { asRecord, type ShuSuanSchool } from "./shusuanConstants";
import { computeNominalAge, dedupeShuSuanTokens, formatShuSuanValue } from "./shusuanDisplayHelpers";
import { SCHOOL_META, ZHENGCHUAN_LABELS, type ShuSuanLivePlainSummary } from "./shusuanPlainMeta";

export type { ShuSuanLivePlainSummary } from "./shusuanPlainMeta";

function show(val: unknown): string {
  return formatShuSuanValue(val);
}

function list(val: unknown): Record<string, unknown>[] {
  return Array.isArray(val)
    ? val.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    : [];
}

function snippet(text: unknown, max = 64): string {
  const clean = show(text).replace(/\s+/g, " ");
  if (clean === "—") return "";
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

function findSectionRow(sections: Record<string, unknown>[], title: string, label: string): string {
  const sec = sections.find((s) => s.title === title);
  const rows = list(sec?.rows);
  const hit = rows.find((r) => r.label === label);
  return hit ? show(hit.value) : "—";
}

function extractNativeSchoolSummary(input: {
  activeSchool: ShuSuanSchool;
  result?: Record<string, unknown>;
  dateStr: string;
  pillarsText: string;
  gender: "male" | "female";
}): {
  headline?: string;
  metrics?: StudioPlainMetric[];
  highlights?: StudioPlainHighlight[];
  aiFocus?: string;
} | null {
  const r = asRecord(input.result);
  const sections = list(r.sections);
  const age = computeNominalAge(input.dateStr);

  if (input.activeSchool === "shaozi") {
    const pan = asRecord(r.shaozi);
    if (!Object.keys(pan).length) return null;
    const full = asRecord(r.full);
    const key = asRecord(full.key);
    const id = show(pan.tiaowenId);
    const gua = show(pan.guaName);
    const col = show(pan.collection);
    const keyName = show(key["名稱"]);
    const verse = show(pan.tiaowenText || findSectionRow(sections, "条文", "基础条文"));
    const digits = [pan.yearDigit, pan.monthDigit, pan.dayDigit, pan.hourDigit].map(show).join(" / ");
    const highlights: StudioPlainHighlight[] = [
      {
        id: "shaozi-reading-path",
        label: `先定准刻，再读「${gua !== "—" ? `${gua}卦` : col}」第 ${id} 号诗诀`,
        badge: show(r.ke) !== "—" ? show(r.ke) : "读盘次序",
        tone: "accent",
        detail: `本盘四位起数为 ${digits}（基础数 ${show(full.base_number)}）。左侧已列出完整原诗，你可直接点击上方刻度条逐刻对照父母与早年经历，选定最贴合的一刻后点诗笺「译解」看白话拆解。`,
      },
    ];
    if (keyName !== "—") {
      highlights.push({
        id: "shaozi-key",
        label: `六十四钥匙提示：${keyName}`,
        badge: "钥匙微调",
        tone: "auspicious",
        detail: "六十四钥匙用于修正同辰不同境遇的偏差；如需与未加钥匙原数对照，可点顶部「参数 → 进阶校刻与古法细调」开关对比。",
      });
    }
    return {
      headline: id !== "—" ? `条文 ${id} · ${col !== "—" ? `${col} ` : ""}${gua !== "—" ? `${gua}卦` : ""}`.trim() : "邵子神数已成盘",
      metrics: [
        { label: "条文号", value: id, tone: "accent" },
        { label: "集别 · 卦名", value: col !== "—" && gua !== "—" ? `${col} · ${gua}` : gua !== "—" ? gua : col },
        { label: "六十四钥匙", value: keyName },
        { label: "四柱干支", value: input.pillarsText },
      ],
      highlights,
      aiFocus: `条文号 ${id}（${col} ${gua}卦，钥匙：${keyName}），主条文：「${snippet(verse, 80)}」`,
    };
  }

  if (input.activeSchool === "tieban") {
    const pan = asRecord(r.tieban);
    if (!Object.keys(pan).length) return null;
    const suanpan = pan.method === "suanpan";
    const num = suanpan ? findSectionRow(sections, "条文", "条文编号") : findSectionRow(sections, "神数号码", "铁板号码");
    const kunjiNum = findSectionRow(sections, "神数号码", "坤集条文号");
    const ming = findSectionRow(sections, "命身刻分", "命宫");
    const shen = findSectionRow(sections, "命身刻分", "身宫");
    const ju = findSectionRow(sections, "命身刻分", "五行局");
    const verse = suanpan
      ? findSectionRow(sections, "条文", "条文")
      : findSectionRow(sections, "条文", "足本条文") !== "—"
        ? findSectionRow(sections, "条文", "足本条文")
        : findSectionRow(sections, "条文", "主条文");
    const palaces = list(sections.find((s) => s.title === "十二宫条文")?.rows);
    const highlights: StudioPlainHighlight[] = [
      {
        id: "tieban-path",
        label: suanpan ? `算盘定部 · 号码 ${num}` : `命宫${ming} · 身宫${shen}${ju !== "—" ? `（${ju}）` : ""}`,
        badge: show(pan.methodLabel),
        tone: "accent",
        detail: `左侧已呈现本命主条文、全部 ${palaces.length || 12} 宫诗笺与八步大运。建议先用左侧顶部刻度条逐刻核对父母与兄弟宫，再标星「摘录」最切合你的重点断语。`,
      },
      {
        id: "tieban-ke",
        label: "如何高效使用铁板神数",
        badge: "考刻指引",
        tone: "auspicious",
        detail: "1）先核准刻分；2）在十二宫条文栏按关键词检索关切主题（如父母、夫妻、财帛）；3）点击「摘录」汇集成册，再交由灵枢一次性白话串读。",
      },
    ];
    return {
      headline: suanpan
        ? `算盘打数 · ${num}`
        : `铁板 ${num}${ming !== "—" ? ` · 命宫${ming}` : ""}${ju !== "—" ? `（${ju}）` : ""}`,
      metrics: suanpan
        ? [
            { label: "条文编号", value: num, tone: "accent" },
            { label: "算法", value: show(pan.methodLabel) },
            { label: "算盘总数", value: findSectionRow(sections, "算盘定部", "算盘总数") },
            { label: "四柱干支", value: input.pillarsText },
          ]
        : [
            { label: "铁板号码", value: num, tone: "accent" },
            { label: "坤集条文号", value: kunjiNum },
            { label: "命身 · 五行局", value: `${ming}/${shen}${ju !== "—" ? ` · ${ju}` : ""}` },
            { label: "四柱干支", value: input.pillarsText },
          ],
      highlights,
      aiFocus: `算法 ${show(pan.methodLabel)}，号码 ${num}（命宫 ${ming}、身宫 ${shen}、${ju}），主条文：「${snippet(verse, 80)}」`,
    };
  }

  if (input.activeSchool === "fendjing") {
    const fj = asRecord(r.fendjing);
    if (!Object.keys(fj).length) return null;
    const rawKey = show(fj.twoGanKey);
    const key = rawKey.length === 2 ? `${rawKey[0]} × ${rawKey[1]}` : rawKey;
    const name = show(fj.minggeName);
    const judgment = show(fj.judgment);
    const highlights: StudioPlainHighlight[] = [
      {
        id: "fendjing-judgment",
        label: `两头钳定格：${name}`,
        badge: `${key}`,
        tone: "accent",
        detail: judgment !== "—" ? `总纲提要：「${snippet(judgment, 44)}」——年干看根基，时干看归宿，宜先定总气象再细品左侧六部诗笺。` : "以年干与时干两头定人生总纲，可顺次细读左侧六部古歌。",
      },
      {
        id: "fendjing-arc",
        label: "早晚年脉络对照（基业 → 收成）",
        badge: "读盘路径",
        tone: "auspicious",
        detail: "可优先对照左侧「基业」与「收成」首尾两段把握人生起伏；也能直接用左侧「百格试算」条切换年干与时干对照其余百格。",
      },
    ];
    return {
      headline: `${key}两头钳 · ${name}`,
      metrics: [
        { label: "两头钳", value: key, tone: "accent" },
        { label: "本命格局", value: name, tone: "auspicious" },
        { label: "年干 / 时干", value: `${show(fj.yearStem)}年 · ${show(fj.hourStem)}时` },
        { label: "四柱干支", value: input.pillarsText },
      ],
      highlights,
      aiFocus: `两头钳 ${key}，命格「${name}」，总断：「${snippet(judgment, 80)}」`,
    };
  }

  if (input.activeSchool === "beiji") {
    const bj = asRecord(r.beiji);
    if (!Object.keys(bj).length) return null;
    const queries = list(bj.queries);
    const dayun = list(bj.dayun);
    const currentStep = age != null ? dayun.find((d) => age >= Number(d.startAge) && age <= Number(d.endAge)) : null;
    const highlights: StudioPlainHighlight[] = [
      {
        id: "beiji-path",
        label: `年时立极：${show(bj.hourBranch)}时 · ${show(bj.keLabel)}（共 ${queries.length} 项）`,
        badge: "考刻核对",
        tone: "accent",
        detail: "左侧九项条文支持按关键词筛选与标星摘录；若觉家亲描述略有偏差，可直接在左侧顶部刻度条切换相邻刻分实时对照。",
      },
    ];
    if (currentStep) {
      highlights.push({
        id: "beiji-dayun",
        label: `当前运步（${age} 虚岁）：${show(currentStep.stemBranch)}运`,
        badge: `${show(currentStep.startAge)}–${show(currentStep.endAge)}岁`,
        tone: "auspicious",
        detail: `本步大运代码 ${show(currentStep.code)}（${show(currentStep.direction)}行），适合结合左侧财官与家亲条目观察阶段趋势。`,
      });
    }
    return {
      headline: `${show(bj.yearStem)}${show(bj.yearBranch)}（属${show(bj.yearShengxiao)}）· ${show(bj.hourBranch)}时${show(bj.keLabel)}`,
      metrics: [
        { label: "年柱 · 生肖", value: `${show(bj.yearStem)}${show(bj.yearBranch)} · ${show(bj.yearShengxiao)}`, tone: "accent" },
        { label: "时辰 · 刻分", value: `${show(bj.hourBranch)}时 · ${show(bj.keLabel)}` },
        { label: "九项条文", value: `${queries.length} 条` },
        { label: "大运步数", value: `${dayun.length} 步` },
      ],
      highlights,
      aiFocus: `年柱 ${show(bj.yearStem)}${show(bj.yearBranch)}，${show(bj.hourBranch)}时 ${show(bj.keLabel)}，共出 ${queries.length} 项条文`,
    };
  }

  if (input.activeSchool === "nanji") {
    const nj = asRecord(r.nanji);
    if (!Object.keys(nj).length) return null;
    const query = asRecord(nj.query);
    const divine = asRecord(nj.divine);
    const queryEntries = list(query.entries);
    const palaceEntries = list(nj.palaceEntries);
    const topEntry = queryEntries[0] || palaceEntries[0];
    const dayun = list(nj.daYun);
    const currentStep = age != null ? dayun.find((d) => age >= Number(d.startAge) && age <= Number(d.endAge)) : null;
    const highlights: StudioPlainHighlight[] = [
      {
        id: "nanji-path",
        label: `${show(nj.palaceSection)}全量 ${palaceEntries.length} 条 · 星图第 ${show(divine.chart)} 图`,
        badge: queryEntries.length ? "密码命中" : "宫部脉络",
        tone: "accent",
        detail: "左侧已展开本宫部全部条文并支持搜索与摘录；若想缩小范围，可在左侧检索框输入关注主题（如事业、父母、财帛）。",
      },
    ];
    if (currentStep) {
      highlights.push({
        id: "nanji-dayun",
        label: `当前大运（${age} 虚岁）：${show(currentStep.ganzhi)}`,
        badge: `${show(currentStep.startAge)}–${show(currentStep.endAge)}岁`,
        tone: "auspicious",
        detail: `第 ${show(currentStep.index)} 运，推演 ${show(divine.palace)} 宫（宿度 ${show(divine.degree)}），宜结合左侧大运步序观察流转节奏。`,
      });
    }
    return {
      headline: `${show(nj.palaceSection)} · 星图第 ${show(divine.chart)} 图（${show(divine.palace)}宫）`,
      metrics: [
        { label: "所在宫部", value: show(nj.palaceSection), tone: "accent" },
        { label: "宫部条文", value: `${palaceEntries.length} 条` },
        { label: "密码查询命中", value: `${show(query.count)} 条（${show(query.code)}）` },
        { label: "星图 · 推演宫", value: `第${show(divine.chart)}图 · ${show(divine.palace)}宫` },
      ],
      highlights,
      aiFocus: `宫部 ${show(nj.palaceSection)}，星图第 ${show(divine.chart)} 图（${show(divine.palace)}宫），首条：「${snippet(topEntry?.verse, 72)}」`,
    };
  }

  if (input.activeSchool === "chunzi") {
    const cz = asRecord(r.chunzi);
    if (!Object.keys(cz).length) return null;
    const analysis = asRecord(cz.analysis);
    const verses = list(cz.verses);
    const first = verses[0];
    const careerFlags = dedupeShuSuanTokens([
      analysis.career,
      analysis.conflicts,
      analysis.flags,
      analysis.longevity != null ? `寿元${String(analysis.longevity)}岁` : null,
    ]);
    const highlights: StudioPlainHighlight[] = [
      {
        id: "chunzi-path",
        label: `二十八宿缠度筛选出 ${verses.length} 条候选诗`,
        badge: show(cz.keValueLabel),
        tone: "accent",
        detail: "蠢子数以多组候选诗词交叉印证见长，建议先看左侧「结构解析」提炼的六亲要点，再按宿名标签筛选最契合自身经历的诗笺并标星摘录。",
      },
    ];
    if (careerFlags !== "—") {
      highlights.push({
        id: "chunzi-analysis",
        label: "结构解析特记",
        badge: "宿度归纳",
        tone: "auspicious",
        detail: careerFlags,
      });
    }
    return {
      headline: `农历 ${show(cz.lunarText)} · ${show(cz.keValueLabel)} · ${verses.length} 条候选诗`,
      metrics: [
        { label: "农历月日", value: show(cz.lunarText), tone: "accent" },
        { label: "刻数", value: show(cz.keValueLabel) },
        { label: "候选代码 / 条文", value: `${Array.isArray(cz.codes) ? cz.codes.length : 0} 码 / ${verses.length} 条` },
        { label: "四柱干支", value: input.pillarsText },
      ],
      highlights,
      aiFocus: `农历 ${show(cz.lunarText)} ${show(cz.keValueLabel)}，首条候选 ${show(first?.code)}：「${snippet(first?.verse, 72)}」`,
    };
  }

  if (input.activeSchool === "canping") {
    const bm = asRecord(r.benming);
    if (!Object.keys(bm).length || !Array.isArray(r.dayun)) return null;
    const verses = asRecord(bm.verses);
    const dayun = list(r.dayun);
    const currentStep = age != null ? dayun.find((d) => age >= Number(d.ageStart) && age <= Number(d.ageEnd)) : null;
    const highlights: StudioPlainHighlight[] = [
      {
        id: "canping-dual",
        label: `顺数 ${show(verses.numShun)} × 逆数 ${show(verses.numNi)} 双轨并参`,
        badge: show(r.partName),
        tone: "accent",
        detail: "左侧顶部并排呈现本命顺数与逆数诗笺；建议点击「跳至当前虚岁」或时间轴任一大运，直接核对今岁与近三年流年顺逆得失。",
      },
    ];
    if (currentStep) {
      highlights.push({
        id: "canping-dayun",
        label: `当前大运（${age} 虚岁 · ${show(currentStep.ageStart)}–${show(currentStep.ageEnd)} 岁）`,
        badge: show(currentStep.ganzi || currentStep.branch),
        tone: "auspicious",
        detail: `当步大运顺号 ${show(currentStep.numShun)} / 逆号 ${show(currentStep.numNi)}，可在左侧大运与流年表中结合岁运词句详观进退。`,
      });
    }
    return {
      headline: `${show(r.partName)} · 顺 ${show(verses.numShun)} / 逆 ${show(verses.numNi)}`,
      metrics: [
        { label: "纳音部别", value: `${show(r.element)}行（${show(r.partName)}）`, tone: "accent" },
        { label: "命宫 · 日宫支", value: `${show(r.mingGong)} / ${show(r.dayPalaceBranch)}` },
        { label: "顺 / 逆本命数", value: `${show(verses.numShun)} / ${show(verses.numNi)}` },
        { label: "起运岁数", value: `${show(r.qiyunAge)} 岁起运` },
      ],
      highlights,
      aiFocus: `${show(r.partName)}，本命顺数 ${show(verses.numShun)}（「${snippet(verses.textShun, 48)}」），逆数 ${show(verses.numNi)}（「${snippet(verses.textNi, 48)}」）`,
    };
  }

  return null;
}

export function buildShuSuanPlainModel(input: {
  activeSchool: ShuSuanSchool;
  zhengchuanSchool?: string;
  pillars?: { year?: string; month?: string; day?: string; hour?: string };
  gender: "male" | "female";
  dateStr: string;
  timeStr: string;
  hasNativeData: boolean;
  unavailableReason?: string;
  result?: Record<string, unknown>;
  liveSummary?: ShuSuanLivePlainSummary | null;
}): StudioPlainInsightModel {
  const canonicalSchool = input.activeSchool === "zhengguan" ? "zhengchuan" : input.activeSchool;
  const meta = SCHOOL_META[canonicalSchool] ?? SCHOOL_META.shaozi;
  const subTitle =
    canonicalSchool === "zhengchuan" && input.zhengchuanSchool
      ? `${meta.name} · ${ZHENGCHUAN_LABELS[input.zhengchuanSchool] ?? input.zhengchuanSchool}`
      : meta.name;

  const pillarsText =
    input.pillars?.year && input.pillars?.month && input.pillars?.day && input.pillars?.hour
      ? `${input.pillars.year} ${input.pillars.month} ${input.pillars.day} ${input.pillars.hour}`
      : "待补全四柱";

  const matchingLive =
    input.liveSummary &&
    input.liveSummary.school === canonicalSchool &&
    (canonicalSchool !== "zhengchuan" || !input.liveSummary.subschool || input.liveSummary.subschool === input.zhengchuanSchool)
      ? input.liveSummary
      : null;

  const extracted = matchingLive
    ? matchingLive
    : input.hasNativeData
      ? extractNativeSchoolSummary({
          activeSchool: canonicalSchool,
          result: input.result,
          dateStr: input.dateStr,
          pillarsText,
          gender: input.gender,
        })
      : null;

  const fallbackMetrics: StudioPlainMetric[] = [
    { label: "当前门派", value: subTitle, tone: "accent" },
    { label: "命造性别", value: input.gender === "female" ? "坤造（女）" : "乾造（男）" },
    { label: "四柱干支", value: pillarsText },
    { label: "取数状态", value: input.hasNativeData ? "已成盘" : "待起盘", tone: input.hasNativeData ? "auspicious" : "caution" },
  ];

  const fallbackHighlights: StudioPlainHighlight[] = [
    {
      id: "shusuan-method",
      label: `本派要义 · ${subTitle}`,
      badge: input.hasNativeData ? meta.roleTag : "待起盘",
      tone: input.hasNativeData ? "auspicious" : "caution",
      detail: input.hasNativeData
        ? meta.method
        : `${meta.method} ${input.unavailableReason ? `当前说明：${input.unavailableReason}` : "点击顶部「参数」→「起盘」获取实时计算结果。"}`,
    },
    {
      id: "shusuan-pillars",
      label: `入式四柱：${pillarsText}`,
      badge: input.gender === "female" ? "坤造 · 女" : "乾造 · 男",
      tone: "accent",
      detail: `起盘生辰 ${input.dateStr || "未填日期"} ${input.timeStr || ""}。数算各派重四柱与刻分校准，如需微调可点顶部「参数」展开调整。`,
    },
  ];

  const focusDetail = extracted?.aiFocus ? `核心实算：${extracted.aiFocus}。` : "";

  return {
    eyebrow: `命·数算 · ${subTitle} · ${meta.roleTag}`,
    headline: extracted?.headline || (input.hasNativeData ? `${subTitle}已成盘` : `${subTitle} · 待起盘`),
    lead: meta.shortDesc,
    guideLine: `${subTitle}：${meta.shortDesc}`,
    metrics: extracted?.metrics?.length ? extracted.metrics : fallbackMetrics,
    highlights: extracted?.highlights?.length ? extracted.highlights : fallbackHighlights,
    primerTitle: `${meta.name}识盘门径`,
    primerPoints: meta.primer,
    aiPrompts: [
      {
        label: `详析本盘${meta.name}核心卦象与条文`,
        prompt: `请结合我当前「${subTitle}」的排盘结果（四柱：${pillarsText}，${input.gender === "female" ? "女" : "男"}；${focusDetail}），将古文条文与卦象阐释为清晰晓畅的现代解读，提炼性格底色、阶段重心与实务建议。`,
      },
      {
        label: "九派数算该如何选看与互参",
        prompt: `面对河洛理数、鬼谷两头钳、铁板神数、邵子神数、参评数、北极/南极/蠢子数与神数正传，结合我的四柱（${pillarsText}）建议优先细读哪几门？各自擅长观察什么维度？`,
      },
    ],
    proSwitchText: "切至专业研盘，展开全量参数校准、分栏明细与长表检索",
  };
}
