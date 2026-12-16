/**
 * 六爻 AI 文本快照（模块键 `sixyao`）—— 与 `guazhan-gt` 结构化侧车同源。
 *
 * 按原版段序组装：用同一份 `computeLiuyaoCase().analysis` 输出 `[起盘信息]`、`[卦象]`、
 * `[六爻与动爻]`（含之/互/伏/综/错五卦逐爻装卦）、`[断卦结构]`、`[判语库·参考诀表]`、
 * `[断诀命中]`、`[古法进阶]` 与 `[占类断语]`。缺项如实写「暂无数据」，不编造字段。
 */
import {
  CHISHI_JUE,
  FADONG_JUE,
  LIUSHEN_FADONG,
  YAOWEI_XIANG,
  ZHANLEI_GANGYAO,
} from "../../platform/liuyao/liuyaoReference.js";
import { doctrineSummaryFor } from "../../platform/liuyao/data/liuyaoDoctrineCache.js";
import { readYueLiuShen, YUE_LIUSHEN_NAMES } from "../../platform/liuyao/yueLiuShenResult";
import { readTianshi } from "../../platform/liuyao/tianshiResult";
import { zhouyiOrdinal } from "../../platform/liuyao/zhouyiOrdinal";
import { buildAnalysisContext, liuyaoYearGanZhi, type LiuyaoNongli } from "../../platform/liuyao/adapter";
import { LIUYAO_GENDER_LABELS, liuyaoGender } from "../../platform/liuyao/castFields";
import { guFaSummaryLines, readGuFa } from "../../platform/liuyao/gufaResult";
import { readRiYue, riYueSummaryLines } from "../../platform/liuyao/riYueResult";
import { isLiuYaoCastConsistent, isLiuYaoCoreConsistent, readDuanJue, sameLiuYaoTimeSources } from "../../platform/liuyao/duanJueResult";
import {
  asArray,
  isRecord,
  type LiuYaoAnalysis,
  type LiuYaoBlindEffect,
  type LiuYaoCastSummary,
  type LiuYaoDoctrineMap,
  type LiuYaoDoctrineSummaryItem,
  type LiuYaoDuanJueData,
  type LiuYaoFushen,
  type LiuYaoLiuShenItem,
  type LiuYaoRelatedGua,
  type LiuYaoRelatedMap,
  type LiuYaoSettings,
  type LiuYaoShenShaPerYao,
  type LiuYaoYao,
  type LiuYaoYingQi,
  type LiuYaoYingQiRule,
} from "./liuyaoTypes";

const NA = "暂无数据";
const LIUQIN = ["父母", "兄弟", "子孙", "妻财", "官鬼"];
const LIUSHEN = ["青龙", "朱雀", "勾陈", "螣蛇", "白虎", "玄武"];
const POS_NAME = ["初", "二", "三", "四", "五", "上"];

export interface LiuYaoSnapshotCast {
  mode?: string;
  lines: number[];
  moving: number[];
  guaIndex?: number | null;
  guaName?: string;
}

export interface LiuYaoSnapshotInput {
  result?: LiuYaoAnalysis | Record<string, unknown> | null;
  cast: LiuYaoSnapshotCast;
  nongli?: Partial<LiuyaoNongli> | Record<string, unknown> | null;
  context?: unknown;
  params?: Record<string, unknown> | null;
  castMode?: string;
  settings?: LiuYaoSettings | Record<string, unknown> | null;
  doctrine?: LiuYaoDoctrineMap | Record<string, unknown> | null;
}

export type LiuYaoSnapshotCallInput = Omit<LiuYaoSnapshotInput, "cast"> & {
  cast?: Partial<LiuYaoSnapshotCast> | LiuYaoCastSummary | Record<string, unknown> | null;
};

type YaoWeiRow = { pos?: number; body?: string; home?: string; person?: string };
type ZhanLeiRow = { name?: string; yong?: string; ji?: string; xiong?: string };

function txt(value: unknown, fallback = ""): string {
  if (value === undefined || value === null) return fallback;
  const text = String(value).trim();
  return text || fallback;
}

function posOf(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function movingText(cast: LiuYaoCastSummary | null | undefined): string {
  const moving = asArray<unknown>(cast?.moving).map(Number).filter((n) => n >= 1 && n <= 6);
  return moving.length ? moving.join("、") : "静卦";
}

function relatedNamesLine(related: LiuYaoRelatedMap): string {
  const items: Array<[keyof LiuYaoRelatedMap, string]> = [
    ["hu", "互卦"], ["cuo", "错卦"], ["zong", "综卦"], ["fu", "伏神卦"],
  ];
  return items.map(([key, label]) => `${label}：${txt(related?.[key]?.name, NA)}`).join("；");
}

function pushRelatedGuaYao(lines: string[], label: string, gua: LiuYaoRelatedGua | null | undefined): void {
  const yaos = asArray<LiuYaoYao>(gua?.yaos);
  if (!gua || yaos.length !== 6) {
    lines.push(`${label}逐爻（初→上）：${NA}`);
    return;
  }
  const gans = asArray<unknown>(gua.gans);
  lines.push(`${label}逐爻（初→上）：`);
  yaos
    .toSorted((a, b) => posOf(a?.pos) - posOf(b?.pos))
    .forEach((yao) => {
      const pos = posOf(yao?.pos);
      const gan = gans[pos - 1] === undefined || gans[pos - 1] === null ? "" : String(gans[pos - 1]);
      const yinYang = yao?.yin ? "阴" : "阳";
      const moving = yao?.moving ? "（动）" : "";
      const najia = `${gan}${txt(yao?.zhi)}${yao?.wuxing ? `（${yao.wuxing}）` : ""}`;
      lines.push(
        `· 第${pos}爻 ${yinYang}${moving} ${najia}${yao?.liuqin ? ` ${yao.liuqin}` : ""}${yao?.shiYing ? `【${yao.shiYing}】` : ""}`,
      );
    });
}

export function pushReferenceJue(lines: string[], includeContextNote = true): void {
  lines.push("[判语库·参考诀表]");
  if (includeContextNote) lines.push("（传统参考原文，仅作断法参考）");
  lines.push("◆ 诸爻持世诀");
  LIUQIN.forEach((liuqin) => {
    const value = (CHISHI_JUE as Record<string, string>)[liuqin];
    if (value) lines.push(`${liuqin}持世：${value}`);
  });
  lines.push("◆ 六亲发动诀(发动必生一克一)");
  LIUQIN.forEach((liuqin) => {
    const item = (FADONG_JUE as Record<string, { ke: string; sheng: string }>)[liuqin];
    if (item) lines.push(`${liuqin}动：${item.ke}　${item.sheng}`);
  });
  lines.push("◆ 六神发动歌");
  LIUSHEN.forEach((liushen) => {
    const value = (LIUSHEN_FADONG as Record<string, string>)[liushen];
    if (value) lines.push(`${liushen}动：${value}`);
  });
  lines.push("◆ 爻位象(身/宅/人事)");
  asArray<YaoWeiRow>(YAOWEI_XIANG).forEach((item) => {
    if (!item) return;
    lines.push(`${POS_NAME[posOf(item.pos) - 1] || item.pos}爻：${txt(item.body)}｜${txt(item.home)}｜${txt(item.person)}`);
  });
  lines.push("◆ 常见占类断法纲要");
  asArray<ZhanLeiRow>(ZHANLEI_GANGYAO).forEach((item) => {
    if (!item) return;
    lines.push(`${txt(item.name)}：用神${txt(item.yong)}；吉：${txt(item.ji)}；凶：${txt(item.xiong)}`);
  });
}

function pushDuanJueLines(lines: string[], duanJue: LiuYaoDuanJueData | null | undefined): void {
  lines.push("[断诀命中]");
  if (!duanJue) {
    lines.push(`${NA}（引擎未产出）`);
    return;
  }
  const anDong = asArray<number>(duanJue.anDong).map((p) => `第${p}爻`);
  const chongSan = asArray<number>(duanJue.chongSan).map((p) => `第${p}爻`);
  const chengGang = asArray<number>(duanJue.chengGang).map((p) => `第${p}爻`);
  lines.push(`暗动：${anDong.length ? anDong.join("、") : "无"}`);
  lines.push(`日破冲散：${chongSan.length ? chongSan.join("、") : "无"}`);
  lines.push(`承刚：${chengGang.length ? chengGang.join("、") : "无"}`);

  const xieQi = asArray<LiuYaoDuanJueData["xieQi"][number]>(duanJue.xieQi)
    .filter(Boolean)
    .map((item) => `第${item.pos}爻${txt(item.duan)}`);
  if (xieQi.length) lines.push(`泄气：${xieQi.join("；")}`);

  const jinSuo = asArray<NonNullable<LiuYaoDuanJueData["jinSuoShi"]>[number]>(duanJue.jinSuoShi).filter(Boolean);
  if (jinSuo.length) {
    const on = jinSuo.filter((item) => item.on).map((item) => txt(item.k));
    lines.push(`金锁八要素(世)：${on.length ? `命中 ${on.join("·")}` : "八项皆平"}`);
  }

  const jueSheng = asArray<LiuYaoDuanJueData["jueSheng"][number]>(duanJue.jueSheng)
    .filter(Boolean)
    .map((item) => `第${item.pos}爻${txt(item.liuqin)}（${asArray<string>(item.savers).join("/") || NA}生）`);
  if (jueSheng.length) lines.push(`绝处逢生：${jueSheng.join("；")}`);

  const heChong = asArray<LiuYaoDuanJueData["heChong"][number]>(duanJue.heChong)
    .filter(Boolean)
    .map((item) => `第${item.pos}爻${txt(item.liuqin)}被日${txt(item.by)}`);
  if (heChong.length) lines.push(`合处逢冲：${heChong.join("；")}`);

  if (duanJue.suiGuan) {
    const hits = asArray<{ kind?: string; pos?: number }>(duanJue.suiGuan.hits)
      .filter(Boolean)
      .map((hit) => `${txt(hit.kind)}(第${hit.pos}爻)`)
      .join("、");
    lines.push(`随鬼入墓：${hits || NA}${duanJue.suiGuan.shaMu ? "·杀墓" : ""}`);
  }
  if (duanJue.zhuGui) lines.push(`助鬼伤身：${txt(duanJue.zhuGui.duan, NA)}`);
  if (duanJue.wuGui) lines.push("无鬼无气");
  if (duanJue.mieMo) lines.push(`四卦${txt(duanJue.mieMo.kind)}例(${txt(duanJue.mieMo.season)})`);

  const suiJinFu = asArray<LiuYaoDuanJueData["suiJinFu"][number]>(duanJue.suiJinFu)
    .filter(Boolean)
    .map((item) => `${txt(item.kind)}(第${item.from}爻${txt(item.liuqin)})${asArray<string>(item.notes).length ? `：${asArray<string>(item.notes).join("；")}` : ""}`);
  if (suiJinFu.length) lines.push(`碎金赋：${suiJinFu.join("；")}`);

  const feiFu = asArray<LiuYaoDuanJueData["feiFu"][number]>(duanJue.feiFu)
    .filter(Boolean)
    .map((item) => `第${item.pos}爻${txt(item.rel)} ${txt(item.duan)}${item.usable ? `，${item.usable.usable ? "伏可用" : "伏难出"}（${asArray<string>(item.usable.reasons).join("·")}）` : ""}`);
  if (feiFu.length) lines.push(`飞伏：${feiFu.join("；")}`);

  if (duanJue.xinpaiShi) {
    lines.push(`新派量化(世)：${txt(duanJue.xinpaiShi.score)}分→${txt(duanJue.xinpaiShi.grade)}；${asArray<string>(duanJue.xinpaiShi.parts).join(" / ")}；${txt(duanJue.xinpaiShi.note)}`);
  }
  if (duanJue.xinpaiYong) {
    lines.push(
      `新派量化(用神${txt(duanJue.xinpaiYongLiuqin)})：${txt(duanJue.xinpaiYong.score)}分→${txt(duanJue.xinpaiYong.grade)}；${asArray<string>(duanJue.xinpaiYong.parts).join(" / ")}；${txt(duanJue.xinpaiYong.note)}`,
    );
  } else if (duanJue.xinpaiShi) {
    lines.push("用神不上卦（无量化）");
  }
}

function pushYingQiLines(lines: string[], yingqi: LiuYaoYingQi | null | undefined): void {
  const all = [...asArray<LiuYaoYingQiRule>(yingqi?.rules), ...asArray<LiuYaoYingQiRule>(yingqi?.byAsk)];
  if (!all.length) {
    lines.push(`· 应期：${NA}`);
    return;
  }
  all.forEach((rule) => {
    const targets = asArray<string>(rule?.targets).join("、");
    const detail = [txt(rule?.scope), txt(rule?.source)].filter(Boolean).join("·");
    lines.push(`· 应期：${txt(rule?.rule, NA)}${targets ? `（${targets}）` : ""}${detail ? ` [${detail}]` : ""}${rule?.hint ? ` ${txt(rule.hint)}` : ""}`);
  });
}

function pushDoctrineLines(lines: string[], doctrine: Record<string, unknown> | null | undefined, settings: LiuYaoSettings): void {
  lines.push("[占类断语]");
  if (!doctrine) {
    lines.push(`· 断易天机占类断语：${NA}（断语库载入中）`);
    return;
  }
  const summary = doctrineSummaryFor(settings?.askType, doctrine) as LiuYaoDoctrineSummaryItem[];
  const keys = Object.keys(doctrine);
  const total = keys.reduce((n, key) => n + asArray(doctrine[key]).length, 0);
  lines.push(
    `· 断易天机占类断语（占测事项 ${settings?.askType || "self"}；库内 ${keys.length} 门 ${total} 条，下列为按事项筛选的原文摘要）`,
  );
  if (!summary.length) {
    lines.push("· 本事项无可筛条目");
    return;
  }
  summary.forEach((item) => {
    lines.push(`　《${txt(item?.men)}》〔${txt(item?.source)}〕${txt(item?.text)}`);
  });
}

function buildLiuYaoSnapshotLines(input: LiuYaoSnapshotCallInput): string[] {
  const rawResult = input?.result;
  if (!isRecord(rawResult)) return [];
  if (!isLiuYaoCastConsistent(rawResult, input.cast) || !sameLiuYaoTimeSources(rawResult, input.context, input.nongli)) return [];

  const result = rawResult as LiuYaoAnalysis;
  const ordinal = zhouyiOrdinal(result.gua?.value);
  const cast: LiuYaoCastSummary = isRecord(input.cast) ? (input.cast as LiuYaoCastSummary) : {};
  const nongli: Partial<LiuyaoNongli> = isRecord(input.nongli) ? (input.nongli as Partial<LiuyaoNongli>) : {};
  const params: Record<string, unknown> = isRecord(input.params) ? input.params : {};
  const settings: LiuYaoSettings = isRecord(input.settings) ? (input.settings as LiuYaoSettings) : {};
  const yaos = asArray<LiuYaoYao>(result.yaos);
  if (yaos.length !== 6) return [];
  const yueLiuShen = readYueLiuShen(result, settings);
  if (yueLiuShen.status === "invalid") return [];
  const tianshi = readTianshi(result, settings);
  if (tianshi.status === "invalid") return [];
  const context = input.context ?? (isRecord(input.nongli) ? buildAnalysisContext(nongli as LiuyaoNongli, result.settings || settings) : undefined);
  const riYue = readRiYue(result, context);
  if (riYue.status === "invalid" || !isLiuYaoCoreConsistent(result, context)) return [];
  const gufa = readGuFa(result, context, settings);
  if (gufa.status === "invalid") return [];
  const duanJue = readDuanJue(result, context, settings, input.cast);
  if (duanJue.status === "invalid") return [];

  const configuredRelatedCards = settings.relatedCards !== undefined
    ? settings.relatedCards
    : result.settings?.relatedCards ?? null;
  const relatedOn = (key: string) => !configuredRelatedCards || configuredRelatedCards.includes(key);

  const liuShenByPos = new Map<number, LiuYaoLiuShenItem>(asArray<LiuYaoLiuShenItem>(result.liuShen).map((item) => [posOf(item?.pos), item]));
  const shenShaByPos = new Map<number, string[]>(
    asArray<LiuYaoShenShaPerYao>(result.shenSha?.perYao).map((item) => [posOf(item?.pos), asArray<string>(item?.shensha)]),
  );
  const related: LiuYaoRelatedMap = isRecord(result.related) ? (result.related as LiuYaoRelatedMap) : {};
  const movingCount = Number(result.dongBian?.movingCount ?? asArray(cast.moving).length ?? 0);

  const pillars = [
    liuyaoYearGanZhi(nongli, settings.yearBoundary ?? result.settings?.yearBoundary),
    nongli.monthGanZi,
    nongli.dayGanZi,
    nongli.timeGanZi || nongli.time,
  ].filter(Boolean).join(" ");

  const lines: string[] = [];
  lines.push("[起盘信息]");
  lines.push(
    `起卦方式：${txt(cast.mode || input.castMode, NA)}；起课时间：${params.date ? `${String(params.date)} ${String(params.time || "")}`.trim() : NA}`,
  );
  lines.push(`四柱：${pillars || NA}${nongli.jieqi ? `；节气：${nongli.jieqi}` : ""}`);
  const gender = liuyaoGender(params.gender);
  if (gender !== "unknown") lines.push(`求测人性别：${LIUYAO_GENDER_LABELS[gender]}`);

  lines.push("");
  lines.push("[卦象]");
  lines.push(
    `本卦：${txt(result.gua?.name, NA)}${ordinal !== null ? `（第 ${ordinal} 卦）` : ""}；${txt(result.palaceType?.palace, NA)}宫·${txt(result.palaceType?.type, NA)}；世${result.palaceType?.shi ?? NA} 应${result.palaceType?.ying ?? NA}；旬空${txt(result.kongPair, NA)}；月空${txt(result.monthKong, NA)}`,
  );
  lines.push(
    `卦身：${txt(result.guaShen?.body, NA)}${result.guaShen?.onChart === undefined ? "" : result.guaShen.onChart ? "（在卦）" : "（不上卦）"}`,
  );
  if (result.shiShen) lines.push(`世身：第${result.shiShen.pos}爻 ${txt(result.shiShen.zhi)}${txt(result.shiShen.wuxing)}${txt(result.shiShen.liuqin)}`);
  lines.push(`动爻：${movingText(cast)}；之卦：${txt(result.dongBian?.bianGua?.name, "无")}`);
  const blindEffects = asArray<LiuYaoBlindEffect>(result.dongBian?.blindEffects);
  if (blindEffects.length) lines.push(`盲派作用：${blindEffects.map((effect) => `第${effect.from}爻→第${effect.to}爻(${effect.toLiuqin || ""})${effect.rel}`).join("、")}`);
  lines.push(`关联卦：${relatedNamesLine(related)}`);

  lines.push("");
  lines.push("[六爻与动爻]");
  const gans = asArray<unknown>(result.gans);
  const fushenAll = asArray<LiuYaoFushen>(result.fushenAll);
  yaos
    .toSorted((a, b) => posOf(a?.pos) - posOf(b?.pos))
    .forEach((yao) => {
      const pos = posOf(yao?.pos);
      const liushen = liuShenByPos.get(pos);
      const gan = gans[pos - 1];
      const fu = yao?.fushen || fushenAll.find((item) => posOf(item?.pos) === pos);
      const fushen = fu ? ` 伏神${txt(fu.liuqin)}${txt(fu.zhi)}` : "";
      const shensha = (shenShaByPos.get(pos) || []).slice(0, 4);
      lines.push(
        `· ${pos}爻 ${yao?.yin ? "阴" : "阳"}${yao?.moving ? "（动）" : ""}：${gan ? String(gan) : ""}${txt(yao?.zhi)}${yao?.wuxing ? `（${yao.wuxing}）` : ""}${yao?.liuqin ? ` ${yao.liuqin}` : ""}${yao?.shiYing ? ` 【${yao.shiYing}】` : ""} 旺衰${txt(yao?.wangShuai, NA)}${liushen?.liushen ? ` 六神${liushen.liushen}` : ""}${fushen}${shensha.length ? ` 神煞${shensha.join("、")}` : ""}`,
      );
    });

  const yuqiYaos = yaos.filter((yao) => yao?.yuqiStrong === true).sort((a, b) => posOf(a?.pos) - posOf(b?.pos));
  if (yuqiYaos.length) lines.push(`余气强：${yuqiYaos.map((yao) => `第${yao.pos}爻${txt(yao.zhi)}`).join("、")}(月建余气助之)`);

  if (yueLiuShen.status === "valid") {
    lines.push(`月建六神（月令定局）：${YUE_LIUSHEN_NAMES.map(name => `${name}${yueLiuShen.map[name]}`).join("、")}`);
    [...yueLiuShen.rows].sort((a, b) => b.pos - a.pos).forEach(row => {
      lines.push(`第${row.pos}爻${row.zhi}：${row.hits.length ? row.hits.join("、") : "不临"}`);
    });
  }

  const extended = asArray<LiuYaoShenShaPerYao>(result.shenShaEx?.perYao)
    .filter(item => asArray(item?.shensha).length)
    .map(item => `第${posOf(item?.pos)}爻(${txt(item?.zhi)}):${asArray<string>(item?.shensha).join("·")}`);
  if (extended.length) lines.push(`扩展/月令神煞：${extended.join("　")}`);

  if (movingCount > 0 && relatedOn("bian")) pushRelatedGuaYao(lines, "之卦(变卦)", related?.bian);
  if (relatedOn("hu")) pushRelatedGuaYao(lines, "互卦", related?.hu);
  if (relatedOn("fu")) pushRelatedGuaYao(lines, "伏神卦(本宫首卦)", related?.fu);
  if (relatedOn("zong")) pushRelatedGuaYao(lines, "综卦", related?.zong);
  if (relatedOn("cuo")) pushRelatedGuaYao(lines, "错卦", related?.cuo);

  lines.push("");
  lines.push("[断卦结构]");
  const yongShen = result.yongShen;
  if (yongShen) {
    const primary = yongShen.located?.yong?.primary;
    lines.push(`· 用神：${txt(yongShen.label, NA)}（${txt(yongShen.yong, NA)}）${primary ? `取自 ${primary} 爻` : ""}`);
    if (yongShen.secondary && yongShen.located?.secondary) {
      lines.push(`· 次用神：${txt(yongShen.secondary)}（${txt(yongShen.located.secondary.primary, NA)} 爻）`);
    }
    if (yongShen.roles) {
      lines.push(`· 原神：${txt(yongShen.roles.yuan)}　忌神：${txt(yongShen.roles.ji)}　仇神：${txt(yongShen.roles.chou)}`);
    }
    if (yongShen.note) lines.push(`· 取用说明：${yongShen.note}`);
  } else {
    lines.push(`· 用神：${NA}`);
  }
  pushYingQiLines(lines, result.yingqi);

  lines.push("");
  pushReferenceJue(lines);
  lines.push("");
  if (duanJue.status === "off") lines.push("[断诀命中]", "断诀命中已关闭。");
  else pushDuanJueLines(lines, duanJue.value as unknown as LiuYaoDuanJueData);
  lines.push(...riYueSummaryLines(riYue.value));
  if (gufa.status === "valid") {
    lines.push("", "[古法进阶]", ...guFaSummaryLines(gufa.value));
  }
  lines.push("");
  pushDoctrineLines(lines, isRecord(input.doctrine) ? input.doctrine : null, settings);
  if (tianshi.status === "valid" && tianshi.value.houses.length) {
    const { houses, notImplemented } = tianshi.value;
    lines.push(`天时·古法分列(${houses.length} 家;各家自成体系、彼此有冲突,不可合成单一结论)`);
    let count = 0;
    houses.forEach(house => house.hits.slice(0, 3).forEach(hit => {
      if (count >= 12) return;
      lines.push(`天时·${house.source}：${hit.rule}(${hit.detail})`);
      count += 1;
    }));
    notImplemented.forEach(item => lines.push(`天时·未采:${item.source}(${item.why})`));
  }

  return lines;
}

/** 构建完整文本（`\n` 连接）；无真实结果返回空串。 */
export function buildLiuYaoSnapshotText(input: LiuYaoSnapshotCallInput): string {
  return buildLiuYaoSnapshotLines(input).join("\n");
}
