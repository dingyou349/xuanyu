import type { StudioPlainInsightModel } from "../../components/workbench/StudioPlainInsightDeck";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { parseZeriDate } from "./zeriPanelBits";
import type { ZeriHuangliDay } from "./zeriTypes";

interface ZeriBookMeta {
  title: string;
  bestFor: string;
  howToRead: string;
  prompt: string;
}

const ZERI_BOOKS: Record<string, ZeriBookMeta> = {
  tianxing: {
    title: "天星择日分册",
    bestFor: "适合需要结合西方古典占星行星庙旺、入相位与上升点强度的现代择时（签约、发布、启程、开盘）。",
    howToRead: "设定目标行星与相位条件（如金木入庙合轴、月亮无空亡），扫描时间窗后一键「采用」最佳时刻。",
    prompt: "请结合当前天星择日设定的条件与扫描结果，清晰对比最优候选时刻的天象优势与留意要点。",
  },
  qimenzeri: {
    title: "奇门择日分册",
    bestFor: "适合讲求「方位 + 时机」同步配合的事项：出行、谈判、开业、求职面试、动土布局。",
    howToRead: "优先筛选三奇得使、开休生吉门配吉星吉神且无门迫击刑的时辰，结合用事方位一并取用。",
    prompt: "请详析当前奇门择日候选时辰的吉门格局、有利方位与规避要点。",
  },
  huanglizeri: {
    title: "黄历择日分册",
    bestFor: "适合婚嫁、入宅、搬家、动土、开市、祭祀等传统民俗日程，快速对接老黄历宜忌与年度吉日榜。",
    howToRead: "先选目标用事筛选黄道吉日，避开与主事人属相正冲之日，再落定当日黄道吉时。",
    prompt: "请结合当前黄历择日结果，清晰挑出最稳妥的日期与时辰并说明理据。",
  },
  bazizeri: {
    title: "八字择日分册",
    bestFor: "适合讲求「日课四柱与主事人命局喜用互补」的定制择吉：领证、开业奠基、重要履新。",
    howToRead: "以当日四柱补足用神、避免冲克年柱与日主为纲，筛选天月二德、贵人禄马汇聚的日课。",
    prompt: "请结合当前八字择日的日课四柱，阐明其五行气势与契合的喜用格局。",
  },
  taiyizeri: {
    title: "太乙择日分册",
    bestFor: "适合宏观筹划、大型签约、开局奠基与重要博弈节点，观主算/客算与太乙助宫定攻守。",
    howToRead: "看主客算盈亏、文昌/始击位置以及是否逢掩迫关囚，优先取主客和合、无凶格的时段。",
    prompt: "请详析当前太乙择日的局象格局，说明此时更利主动推进还是稳健布局。",
  },
  ziweizeri: {
    title: "紫微择日分册",
    bestFor: "适合结合紫微星曜三方四正与四化飞星（禄权科忌）筛选人际、合作与事业吉时。",
    howToRead: "优先取命迁、官禄、财帛三方见禄权科吉星会照、避开化忌冲破主事宫位的时刻。",
    prompt: "请剖析当前紫微择日盘面的三方四正星曜与四化落点，指出最佳切入时机。",
  },
  liurengzeri: {
    title: "六壬择日分册",
    bestFor: "适合商业谈判、求见贵人、维权追账、远行等重视「三传演变结果」的精细择时。",
    howToRead: "看四课三传是否得贵人、青龙、六合、太常等吉将，传归吉地且无空亡克害。",
    prompt: "请详析当前六壬择日的四课三传走势与贵人落宫，研判事情推进是否顺遂。",
  },
  sanshizeri: {
    title: "三式择日分册",
    bestFor: "「太乙 + 奇门 + 六壬」三式同参择日，适合重大决策、立项、动土与仪式。",
    howToRead: "要求天时（太乙）、地利方位（奇门）、人事传变（六壬）三盘同步无大忌，宁缺毋滥。",
    prompt: "请综合三式择日中的太乙、奇门、六壬三盘结果，给出宏观、方位与人事三层研判。",
  },
  qizhengzeri: {
    title: "七政择日分册",
    bestFor: "适合七政四余恩用仇难与二十八宿度择时，兼顾真太阳天象与星曜躔度。",
    howToRead: "优先取日月得地、恩星照临主事宫位、避开难星与罗计孛炁刑克的时刻。",
    prompt: "请详析当前七政择日的星曜躔度与恩用格局，提炼最有利的行动窗口。",
  },
  indiazeri: {
    title: "印度择日分册",
    bestFor: "古典印度 Muhurta（择吉学）：以五历要素 Panchanga（曜/月相/星宿/瑜伽/半月）选吉时。",
    howToRead: "重点避开罗睺时（Rahu Kalam）与空手日（Rikta Tithi），优先选与事项契合的吉星宿与吉曜。",
    prompt: "请详析当前印度择日（Muhurta）的星宿、月相与曜值特征，研判是否适合启动要事。",
  },
};

function resolveLiveDaySummary(dateStr?: string) {
  const parsed = parseZeriDate(dateStr);
  const now = new Date();
  const target = parsed ?? { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
  try {
    const day = buildHuangliDay(target.y, target.m, target.d, 12) as ZeriHuangliDay | null | undefined;
    if (!day) return null;
    const yiList = Array.isArray(day.yi) ? day.yi.filter(Boolean).slice(0, 6) : [];
    const jiList = Array.isArray(day.ji) ? day.ji.filter(Boolean).slice(0, 5) : [];
    const jianchu = day.jianchu?.name ? `${day.jianchu.name}日` : "";
    const tianshen = day.tianshen?.type ? `${day.tianshen.type}（${day.tianshen.name || ""}）` : "";
    const xiu = day.xiu?.name ? `${day.xiu.name}宿` : "";
    const dayGZ = day.lunar?.dayGZ || "";
    const lunarText = day.lunar?.text || "";
    const chong = day.chong?.desc ? `${day.chong.desc}${day.chong.sha ? ` · 煞${day.chong.sha}` : ""}` : "";
    const isYellowDay = day.tianshen?.type === "黄道日";
    return {
      dateLabel: `${target.y}-${String(target.m).padStart(2, "0")}-${String(target.d).padStart(2, "0")}`,
      badge: [jianchu, tianshen].filter(Boolean).join(" · ") || "当日日课",
      tone: (isYellowDay ? "auspicious" : "neutral") as "auspicious" | "neutral",
      yiText: yiList.length ? yiList.join("、") : "诸事平顺",
      jiText: jiList.length ? jiList.join("、") : "无特忌",
      summaryLine: [lunarText, dayGZ ? `${dayGZ}日` : "", xiu, chong].filter(Boolean).join(" · "),
    };
  } catch {
    return null;
  }
}

export function buildZeriPlainModel(input: {
  activeKey: string;
  activeLabel: string;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  place?: string;
}): { model: StudioPlainInsightModel; summaryText: string } {
  const meta = ZERI_BOOKS[input.activeKey] || ZERI_BOOKS.tianxing;
  const liveDay = resolveLiveDaySummary(input.dateStr);
  const hasMoment = Boolean(input.dateStr && input.timeStr);
  const momentText = hasMoment
    ? `${input.dateStr} ${input.timeStr}${input.zone ? ` (${input.zone})` : ""}`
    : input.dateStr
      ? `${input.dateStr}${input.zone ? ` (${input.zone})` : ""}`
      : liveDay
        ? `${liveDay.dateLabel}（当前历日）`
        : "即时择日时刻";
  const placeSuffix = input.place ? ` · ${input.place}` : "";

  const highlights: StudioPlainInsightModel["highlights"] = [];
  if (liveDay) {
    highlights.push({
      id: "zeri-live-day",
      label: `当日吉凶速览 · ${liveDay.dateLabel}`,
      badge: liveDay.badge,
      tone: liveDay.tone,
      detail: `${liveDay.summaryLine ? `${liveDay.summaryLine}。` : ""}宜：${liveDay.yiText}；忌：${liveDay.jiText}。`,
    });
  }
  highlights.push(
    {
      id: "zeri-how",
      label: "本分册选吉要诀",
      badge: "择时门径",
      tone: "auspicious",
      detail: meta.howToRead,
    },
    {
      id: "zeri-adopt",
      label: "扫描结果一键「采用」核盘",
      badge: "实时联动",
      tone: "accent",
      detail: "在当前择日工作台设定时间区间、地点与征象条件，选中候选吉时后可直接预览或点击「采用」回填主盘。",
    },
  );

  return {
    model: {
      eyebrow: `${meta.title} · 简明解读`,
      headline: `${meta.title} · 实时择吉摘要`,
      lead: liveDay ? `${liveDay.dateLabel} ${liveDay.badge}，宜${liveDay.yiText}。${meta.bestFor}` : meta.bestFor,
      guideLine: "先核对当日历象与吉凶要点，再在当前工作台设定条件扫描时间窗，选中吉时后一键「采用」。",
      metrics: [
        { label: "当前分册", value: meta.title, tone: "accent" },
        { label: "参考时刻", value: `${momentText}${placeSuffix}`, tone: hasMoment ? "neutral" : "shift" },
        { label: "当日值日", value: liveDay ? liveDay.badge : "10 大术数分册", tone: liveDay?.tone === "auspicious" ? "auspicious" : "shift" },
      ],
      highlights,
      primerTitle: "多术择日分册选书门径",
      primerPoints: [
        "日常婚嫁、搬家、动土：首选「黄历」分册；需契合个人生辰时叠加「八字」分册。",
        "商业签约、出行、谈判：重方位时机选「奇门」，重走势结局选「六壬」，重星象选「天星 / 七政」。",
        "重大立项与仪式：可选「太乙」或「三式」分册，多盘互证避开盲区。",
      ],
      aiPrompts: [
        {
          label: `详析当前${meta.title}候选吉时`,
          prompt: meta.prompt,
        },
      ],
      proSwitchText: "切至专业研盘，展开完整条件构造树与时间窗扫描器",
    },
    summaryText: `【多术择日 · ${meta.title}】参考时刻：${momentText}${placeSuffix}${liveDay ? `\n当日历象：${liveDay.badge} · 宜：${liveDay.yiText} · 忌：${liveDay.jiText}` : ""}\n适用：${meta.bestFor}`,
  };
}
