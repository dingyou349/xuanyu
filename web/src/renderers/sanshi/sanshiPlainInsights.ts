import type { StudioPlainHighlight, StudioPlainInsightModel } from "../../components/workbench/StudioPlainInsightDeck";
import type { SanshiComputeResult } from "../../platform/sanshi/compute";
import { isRecord, type SanshiDunjiaView, type SanshiLiurengView, type SanshiSanChuanView } from "./sanshiTypes";

function pickOverviewMap(sections: Array<{ name: string; body: string }>): Map<string, string> {
  const overview = sections.find((s) => s.name === "概览")?.body ?? "";
  const map = new Map<string, string>();
  for (const line of overview.split("\n")) {
    const idx = line.search(/[：:]/);
    if (idx > 0) {
      map.set(line.slice(0, idx).trim(), line.slice(idx + 1).trim());
    }
  }
  return map;
}

function formatSanChuanItem(item: unknown): string {
  if (!item) return "";
  if (typeof item === "string") return item;
  if (!isRecord(item)) return "";
  const val = item.zhi ?? item.branch ?? item.name ?? item.label;
  return typeof val === "string" ? val : "";
}

function formatSanChuan(sanChuan: unknown): string {
  if (!isRecord(sanChuan)) return "暂无数据";
  if (Array.isArray(sanChuan.cuang) && sanChuan.cuang.length > 0) {
    const cuang = sanChuan.cuang.map(formatSanChuanItem).filter(Boolean);
    if (cuang.length > 0) return cuang.join(" → ");
  }
  const parts = [
    sanChuan.chu ?? sanChuan.first ?? sanChuan[0],
    sanChuan.zhong ?? sanChuan.second ?? sanChuan[1],
    sanChuan.mo ?? sanChuan.third ?? sanChuan[2],
  ]
    .map(formatSanChuanItem)
    .filter(Boolean);
  return parts.length ? parts.join(" → ") : "暂无数据";
}

export function buildSanshiPlainModel(input: {
  computed: SanshiComputeResult;
  sections: Array<{ name: string; body: string }>;
  questionText?: string;
  zeriMode?: boolean;
  calculating?: boolean;
}): StudioPlainInsightModel {
  const { computed, sections, questionText, zeriMode, calculating } = input;
  const overview = pickOverviewMap(sections);
  const title = zeriMode ? "三式择日" : "三式合一";

  const dunjia = isRecord(computed.dunjia) ? (computed.dunjia as SanshiDunjiaView) : undefined;
  const liureng = isRecord(computed.liureng) ? (computed.liureng as SanshiLiurengView) : undefined;
  const qimenJu = overview.get("局数") || dunjia?.juText || "暂无数据";
  const zhiFu = overview.get("值符") || "暂无数据";
  const zhiShi = overview.get("值使") || "暂无数据";
  const yueJiang = overview.get("月将") || "暂无数据";
  const rawSanChuan = (isRecord(computed.sanChuan) ? computed.sanChuan : liureng?.sanChuan) as SanshiSanChuanView | undefined;
  const sanChuanText = formatSanChuan(rawSanChuan);
  const sanChuanName = typeof rawSanChuan?.name === "string" ? rawSanChuan.name : "";
  const taiyiSec = sections.find((s) => s.name === "太乙")?.body ?? "";
  const taiyiFirstLine = taiyiSec.split("\n").find((l) => l.trim())?.trim() || "暂无数据";

  const readyCount = [
    Boolean(sections.some((s) => s.name.startsWith("太乙"))),
    Boolean(computed.dunjia),
    Boolean(computed.liureng),
  ].filter(Boolean).length;

  const isLoading = Boolean(calculating && readyCount === 0);

  const highlights: StudioPlainHighlight[] = isLoading
    ? [
        {
          id: "sanshi-loading",
          label: "正在同步推演太乙 · 奇门 · 六壬三盘",
          badge: "推演中",
          tone: "accent",
          detail: "三盘同刻同构合参，完成后将在此汇总天时、地利、人事三层要诀。",
        },
      ]
    : [
        {
          id: "sanshi-tian-taiyi",
          label: "天元 · 太乙神数",
          badge: sections.some((s) => s.name.startsWith("太乙")) ? "已成盘" : "待起盘",
          tone: sections.some((s) => s.name.startsWith("太乙")) ? "accent" : "neutral",
          detail: taiyiFirstLine !== "暂无数据"
            ? `${taiyiFirstLine}。观大局气数与主客胜负，定攻守基调。`
            : "太乙盘面暂未生成，可点击顶栏「起盘」或检查参数。",
        },
        {
          id: "sanshi-di-qimen",
          label: `地元 · 奇门遁甲${qimenJu !== "暂无数据" ? `（${qimenJu}）` : ""}`,
          badge: computed.dunjia ? "已成盘" : "待起盘",
          tone: computed.dunjia ? "accent" : "neutral",
          detail: computed.dunjia
            ? `值符 ${zhiFu}、值使 ${zhiShi}。定方位格局与布局进退之机。`
            : "奇门遁甲盘面暂未生成。",
        },
        {
          id: "sanshi-ren-liuren",
          label: `人元 · 大六壬${sanChuanText !== "暂无数据" ? `（${sanChuanName ? `${sanChuanName} · ` : ""}${sanChuanText}）` : ""}`,
          badge: computed.liureng ? "已成盘" : "待取数",
          tone: computed.liureng ? "shift" : "neutral",
          detail: computed.liureng
            ? `月将 ${yueJiang}，初传观起因、中传观转折、末传观归宿。`
            : "大六壬盘面暂未生成。",
        },
      ];

  if (!isLoading && computed.unavailable.length > 0) {
    highlights.push({
      id: "sanshi-unavailable",
      label: `另有 ${computed.unavailable.length} 项待补全`,
      badge: "缺项提示",
      tone: "caution",
      detail: computed.unavailable.join("；"),
    });
  }

  return {
    eyebrow: `${title} · 简明解读`,
    headline: isLoading
      ? "正在推演三式盘面…"
      : readyCount === 3
        ? `天地人三式已合参${questionText ? ` · ${questionText}` : ""}`
        : `已成盘 ${readyCount}/3 式${computed.unavailable.length ? "（含待补项）" : ""}`,
    lead: "太乙占天时、奇门占地利、六壬占人事，同刻互参可免单式视角之偏。",
    guideLine: "三式合一按天时太乙、地利奇门、人事六壬三层同刻互证。",
    metrics: [
      { label: "合参进度", value: isLoading ? "推演中…" : `${readyCount} / 3 式`, tone: readyCount === 3 ? "auspicious" : "caution" },
      { label: "奇门局数", value: qimenJu },
      { label: "六壬三传", value: sanChuanText },
      { label: "月将", value: yueJiang },
    ],
    highlights,
    primerTitle: "三式同参读盘法",
    primerPoints: [
      "太乙定战略：观主客算盈亏与格局吉凶，知大势顺逆与攻守分寸。",
      "奇门定方位：观值符值使、八门九星，明有利方略与趋避切口。",
      "六壬定人事：观四课三传起承转合，辨事之始末与人物动向。",
    ],
    aiPrompts: isLoading
      ? []
      : [
          {
            label: "详析天地人三式合参要义",
            prompt: `请基于当前三式合一的完整盘面数据${questionText ? `（占问：${questionText}）` : ""}，按天时（太乙）、地利（奇门）、人事（六壬）三层交叉互证，给出清晰直指的研判与可行建议。`,
          },
          {
            label: "对照三盘共振与分歧处",
            prompt: "请找出本三式合一盘中太乙、奇门、六壬三者呼应一致的关键信号，以及存在张力或须留意的分歧点。",
          },
        ],
    proSwitchText: "切至专业研盘，展开太乙、六壬、遁甲与紫微四化全量分论页签",
  };
}
