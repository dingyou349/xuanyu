/**
 * 六爻结果导出（TXT）。
 *
 * 只消费原版引擎当前真实 analysis / cast / nongli 结果，不重算、不补造：
 * 字段缺失一律写「未取数」；静卦明确写「无变卦」。
 * `guazhan-gt` 结构化侧车由面板读取后传入，导出只做只读复用（不重算、不补字段）。
 */
import {
  GUAZHAN_GT_STORAGE_KEY,
  guazhanGtKeyFactorsLines,
  type GuazhanGtStructured,
} from "../../ai/original/mantic/guazhanGtSnapshot";
import { zhouyiOrdinal } from "../../platform/liuyao/zhouyiOrdinal";
import { buildAnalysisContext, liuyaoYearGanZhi } from "../../platform/liuyao/adapter";
import { LIUYAO_GENDER_LABELS, liuyaoCastLabel, liuyaoGender } from "../../platform/liuyao/castFields";
import { guFaDetailLines, readGuFa } from "../../platform/liuyao/gufaResult";
import { readRiYue, riYueSummaryLines } from "../../platform/liuyao/riYueResult";
import { isLiuYaoCastConsistent, isLiuYaoCoreConsistent, readDuanJue, sameLiuYaoTimeSources } from "../../platform/liuyao/duanJueResult";

const NA = "未取数";

const POS_NAMES = ["初", "二", "三", "四", "五", "上"];

const MOVE_TAGS: Array<[string, string]> = [
  ["jinShen", "进神"],
  ["tuiShen", "退神"],
  ["fuYin", "伏吟"],
  ["fanYin", "反吟"],
  ["huaKong", "化空"],
  ["huaPo", "化破"],
  ["huaMu", "化墓"],
  ["huaJue", "化绝"],
];

function list(value: unknown): any[] {
  return Array.isArray(value) ? value : [];
}

function txt(value: unknown, fallback = NA): string {
  if (value === undefined || value === null) return fallback;
  const text = String(value).trim();
  return text ? text : fallback;
}

function posName(pos: unknown): string {
  const n = Number(pos);
  return POS_NAMES[n - 1] || `第${txt(pos, "?")}`;
}

function yaoTi(pos: number, yin: boolean): string {
  const number = yin ? "六" : "九";
  if (pos === 1) return `初${number}`;
  if (pos === 6) return `上${number}`;
  return `${number}${POS_NAMES[pos - 1] || ""}`;
}

function posMap(items: any[], key?: string): Map<number, any> {
  const map = new Map<number, any>();
  list(items).forEach((item) => {
    const pos = Number(item?.pos);
    if (Number.isFinite(pos)) map.set(pos, key ? item?.[key] : item);
  });
  return map;
}

function tagsText(rel: any): string {
  if (!rel) return NA;
  const tags = list(rel.tags).map((tag) => tag?.t).filter(Boolean);
  return tags.length ? tags.join("·") : "无";
}

function palaceText(palace: any): string {
  if (!palace) return NA;
  return `${txt(palace.palace)}宫·${txt(palace.type)}`;
}

type YaoLineInput = {
  side: "ben" | "bian";
  analysis: any;
  values: number[];
  moveByPos?: Map<number, any>;
};

function yaoLines({ side, analysis, values, moveByPos }: YaoLineInput): string[] {
  const yaos = list(analysis?.yaos);
  const byPos = posMap(yaos);
  const gans = list(analysis?.gans);
  const liuShen = posMap(list(analysis?.liuShen), "liushen");
  const riYue = posMap(list(analysis?.riYue?.perYao));
  const fushenAll = list(analysis?.fushenAll);
  const rows: string[] = [];
  if (!yaos.length) return [NA];

  for (let pos = 6; pos >= 1; pos -= 1) {
    const yao = byPos.get(pos);
    if (!yao) {
      rows.push(`${posName(pos)}爻｜${NA}`);
      continue;
    }
    const hasYin = yao.yin !== undefined && yao.yin !== null;
    const hasValue = values[pos - 1] !== undefined && values[pos - 1] !== null;
    if (!hasYin && !hasValue) {
      rows.push(`${posName(pos)}爻｜${NA}`);
      continue;
    }
    const yin = hasYin ? Boolean(Number(yao.yin)) : Boolean(values[pos - 1]);
    const gan = gans[pos - 1] === undefined || gans[pos - 1] === null ? "" : String(gans[pos - 1]);
    const zhi = txt(yao.zhi, "");
    const wuxing = txt(yao.wuxing, "");
    const najia = `${gan}${zhi}${wuxing}` || NA;
    const god = liuShen.get(pos);
    const rel = riYue.get(pos);
    const day = rel ? tagsText(rel.day) : NA;
    const month = rel ? tagsText(rel.month) : NA;
    const fushen = yao.fushen || fushenAll.find((fu) => Number(fu?.pos) === pos);
    const fushenText = fushen ? `｜伏神 ${txt(fushen.liuqin, "")}${txt(fushen.zhi, "")}` : "";
    const move = side === "ben" ? moveByPos?.get(pos) : undefined;
    const moveTags = move
      ? MOVE_TAGS.filter(([key]) => move[key]).map(([, label]) => label).concat(
          move.huiTou?.sheng ? ["化回头生"] : [],
          move.huiTou?.ke ? ["化回头克"] : [],
          move.huiTou?.chong ? ["化回头冲"] : [],
          move.huiTou?.he ? ["化回头合"] : [],
        )
      : [];
    const change = move
      ? `｜变 ${txt(move.bian?.zhi, "")}${txt(move.bian?.wuxing, "")}${txt(move.bian?.liuqin, "")}${moveTags.length ? `（${moveTags.join("·")}）` : ""}`
      : "";
    rows.push(
      `${yaoTi(pos, yin)}｜${yin ? "阴" : "阳"}｜六神 ${god || NA}｜纳甲 ${najia}｜六亲 ${txt(yao.liuqin)}｜世应 ${yao.shiYing || "—"}｜${move ? "动" : "静"}｜旺衰 ${txt(yao.wangShuai)}${yao.yuqiStrong ? "（余气强）" : ""}｜日 ${day}｜月 ${month}${fushenText}${change}`,
    );
  }
  return rows;
}

function arrayText(value: unknown, mapper: (item: any) => string): string {
  if (!Array.isArray(value)) return NA;
  return value.length ? value.map(mapper).join("、") : "无";
}

function duanJueLines(analysis: any): string[] {
  const dj = analysis?.duanJue;
  if (!dj) return [NA];
  const out: string[] = [];
  out.push(`暗动：${arrayText(dj.anDong, (p) => `第${p}爻`)}`);
  out.push(`日破冲散：${arrayText(dj.chongSan, (p) => `第${p}爻`)}`);
  out.push(`绝处逢生：${arrayText(dj.jueSheng, (j) => `第${j.pos}爻${txt(j.liuqin, "")}（${list(j.savers).join("/") || NA}生）`)}`);
  out.push(`合处逢冲：${arrayText(dj.heChong, (j) => `第${j.pos}爻${txt(j.liuqin, "")} 被日${txt(j.by)}：${txt(j.duan)}`)}`);
  out.push(`随鬼入墓：${dj.suiGuan ? `${list(dj.suiGuan.hits).map((h) => h?.kind).filter(Boolean).join("·") || NA}；${txt(dj.suiGuan.duan)}` : NA}`);
  out.push(`助鬼伤身：${dj.zhuGui ? txt(dj.zhuGui.duan) : NA}`);
  out.push(`无鬼无气：${dj.wuGui ? txt(dj.wuGui.duan) : NA}`);
  out.push(`四卦灭没：${dj.mieMo ? `${txt(dj.mieMo.kind)} ${txt(dj.mieMo.duan)}（${txt(dj.mieMo.season)}）` : NA}`);
  out.push(`承刚：${arrayText(dj.chengGang, (p) => `第${p}爻`)}`);
  out.push(`泄气：${arrayText(dj.xieQi, (x) => `第${x.pos}爻 ${txt(x.duan)}`)}`);
  out.push(`碎金赋动爻作用链：${arrayText(dj.suiJinFu, (ch) => `${txt(ch.kind)} 第${ch.from}爻${txt(ch.liuqin, "")}${list(ch.notes).length ? `（${list(ch.notes).join("；")}）` : ""}`)}`);
  out.push(`飞伏生克：${arrayText(dj.feiFu, (f) => `第${f.pos}爻 ${txt(f.rel)} ${txt(f.duan)}${f.usable ? ` ${f.usable.usable ? "伏神可用" : "伏神难出"}（${list(f.usable.reasons).join("·")}）` : ""}`)}`);
  out.push(`金锁八要素：${arrayText(dj.jinSuoShi, (e) => `${txt(e.k)}${e.on ? "✓" : "—"}`)}`);
  out.push(`新派世爻：${dj.xinpaiShi ? `${txt(dj.xinpaiShi.grade)}（${txt(dj.xinpaiShi.score)}）${list(dj.xinpaiShi.parts).join(" / ")} ${txt(dj.xinpaiShi.note)}` : NA}`);
  out.push(`新派用神：${dj.xinpaiYong ? `${txt(dj.xinpaiYong.grade)}（${txt(dj.xinpaiYong.score)}）${list(dj.xinpaiYong.parts).join(" / ")} ${txt(dj.xinpaiYong.note)}` : "用神不上卦（无量化）"}`);
  out.push(`用神六亲：${txt(dj.xinpaiYongLiuqin)}`);
  return out;
}

function yingqiLines(analysis: any): string[] {
  const yq = analysis?.yingqi;
  if (!yq) return [NA];
  const rules = list(yq.rules);
  const byAsk = list(yq.byAsk);
  if (yq.rules === undefined && yq.byAsk === undefined) return [NA];
  const all = [...rules, ...byAsk];
  if (!all.length) return ["无"];
  return all.map((r) => {
    const targets = list(r.targets).join("、") || NA;
    return `${txt(r.rule)} → ${targets} [${txt(r.scope)}·${txt(r.source)}]${r.hint ? ` ${r.hint}` : ""}`;
  });
}

export interface LiuYaoExportInput {
  result?: any;
  cast?: { mode?: string; lines?: number[]; moving?: number[]; guaName?: string };
  nongli?: any;
  context?: unknown;
  params?: any;
  settings?: any;
  /** 面板读到的最新 guazhan-gt 侧车；缺省/未就绪时导出显式写未取数。 */
  guazhanGt?: GuazhanGtStructured | null;
  /** 侧车状态文案（读取失败/未写入时由面板传入）。 */
  guazhanGtStatus?: string;
}

export function buildLiuYaoExportText({
  result,
  cast,
  nongli,
  context,
  params,
  settings,
  guazhanGt,
  guazhanGtStatus,
}: LiuYaoExportInput): string {
  const out: string[] = [];
  const invalidSource = () => ["六爻 · 纳甲装卦（原版引擎实算）", "", "起卦或时间信息未取数或与本盘不一致。", "", "【断诀】", "断诀未取数或与本盘不一致。"].join("\n");
  if (result && (!isLiuYaoCastConsistent(result, cast) || !sameLiuYaoTimeSources(result, context, nongli))) return invalidSource();
  const sourceContext = context ?? (nongli ? buildAnalysisContext(nongli, result?.settings || settings) : undefined);
  const riYue = readRiYue(result, sourceContext);
  if (result && riYue.status === "valid" && !isLiuYaoCoreConsistent(result, sourceContext)) return invalidSource();
  const safeResult = riYue.status === "valid" ? result : { ...result, riYue: null };
  const gua = result?.gua;
  const ordinal = zhouyiOrdinal(gua?.value);
  const palace = result?.palaceType;
  const moving = list(cast?.moving).map(Number).filter((n) => n >= 1 && n <= 6);
  const values = list(gua?.value).map((v) => (Number(v) ? 1 : 0));
  const bian = result?.related?.bian;
  const bianName = result?.dongBian?.bianGua?.name || bian?.name || "";
  const pillars = [
    liuyaoYearGanZhi(nongli, settings?.yearBoundary ?? result?.settings?.yearBoundary),
    nongli?.monthGanZi,
    nongli?.dayGanZi,
    nongli?.timeGanZi || nongli?.time,
  ].filter(Boolean).join(" ");
  const timestamp = params?.date || params?.time
    ? `${txt(params?.date, "")} ${txt(params?.time, "")}`.trim()
    : NA;

  out.push("六爻 · 纳甲装卦（原版引擎实算）");
  out.push("");
  out.push(`起课时间：${timestamp}${params?.zone ? `（${params.zone}）` : ""}`);
  out.push(`起卦方式：${liuyaoCastLabel(cast?.mode) || txt(cast?.mode)}`);
  const gender = liuyaoGender(params?.gender);
  if (gender !== "unknown") out.push(`求测人性别：${LIUYAO_GENDER_LABELS[gender]}`);
  out.push(`四柱：${pillars || NA}`);
  out.push(`节气：${txt(nongli?.jieqi)}`);
  out.push("");
  out.push("【卦象】");
  out.push(
    `本卦：${txt(gua?.name || cast?.guaName)}${ordinal !== null ? `（第 ${ordinal} 卦）` : ""}${palace ? ` · ${palaceText(palace)} · 世 ${txt(palace.shi)} / 应 ${txt(palace.ying)}` : ""}`,
  );
  if (!moving.length) out.push("变卦：静卦（无变卦）");
  else if (bianName) out.push(`变卦：${bianName}${bian?.palaceType ? ` · ${palaceText(bian.palaceType)}` : ""}`);
  else out.push(`变卦：${NA}`);
  out.push(`动爻：${moving.length ? moving.join("、") : "静卦"}`);
  out.push(`旬空：${txt(result?.kongPair)}`);
  out.push(`月空：${txt(result?.monthKong)}`);
  out.push(`卦身：${result?.guaShen?.body ? `${result.guaShen.body}${result.guaShen.onChart ? "（在卦）" : "（不上卦）"}` : NA}`);
  out.push(`卦象：${result?.guaXing?.ben ? `${txt(result.guaXing.ben)}${result.guaXing.bian ? ` → ${txt(result.guaXing.bian)}` : ""}` : NA}`);
  if (list(result?.heHui).length) {
    out.push(`合会：${list(result.heHui).map((h) => `${txt(h.type, "")}${txt(h.zhis, "")}${txt(h.wuxing, "")}`).join("；")}`);
  }

  out.push("");
  out.push("【本卦六爻】（上→初）");
  const moveByPos = new Map<number, any>(list(result?.dongBian?.moves).map((m: any) => [Number(m.pos), m]));
  out.push(...yaoLines({ side: "ben", analysis: safeResult, values, moveByPos }));

  out.push("");
  out.push("【变卦六爻】（上→初）");
  if (!moving.length) out.push("静卦（无变卦）");
  else if (!bian || !list(bian.yaos).length) out.push(NA);
  else {
    const bianValues = list(bian.yaos).map((y: any) => (Number(y?.yin) ? 0 : 1));
    out.push(...yaoLines({ side: "bian", analysis: bian, values: bianValues }));
  }

  out.push("");
  out.push("【日辰月建】");
  if (riYue.status === "valid") out.push(...riYueSummaryLines(riYue.value));
  const perYao = riYue.status === "valid" ? list(riYue.value.riYue.perYao) : [];
  if (riYue.status === "invalid") out.push("日辰月建未取数或与本盘不一致");
  else if (!perYao.length) out.push(NA);
  else {
    perYao
      .slice()
      .sort((a: any, b: any) => Number(b.pos) - Number(a.pos))
      .forEach((p: any) => {
        out.push(`${posName(p.pos)}爻 ${txt(p.gan, "")}${txt(p.zhi, "")} ${txt(p.liuqin, "")}｜日 ${tagsText(p.day)}｜月 ${tagsText(p.month)}`);
      });
  }

  out.push("");
  out.push("【用神】");
  const yong = result?.yongShen;
  if (!yong) out.push(NA);
  else {
    out.push(`占测事项：${txt(yong.label)}；用神：${txt(yong.yong)}`);
    if (yong.located?.yong?.primary) out.push(`取用：第 ${yong.located.yong.primary} 爻`);
    if (list(yong.located?.yong?.candidates).length) {
      out.push(`候选：${list(yong.located.yong.candidates).map((c: any) => `${c.pos}爻(${txt(c.score)})`).join("、")}`);
    }
    if (yong.roles) out.push(`原神：${txt(yong.roles.yuan)}；忌神：${txt(yong.roles.ji)}；仇神：${txt(yong.roles.chou)}`);
    if (yong.note) out.push(`说明：${yong.note}`);
  }

  out.push("");
  out.push("【断诀】");
  const duanJue = readDuanJue(result, sourceContext, settings, cast);
  if (duanJue.status === "valid") out.push(...duanJueLines({ duanJue: duanJue.value }));
  else out.push(duanJue.status === "off" ? "断诀命中已关闭。" : "断诀未取数或与本盘不一致。");

  out.push("");
  out.push("【应期】");
  out.push(...yingqiLines(result));

  const gufa = readGuFa(result, sourceContext, settings);
  if (gufa.status !== "off") {
    out.push("", "【古法进阶】");
    if (gufa.status === "valid") out.push(...guFaDetailLines(gufa.value));
    else out.push("古法进阶未取数或与本盘不一致。");
  }

  out.push("");
  out.push("【结构化侧车 guazhan-gt】");
  if (guazhanGt) {
    out.push(...guazhanGtKeyFactorsLines(guazhanGt));
    out.push(`存储键：${GUAZHAN_GT_STORAGE_KEY}`);
    out.push("结构化真值：meta.structuredGT（keyFactors / elements / timeline / patterns，均取自同一次分析结果）");
  } else {
    out.push(`未取数：${guazhanGtStatus || "本次未写入侧车"}`);
  }

  return out.join("\n");
}

export function liuyaoExportFileName(result?: any, params?: any): string {
  const name = txt(result?.gua?.name, "六爻").replace(/[\\/:*?"<>|]/g, "");
  const date = txt(params?.date, "").replace(/[^\d-]/g, "");
  return `六爻_${name}${date ? `_${date}` : ""}.txt`;
}
