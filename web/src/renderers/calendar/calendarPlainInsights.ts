import type { StudioPlainHighlight, StudioPlainInsightModel } from "../../components/workbench/StudioPlainInsightDeck";
import type { AlmanacDay, AlmanacHourEntry } from "./calendarTypes";

export interface CalendarPlainInput {
  view: "huangli" | "tongshu" | "nongli" | "year" | "rizi";
  ymd: string;
  day: Partial<AlmanacDay> | null;
  highlightEvent: string;
  highlightCount: number;
  tongshuSchoolLabel?: string;
}

const VIEW_GUIDE: Record<CalendarPlainInput["view"], { title: string; guide: string }> = {
  huangli: {
    title: "老黄历日课",
    guide: "先看今日「宜 / 忌」与建除黄黑道，点选上方用事胶囊可高亮整月吉日",
  },
  tongshu: {
    title: "通书择日",
    guide: "按董公、奇门叠数、三垣列宿、乌兔或三元玄空五派核对当日择吉断语",
  },
  nongli: {
    title: "农历月历",
    guide: "对照公农历日期、节气交节时刻、月相朔望与当日四柱干支",
  },
  year: {
    title: "年度黄道吉日榜",
    guide: "按婚嫁、开市、入宅等事项一键筛出全年高分黄道吉日，点击日期直达日课",
  },
  rizi: {
    title: "日子馆",
    guide: "结合当事人八字喜忌与通书评分，一键筛出全年高分个性化好日子",
  },
};

export function buildCalendarPlainModel(input: CalendarPlainInput): {
  model: StudioPlainInsightModel;
  summaryText: string;
} {
  const { view, ymd, day, highlightEvent, highlightCount, tongshuSchoolLabel } = input;
  const viewInfo = VIEW_GUIDE[view] || VIEW_GUIDE.huangli;
  const yiList: string[] = Array.isArray(day?.yi) ? day.yi : [];
  const jiList: string[] = Array.isArray(day?.ji) ? day.ji : [];
  // 标准 12 时辰口径（与历典今日通书统一，去除重复晚子计数）
  const times: AlmanacHourEntry[] = Array.isArray(day?.times) ? day.times.slice(0, 12) : [];
  const goodHours = times.filter((t) => String(t?.luck || "").includes("吉"));

  const jianchuName = day?.jianchu?.name ? `${day.jianchu.name}日` : "";
  const huangheiDao = day?.huanghei?.dao || "";
  const lunarText = day?.lunar?.text || "";
  const dayGZ = day?.lunar?.dayGZ || "";

  const headline = day
    ? `${ymd} · ${jianchuName || "当日"}${huangheiDao ? `（${huangheiDao}）` : ""}${dayGZ ? ` · ${dayGZ}日` : ""}`
    : `${ymd || "黄历"} · ${viewInfo.title}`;

  const metrics: StudioPlainInsightModel["metrics"] = day
    ? [
        { label: "农历", value: lunarText || "暂无数据", tone: "accent" },
        {
          label: "建除 / 黄黑道",
          value: `${jianchuName || "—"}${huangheiDao ? ` · ${huangheiDao}` : ""}`,
          tone: day?.jianchu?.jx === "good" ? "auspicious" : day?.jianchu?.jx === "bad" ? "warn" : "neutral",
        },
        {
          label: "吉时数量",
          value: times.length ? `${goodHours.length} / ${times.length} 时辰` : "暂无数据",
          tone: goodHours.length >= 6 ? "auspicious" : "neutral",
        },
        ...(highlightEvent
          ? [{ label: `本月宜「${highlightEvent}」`, value: `${highlightCount} 日`, tone: "shift" as const }]
          : [{ label: "冲煞", value: day?.chong?.desc ? `冲${day.chong.desc}` : "暂无数据" }]),
      ]
    : [{ label: "当前视图", value: viewInfo.title, tone: "accent" }];

  const highlights: StudioPlainHighlight[] = day
    ? [
        {
          id: "cal-yi",
          label: `今日所宜：${yiList.length ? yiList.slice(0, 6).join("、") + (yiList.length > 6 ? "…" : "") : "诸事温和"}`,
          badge: "宜",
          tone: "auspicious",
          detail: "适合优先安排在当日推进的常规事务；若涉及重大婚嫁或动土，可切至「通书择日」或「日子馆」交叉印证。",
        },
        {
          id: "cal-ji",
          label: `今日所忌：${jiList.length ? jiList.slice(0, 6).join("、") + (jiList.length > 6 ? "…" : "") : "无明显大忌"}`,
          badge: "忌",
          tone: jiList.length ? "warn" : "neutral",
          detail: day?.pengzu ? `彭祖百忌提醒：${day.pengzu.gan}；${day.pengzu.zhi}。` : "重要安排尽量避开当日所忌与冲煞方位。",
        },
        {
          id: "cal-hours",
          label: goodHours.length
            ? `今日吉时：${goodHours.slice(0, 4).map((t) => `${t.ganzhi}时(${t.range})`).join(" · ")}`
            : "今日十二时辰宜忌已就绪",
          badge: "吉时速览",
          tone: "accent",
          detail: "选好日期后再挑黄道吉时启动签约、出发或仪式，可进一步降低临时波折。",
        },
      ]
    : [
        {
          id: "cal-view",
          label: `正在浏览「${viewInfo.title}」`,
          badge: tongshuSchoolLabel || "实时历算",
          tone: "accent",
          detail: viewInfo.guide,
        },
      ];

  const summaryText = day
    ? [
        `【老黄历】${ymd} ${lunarText}（${dayGZ}日）`,
        `建除：${jianchuName} · ${huangheiDao} · 冲${day?.chong?.desc || "—"} 煞${day?.chong?.sha || "—"}`,
        `宜：${yiList.join("、") || "无"}`,
        `忌：${jiList.join("、") || "无"}`,
        goodHours.length ? `吉时：${goodHours.map((t) => `${t.ganzhi}时(${t.range})`).join("、")}` : "",
      ]
        .filter(Boolean)
        .join("\n")
    : `【黄历】${ymd} ${viewInfo.title}`;

  return {
    model: {
      eyebrow: `${viewInfo.title} · 简明解读`,
      headline,
      lead: "将建除十二神、黄黑道、二十八宿、十二时辰吉凶与五派通书融为一览，兼顾日常查日与深度择吉。",
      guideLine: viewInfo.guide,
      metrics,
      highlights,
      primerTitle: "黄历与通书读日门径",
      primerPoints: [
        "「建除十二神」定日子基调：成、开、满、定、除、执多利开启与落实；破、危、闭、建宜谨慎或避大事。",
        "「黄道 / 黑道」看当日值神清浊；再配合「冲煞」避开与自身属相正冲的日子。",
        "日常查日看「老黄历 + 用事高亮」即可；深度择吉可切至「通书择日」五派或「日子馆」按八字互证。",
      ],
      aiPrompts: [
        {
          label: "详析今日宜忌与优选吉时",
          prompt: `请结合 ${ymd} 的黄历宜忌、建除、黄黑道、冲煞与十二时辰吉凶，清晰梳理今天适合推进的事项、须避开的忌讳，以及最推荐的两个时辰。`,
        },
      ],
      proSwitchText: "切至专业研盘，展开全幅月历、神煞方位、五派通书与年度评分细表",
    },
    summaryText,
  };
}
