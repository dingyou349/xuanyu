/**
 * 六爻 AI 文本快照（模块键 `sixyao`）—— 与 `guazhan-gt` 结构化侧车同源。
 *
 * 原版 `buildGuaSnapshotText(fields, st)`（GuaZhanMain.js:203）的入参是页面 GUI state
 * （`st.currentGua / st.yao / st.guaDesc / st.liuyaoSettings`），本仓没有该 state，
 * 也没有服务端 `/gua/desc`；本文件因此只做「同构改写」：用**同一份** `computeLiuyaoCase().analysis`
 * 按原版段序组装，补上此前缺失的：
 * - `[卦象]` 的互卦/错卦/综卦/伏神卦名；
 * - `[六爻与动爻]` 的之/互/伏/综/错五卦逐爻装卦（原版 `pushGuaYao`）；
 * - `[判语库·参考诀表]`（原版随包参考常量原文，非本盘结果）；
 * - `[断诀命中]`（同一 analysis.duanJue 的真实命中，缺项如实写「未取数」）。
 *
 * 严禁造假：本文件不生成任何示例卦、不补默认值；所有盘面/断诀/应期/神煞行都直接读 analysis。
 * 原版 `[卦辞与断语]` 依赖服务端 `/gua/desc`，本仓经文是异步随包资源（LiuYaoGuaCiPanel），
 * 本快照不预取、不伪造经文，故该段不做逐字声明。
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
import { buildAnalysisContext, liuyaoYearGanZhi } from "../../platform/liuyao/adapter";
import { LIUYAO_GENDER_LABELS, liuyaoGender } from "../../platform/liuyao/castFields";
import { guFaSummaryLines, readGuFa } from "../../platform/liuyao/gufaResult";
import { readRiYue, riYueSummaryLines } from "../../platform/liuyao/riYueResult";
import { isLiuYaoCastConsistent, isLiuYaoCoreConsistent, readDuanJue, sameLiuYaoTimeSources } from "../../platform/liuyao/duanJueResult";

const NA = "未取数";
const LIUQIN = ["父母", "兄弟", "子孙", "妻财", "官鬼"];
const LIUSHEN = ["青龙", "朱雀", "勾陈", "螣蛇", "白虎", "玄武"];
const POS_NAME = ["初", "二", "三", "四", "五", "上"];

export interface LiuYaoSnapshotInput {
  /** `computeLiuyaoCase(...).analysis`（原版 analyzeLiuyao 产物）。 */
  result?: any;
  /** `computeLiuyaoCase(...).cast`。 */
  cast?: any;
  /** `computeLiuyaoCase(...).nongli`。 */
  nongli?: any;
  /** 与本次分析一同产生的四柱、节气上下文。 */
  context?: unknown;
  /** 盘参数（date/time）。 */
  params?: any;
  /** 面板当前起卦方式（cast.mode 缺失时回退）。 */
  castMode?: string;
  /** 面板设置（askType 等）。 */
  settings?: any;
  /** 《断易天机》断语库（随包异步载入；未载入时如实写未取数）。 */
  doctrine?: any;
}

function list(value: unknown): any[] {
  return Array.isArray(value) ? value : [];
}

function txt(value: unknown, fallback = ""): string {
  if (value === undefined || value === null) return fallback;
  const text = String(value).trim();
  return text || fallback;
}

function posOf(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function movingText(cast: any): string {
  const moving = list(cast?.moving).map(Number).filter((n) => n >= 1 && n <= 6);
  return moving.length ? moving.join("、") : "静卦";
}

/** 关联卦名（互/错/综/伏神；之卦已在动爻行给出）。 */
function relatedNamesLine(related: any): string {
  const items: Array<[string, string]> = [
    ["hu", "互卦"],
    ["cuo", "错卦"],
    ["zong", "综卦"],
    ["fu", "伏神卦"],
  ];
  return items.map(([key, label]) => `${label}：${txt(related?.[key]?.name, NA)}`).join("；");
}

/** 原版 `pushGuaYao` 的同构行：关联卦逐爻装卦（初→上），六亲已按本卦宫由引擎算好。 */
function pushRelatedGuaYao(lines: string[], label: string, gua: any): void {
  const yaos = list(gua?.yaos);
  if (!gua || yaos.length !== 6) {
    lines.push(`${label}逐爻（初→上）：${NA}`);
    return;
  }
  const gans = list(gua.gans);
  lines.push(`${label}逐爻（初→上）：`);
  [...yaos]
    .sort((a, b) => posOf(a?.pos) - posOf(b?.pos))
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

/** 原版 `[判语库·参考诀表]`：随包参考常量原文，不是本盘结果字段。 */
export function pushReferenceJue(lines: string[], includeContextNote = true): void {
  lines.push("[判语库·参考诀表]");
  if (includeContextNote) lines.push("（随包原版参考常量原文；非本盘结果，仅作断法参考）");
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
  list(YAOWEI_XIANG).forEach((item) => {
    if (!item) return;
    lines.push(
      `${POS_NAME[posOf(item.pos) - 1] || item.pos}爻：${txt(item.body)}｜${txt(item.home)}｜${txt(item.person)}`,
    );
  });
  lines.push("◆ 常见占类断法纲要");
  list(ZHANLEI_GANGYAO).forEach((item) => {
    if (!item) return;
    lines.push(`${txt(item.name)}：用神${txt(item.yong)}；吉：${txt(item.ji)}；凶：${txt(item.xiong)}`);
  });
}

/** `[断诀命中]`：同一 analysis.duanJue；缺项逐条写「未取数」，不臆造。 */
function pushDuanJueLines(lines: string[], duanJue: any): void {
  lines.push("[断诀命中]");
  if (!duanJue) {
    lines.push(`${NA}（引擎未产出）`);
    return;
  }
  const anDong = list(duanJue.anDong).map((p) => `第${p}爻`);
  const chongSan = list(duanJue.chongSan).map((p) => `第${p}爻`);
  const chengGang = list(duanJue.chengGang).map((p) => `第${p}爻`);
  lines.push(`暗动：${anDong.length ? anDong.join("、") : "无"}`);
  lines.push(`日破冲散：${chongSan.length ? chongSan.join("、") : "无"}`);
  lines.push(`承刚：${chengGang.length ? chengGang.join("、") : "无"}`);

  const xieQi = list(duanJue.xieQi)
    .filter((item) => item)
    .map((item) => `第${item.pos}爻${txt(item.duan)}`);
  if (xieQi.length) lines.push(`泄气：${xieQi.join("；")}`);

  const jinSuo = list(duanJue.jinSuoShi).filter((item) => item);
  if (jinSuo.length) {
    const on = jinSuo.filter((item) => item.on).map((item) => txt(item.k));
    lines.push(`金锁八要素(世)：${on.length ? `命中 ${on.join("·")}` : "八项皆平"}`);
  }

  const jueSheng = list(duanJue.jueSheng)
    .filter((item) => item)
    .map((item) => `第${item.pos}爻${txt(item.liuqin)}（${list(item.savers).join("/") || NA}生）`);
  if (jueSheng.length) lines.push(`绝处逢生：${jueSheng.join("；")}`);

  const heChong = list(duanJue.heChong)
    .filter((item) => item)
    .map((item) => `第${item.pos}爻${txt(item.liuqin)}被日${txt(item.by)}`);
  if (heChong.length) lines.push(`合处逢冲：${heChong.join("；")}`);

  if (duanJue.suiGuan) {
    const hits = list(duanJue.suiGuan.hits)
      .filter((hit) => hit)
      .map((hit) => `${txt(hit.kind)}(第${hit.pos}爻)`)
      .join("、");
    lines.push(`随鬼入墓：${hits || NA}${duanJue.suiGuan.shaMu ? "·杀墓" : ""}`);
  }
  if (duanJue.zhuGui) lines.push(`助鬼伤身：${txt(duanJue.zhuGui.duan, NA)}`);
  if (duanJue.wuGui) lines.push("无鬼无气");
  if (duanJue.mieMo) lines.push(`四卦${txt(duanJue.mieMo.kind)}例(${txt(duanJue.mieMo.season)})`);

  const suiJinFu = list(duanJue.suiJinFu)
    .filter((item) => item)
    .map((item) => `${txt(item.kind)}(第${item.from}爻${txt(item.liuqin)})${list(item.notes).length ? `：${list(item.notes).join("；")}` : ""}`);
  if (suiJinFu.length) lines.push(`碎金赋：${suiJinFu.join("；")}`);

  const feiFu = list(duanJue.feiFu)
    .filter((item) => item)
    .map((item) => `第${item.pos}爻${txt(item.rel)} ${txt(item.duan)}${item.usable ? `，${item.usable.usable ? "伏可用" : "伏难出"}（${list(item.usable.reasons).join("·")}）` : ""}`);
  if (feiFu.length) lines.push(`飞伏：${feiFu.join("；")}`);

  if (duanJue.xinpaiShi) {
    lines.push(`新派量化(世)：${txt(duanJue.xinpaiShi.score)}分→${txt(duanJue.xinpaiShi.grade)}；${list(duanJue.xinpaiShi.parts).join(" / ")}；${txt(duanJue.xinpaiShi.note)}`);
  }
  if (duanJue.xinpaiYong) {
    lines.push(
      `新派量化(用神${txt(duanJue.xinpaiYongLiuqin)})：${txt(duanJue.xinpaiYong.score)}分→${txt(duanJue.xinpaiYong.grade)}；${list(duanJue.xinpaiYong.parts).join(" / ")}；${txt(duanJue.xinpaiYong.note)}`,
    );
  } else if (duanJue.xinpaiShi) {
    lines.push("用神不上卦（无量化）");
  }
}

function pushYingQiLines(lines: string[], yingqi: any): void {
  const rules = list(yingqi?.rules);
  const byAsk = list(yingqi?.byAsk);
  const all = [...rules, ...byAsk];
  if (!all.length) {
    lines.push(`· 应期：${NA}`);
    return;
  }
  all.forEach((rule) => {
    const targets = list(rule?.targets).join("、");
    const scope = txt(rule?.scope);
    const source = txt(rule?.source);
    const detail = [scope, source].filter(Boolean).join("·");
    lines.push(`· 应期：${txt(rule?.rule, NA)}${targets ? `（${targets}）` : ""}${detail ? ` [${detail}]` : ""}${rule?.hint ? ` ${txt(rule.hint)}` : ""}`);
  });
}

function pushDoctrineLines(lines: string[], doctrine: any, settings: any): void {
  lines.push("[占类断语]");
  if (!doctrine) {
    lines.push(`· 断易天机占类断语：${NA}（断语库载入中）`);
    return;
  }
  const summary = doctrineSummaryFor(settings?.askType, doctrine) as any[];
  const keys = Object.keys(doctrine);
  const total = keys.reduce((n, key) => n + list(doctrine[key]).length, 0);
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

/**
 * 构建 `sixyao` 文本快照行（不含换行）。
 * 返回空数组表示没有真实结果，调用方不得落库。
 */
export function buildLiuYaoSnapshotLines(input: LiuYaoSnapshotInput): string[] {
  const result = input?.result;
  if (!result || typeof result !== "object") return [];
  if (!isLiuYaoCastConsistent(result, input.cast) || !sameLiuYaoTimeSources(result, input.context, input.nongli)) return [];

  const ordinal = zhouyiOrdinal(result.gua?.value);
  const cast = input.cast || {};
  const nongli = input.nongli || {};
  const params = input.params || {};
  const settings = input.settings || {};
  const yaos = list(result.yaos);
  if (yaos.length !== 6) return [];
  const yueLiuShen = readYueLiuShen(result, settings);
  if (yueLiuShen.status === "invalid") return [];
  const tianshi = readTianshi(result, settings);
  if (tianshi.status === "invalid") return [];
  const context = input.context ?? (input.nongli ? buildAnalysisContext(input.nongli, result.settings || settings) : undefined);
  const riYue = readRiYue(result, context);
  if (riYue.status === "invalid" || !isLiuYaoCoreConsistent(result, context)) return [];
  const gufa = readGuFa(result, context, settings);
  if (gufa.status === "invalid") return [];
  const duanJue = readDuanJue(result, context, settings, input.cast);
  if (duanJue.status === "invalid") return [];

  // 原版 buildGuaSnapshotText 的「关联卦逐爻」受左栏 relatedCards 勾选控制（null=全显）。
  const configuredRelatedCards = settings.relatedCards !== undefined
    ? settings.relatedCards
    : result.settings?.relatedCards ?? null;
  const relatedOn = (key: string) => !configuredRelatedCards || configuredRelatedCards.includes(key);

  const liuShenByPos = new Map<number, any>(list(result.liuShen).map((item) => [posOf(item?.pos), item]));
  const shenShaByPos = new Map<number, string[]>(
    list(result.shenSha?.perYao).map((item) => [posOf(item?.pos), list(item?.shensha)]),
  );
  const related = result.related && typeof result.related === "object" ? result.related : {};
  const movingCount = Number(result.dongBian?.movingCount ?? list(cast.moving).length ?? 0);

  const pillars = [
    liuyaoYearGanZhi(nongli, settings.yearBoundary ?? result.settings?.yearBoundary),
    nongli.monthGanZi,
    nongli.dayGanZi,
    nongli.timeGanZi || nongli.time,
  ]
    .filter(Boolean)
    .join(" ");

  const lines: string[] = [];
  lines.push("[起盘信息]");
  lines.push(
    `起卦方式：${txt(cast.mode || input.castMode, NA)}；起课时间：${params.date ? `${params.date} ${params.time || ""}`.trim() : NA}`,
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
  const blindEffects = list(result.dongBian?.blindEffects);
  if (blindEffects.length) lines.push(`盲派作用：${blindEffects.map((effect) => `第${effect.from}爻→第${effect.to}爻(${effect.toLiuqin || ""})${effect.rel}`).join("、")}`);
  lines.push(`关联卦：${relatedNamesLine(related)}`);

  lines.push("");
  lines.push("[六爻与动爻]");
  [...yaos]
    .sort((a, b) => posOf(a?.pos) - posOf(b?.pos))
    .forEach((yao) => {
      const pos = posOf(yao?.pos);
      const liushen = liuShenByPos.get(pos);
      const gan = (list(result.gans) || [])[pos - 1];
      const fu = yao?.fushen || list(result.fushenAll).find((item) => posOf(item?.pos) === pos);
      const fushen = fu ? ` 伏神${txt(fu.liuqin)}${txt(fu.zhi)}` : "";
      const shensha = (shenShaByPos.get(pos) || []).slice(0, 4);
      lines.push(
        `· ${pos}爻 ${yao?.yin ? "阴" : "阳"}${yao?.moving ? "（动）" : ""}：${gan || ""}${txt(yao?.zhi)}${yao?.wuxing ? `（${yao.wuxing}）` : ""}${yao?.liuqin ? ` ${yao.liuqin}` : ""}${yao?.shiYing ? ` 【${yao.shiYing}】` : ""} 旺衰${txt(yao?.wangShuai, NA)}${liushen?.liushen ? ` 六神${liushen.liushen}` : ""}${fushen}${shensha.length ? ` 神煞${shensha.join("、")}` : ""}`,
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

  const extended = list(result.shenShaEx?.perYao)
    .filter(item => list(item?.shensha).length)
    .map(item => `第${posOf(item?.pos)}爻(${txt(item?.zhi)}):${list(item?.shensha).join("·")}`);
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
    lines.push(
      `· 用神：${txt(yongShen.label, NA)}（${txt(yongShen.yong, NA)}）${primary ? `取自 ${primary} 爻` : ""}`,
    );
    if (yongShen.secondary && yongShen.located?.secondary) {
      lines.push(`· 次用神：${txt(yongShen.secondary)}（${txt(yongShen.located.secondary.primary, NA)} 爻）`);
    }
    if (yongShen.roles) {
      lines.push(
        `· 原神：${txt(yongShen.roles.yuan)}　忌神：${txt(yongShen.roles.ji)}　仇神：${txt(yongShen.roles.chou)}`,
      );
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
  else pushDuanJueLines(lines, duanJue.value);
  lines.push(...riYueSummaryLines(riYue.value));
  if (gufa.status === "valid") {
    lines.push("", "[古法进阶]", ...guFaSummaryLines(gufa.value));
  }
  lines.push("");
  pushDoctrineLines(lines, input.doctrine, settings);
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
export function buildLiuYaoSnapshotText(input: LiuYaoSnapshotInput): string {
  return buildLiuYaoSnapshotLines(input).join("\n");
}
