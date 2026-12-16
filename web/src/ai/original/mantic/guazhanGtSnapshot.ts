/**
 * 六爻（guazhan）结构化真值侧车 —— 原版 `GuaZhanMain.js` [D1-sidecar] 的本仓端口。
 */
import {
  TECHNIQUE_SNAPSHOT_STORAGE_PREFIX,
  loadTechniqueSnapshot,
  saveTechniqueSnapshot,
  type TechniqueSnapshotRecord,
} from "../../techniqueSnapshots";
import { readYueLiuShen } from "../../../platform/liuyao/yueLiuShenResult";
import { readTianshi } from "../../../platform/liuyao/tianshiResult";
import { zhouyiOrdinal } from "../../../platform/liuyao/zhouyiOrdinal";
import { readGuFa } from "../../../platform/liuyao/gufaResult";
import { readRiYue } from "../../../platform/liuyao/riYueResult";
import { areLiuYaoRelatedConsistent, isLiuYaoCastConsistent, isLiuYaoCoreConsistent, readDuanJue } from "../../../platform/liuyao/duanJueResult";
import {
  isRecord,
  text,
  numberOrNull,
  list,
  messageOf,
  localStore,
  compactYao,
  compactRiYue,
  compactShenSha,
  compactDongBian,
  compactYongShen,
  compactRelated,
} from "./guazhanGtCompactors";

export const GUAZHAN_GT_MODULE = "guazhan-gt";
export const GUAZHAN_GT_STORAGE_KEY = `${TECHNIQUE_SNAPSHOT_STORAGE_PREFIX}${GUAZHAN_GT_MODULE}`;
/** 原版正文逐字：`JSON.stringify({ ok: 1 })`。 */
export const GUAZHAN_GT_CONTENT = JSON.stringify({ ok: 1 });

export interface GuazhanGtEnv {
  taiSui: string;
  suiPo: string;
  yueJian: string;
  yuePo: string;
  riZhi: string;
  riPo: string;
}

export interface GuazhanGtShiShen {
  mode: string;
  shiZhi: string;
  pos: number;
  zhi: string;
  wuxing: string;
  liuqin: string;
}

export interface GuazhanGtKeyFactors {
  env: GuazhanGtEnv | null;
  shiShen: GuazhanGtShiShen | null;
}

export interface GuazhanGtStructured {
  keyFactors: GuazhanGtKeyFactors;
  elements?: Record<string, unknown>;
  timeline?: Record<string, unknown>;
  patterns?: Record<string, unknown>;
}

export interface GuazhanGtInput {
  analysis: unknown;
  cast?: {
    mode?: unknown;
    lines?: unknown;
    moving?: unknown;
    guaName?: unknown;
  } | null;
  settings?: Record<string, unknown> | null;
  context?: unknown;
}

export type GuazhanGtBuildResult =
  | { ok: true; structuredGT: GuazhanGtStructured }
  | { ok: false; reason: string };

export type GuazhanGtSaveOutcome =
  | {
      status: "written";
      structuredGT: GuazhanGtStructured;
      record: TechniqueSnapshotRecord;
      persisted: boolean;
      reason?: string;
    }
  | { status: "skipped"; reason: string }
  | { status: "error"; reason: string };

export type GuazhanGtReadOutcome =
  | {
      status: "ready";
      structuredGT: GuazhanGtStructured;
      record: TechniqueSnapshotRecord;
      persisted: boolean;
      reason?: string;
    }
  | { status: "missing"; reason: string }
  | { status: "corrupt"; reason: string }
  | { status: "unavailable"; reason: string };

export interface GuazhanGtUiStatus {
  tone: "good" | "muted" | "bad";
  text: string;
}

function fail(reason: string): GuazhanGtBuildResult {
  return { ok: false, reason };
}

/**
 * 由一次真实 `analysis` 构建 `structuredGT`。
 * 只有核心字段齐全、且与 `cast` 同源时才返回 ok；任何缺项返回明确 reason（调用方不写）。
 */
export function buildGuazhanGt(input: GuazhanGtInput): GuazhanGtBuildResult {
  const analysis = input?.analysis;
  if (!isRecord(analysis)) return fail("未成盘：analysis 为空");

  const settings = isRecord(analysis.settings)
    ? analysis.settings
    : isRecord(input.settings)
      ? input.settings
      : {};

  const yueLiuShen = readYueLiuShen(analysis, settings);
  if (yueLiuShen.status === "invalid") return fail("月建六神未取数或与本盘不一致");
  const tianshi = readTianshi(analysis, settings);
  if (tianshi.status === "invalid") return fail("天时古法未取数或与本盘不一致");
  const gufa = readGuFa(analysis, input.context, settings);
  if (gufa.status === "invalid") return fail("古法进阶未取数或与本盘不一致");

  const gua = analysis.gua;
  if (!isRecord(gua) || !text(gua.name)) return fail("缺本卦卦名");
  const values = list(gua.value).map((value) => (Number(value) ? 1 : 0));
  if (values.length !== 6) return fail("本卦线值不足 6 爻");

  const cast = isRecord(input.cast) ? input.cast : null;
  const castLines = list(cast?.lines).map((value) => (Number(value) ? 1 : 0));
  if (castLines.length === 6 && castLines.join("") !== values.join("")) {
    return fail("本卦线值与起卦结果不一致（文本与侧车非同源）");
  }
  const castName = text(cast?.guaName);
  if (castName && castName !== text(gua.name)) {
    return fail("本卦卦名与起卦结果不一致（文本与侧车非同源）");
  }

  const yaos = list(analysis.yaos);
  if (
    yaos.length !== 6 ||
    yaos.some((yao) => !isRecord(yao) || numberOrNull(yao.pos) === null || !text(yao.zhi))
  ) {
    return fail("六爻装卦不足 6 爻或缺爻位/地支");
  }

  const palaceType = analysis.palaceType;
  const shi = isRecord(palaceType) ? numberOrNull(palaceType.shi) : null;
  const ying = isRecord(palaceType) ? numberOrNull(palaceType.ying) : null;
  if (!isRecord(palaceType) || shi === null || ying === null) return fail("世应未取数");

  const env = analysis.env;
  if (!isRecord(env)) return fail("三层环境未取数");
  const envOut: GuazhanGtEnv = {
    taiSui: text(env.taiSui),
    suiPo: text(env.suiPo),
    yueJian: text(env.yueJian),
    yuePo: text(env.yuePo),
    riZhi: text(env.riZhi),
    riPo: text(env.riPo),
  };
  if (!envOut.taiSui || !envOut.yueJian || !envOut.riZhi) {
    return fail("三层环境缺太岁/月建/日建");
  }

  const gans = list(analysis.gans);
  if (gans.length !== 6) return fail("逐爻纳甲天干未取数");

  const riYue = analysis.riYue;
  const riYuePerYao = isRecord(riYue) ? list(riYue.perYao) : [];
  if (riYuePerYao.length !== 6) return fail("日辰月建逐爻未取数");
  const verifiedRiYue = readRiYue(analysis, input.context);
  if (verifiedRiYue.status === "invalid") return fail("日辰月建未取数或与本盘不一致");

  const yongShen = analysis.yongShen;
  if (!isRecord(yongShen)) return fail("用神未取数");

  const dongBian = analysis.dongBian;
  const movingCount = isRecord(dongBian) ? numberOrNull(dongBian.movingCount) : null;
  if (!isRecord(dongBian) || movingCount === null) return fail("动变未取数");
  const castMoving = list(cast?.moving).map(Number).filter((n) => n >= 1 && n <= 6);
  if (castMoving.length !== movingCount) {
    return fail("动爻数与起卦结果不一致（文本与侧车非同源）");
  }
  if (!isLiuYaoCastConsistent(analysis, input.cast) || !isLiuYaoCoreConsistent(analysis, input.context)) {
    return fail("起卦、动变或用神与本盘不一致");
  }

  const related = isRecord(analysis.related) ? analysis.related : null;
  for (const [key, label] of [
    ["hu", "互卦"],
    ["zong", "综卦"],
    ["cuo", "错卦"],
    ["fu", "伏神卦"],
  ] as const) {
    const guaOfRelated = related?.[key];
    if (!isRecord(guaOfRelated) || !text(guaOfRelated.name)) return fail(`${label}未取数`);
    if (list(guaOfRelated.yaos).length !== 6) return fail(`${label}逐爻装卦不足 6 爻`);
  }
  if (!areLiuYaoRelatedConsistent(analysis, input.context)) return fail("关联卦与本盘不一致");
  if (movingCount > 0) {
    const bian = related?.bian;
    if (!isRecord(bian) || !text(bian.name)) return fail("之卦未取数");
    if (list(bian.yaos).length !== 6) return fail("之卦逐爻装卦不足 6 爻");
  }

  if (settings.sixGods !== false && list(analysis.liuShen).length !== 6) {
    return fail("六神已启用但引擎未产出 6 爻六神");
  }
  const shenshaOn = !isRecord(settings.shensha) || settings.shensha.on !== false;
  if (shenshaOn && (!isRecord(analysis.shenSha) || list(analysis.shenSha.perYao).length !== 6)) {
    return fail("神煞已启用但引擎未产出逐爻神煞");
  }
  if (isRecord(settings.shenshaEx) && settings.shenshaEx.on === true &&
    (!isRecord(analysis.shenShaEx) || list(analysis.shenShaEx.perYao).length !== 6)) {
    return fail("扩展神煞已启用但引擎未产出逐爻神煞");
  }
  const duanJue = readDuanJue(analysis, input.context, input.settings, input.cast);
  if (duanJue.status === "invalid") return fail("断诀未取数或与本盘不一致");
  const locatedYong = isRecord(yongShen.located) && isRecord(yongShen.located.yong) ? yongShen.located.yong : null;
  const target = text(yongShen.yong);
  const yongAbsent = locatedYong?.primary === null && Array.isArray(locatedYong.candidates) && locatedYong.candidates.length === 0 &&
    ["父母", "兄弟", "子孙", "妻财", "官鬼"].includes(target) && text(locatedYong.target) === target &&
    yaos.every((yao) => isRecord(yao) && ["父母", "兄弟", "子孙", "妻财", "官鬼"].includes(text(yao.liuqin))) &&
    !yaos.some((yao) => isRecord(yao) && text(yao.liuqin) === target);
  if (settings.yingqi !== false && !isRecord(analysis.yingqi) && !yongAbsent) {
    return fail("应期已启用但引擎未产出");
  }
  const shiShenMode = text(settings.shishen) || "off";
  if (shiShenMode !== "off" && !isRecord(analysis.shiShen)) {
    return fail("世身已启用但引擎未产出");
  }

  const shiShen = isRecord(analysis.shiShen)
    ? {
        mode: text(analysis.shiShen.mode) || shiShenMode,
        shiZhi: text(analysis.shiShen.shiZhi),
        pos: numberOrNull(analysis.shiShen.pos) ?? 0,
        zhi: text(analysis.shiShen.zhi),
        wuxing: text(analysis.shiShen.wuxing),
        liuqin: text(analysis.shiShen.liuqin),
      }
    : null;

  const guaShen = isRecord(analysis.guaShen)
    ? {
        body: text(analysis.guaShen.body),
        onChart: Boolean(analysis.guaShen.onChart),
        holders: list(analysis.guaShen.holders).map(Number),
      }
    : null;
  const guaXing = isRecord(analysis.guaXing)
    ? { ben: text(analysis.guaXing.ben) || null, bian: text(analysis.guaXing.bian) || null }
    : null;
  const liuShenList = list(analysis.liuShen);
  const heHuiList = list(analysis.heHui);
  const jianYaoList = list(analysis.jianYao);

  const structuredGT: GuazhanGtStructured = {
    keyFactors: { env: envOut, shiShen },
    elements: {
      cast: cast
        ? {
            mode: text(cast.mode),
            lines: castLines,
            moving: castMoving,
            guaName: castName || null,
          }
        : null,
      gua: {
        name: text(gua.name),
        index: numberOrNull(gua.index),
        zhouyiOrdinal: zhouyiOrdinal(gua.value),
        palace: text(palaceType.palace),
        type: text(palaceType.type),
        shi,
        ying,
        kongPair: text(analysis.kongPair) || null,
        monthKong: text(analysis.monthKong) || null,
        guaShen,
        guaXing,
      },
      yaos: yaos.map((yao) => compactYao(yao, gans)),
      liuShen: liuShenList.length
        ? liuShenList.map((rawItem) => {
            const item = isRecord(rawItem) ? rawItem : {};
            return { pos: numberOrNull(item.pos), liushen: text(item.liushen) };
          })
        : null,
      yueLiuShen: yueLiuShen.status === "valid" ? { map: yueLiuShen.map, perYao: yueLiuShen.perYao } : null,
      dongBian: compactDongBian(dongBian),
      yongShen: compactYongShen(yongShen),
      related: compactRelated(related),
      riYue: compactRiYue(riYue),
      nayinDay: verifiedRiYue.value.nayinDay,
      shenSha: compactShenSha(analysis.shenSha),
      shenShaEx: compactShenSha(analysis.shenShaEx),
    },
    timeline: {
      yingqi: isRecord(analysis.yingqi) ? analysis.yingqi : null,
    },
    patterns: {
      tianshi: tianshi.status === "valid" ? tianshi.value : null,
      gufa: gufa.status === "valid" ? gufa.value : null,
      duanJue: duanJue.status === "valid" ? duanJue.value : null,
      heHui: heHuiList.length ? heHuiList : null,
      shiYingRel: isRecord(analysis.shiYingRel) ? analysis.shiYingRel : null,
      guaBianDuan: isRecord(analysis.guaBianDuan) ? analysis.guaBianDuan : null,
      dongTai: isRecord(analysis.dongTai) ? analysis.dongTai : null,
      jianYao: jianYaoList.length ? jianYaoList : null,
    },
  };

  return { ok: true, structuredGT };
}

function verifyPersisted(record: TechniqueSnapshotRecord): { persisted: boolean; reason?: string } {
  const store = localStore();
  if (!store) return { persisted: false, reason: "当前环境无 localStorage" };
  try {
    const raw = store.getItem(GUAZHAN_GT_STORAGE_KEY);
    if (!raw) return { persisted: false, reason: "localStorage 无记录（可能被配额/隐私模式拒绝）" };
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (parsed?.content === record.content && parsed?.createdAt === record.createdAt) {
      return { persisted: true };
    }
    return { persisted: false, reason: "localStorage 中仍是旧记录（本次写入未持久化）" };
  } catch (error) {
    return { persisted: false, reason: `localStorage 记录校验失败：${messageOf(error)}` };
  }
}

export function saveGuazhanGtSnapshot(input: GuazhanGtInput): GuazhanGtSaveOutcome {
  const built = buildGuazhanGt(input);
  if (!built.ok) return { status: "skipped", reason: built.reason };
  try {
    const record = saveTechniqueSnapshot(GUAZHAN_GT_MODULE, GUAZHAN_GT_CONTENT, {
      structuredGT: built.structuredGT,
    });
    if (!record) return { status: "error", reason: "快照通道拒绝写入（内容为空）" };
    const persisted = verifyPersisted(record);
    return {
      status: "written",
      structuredGT: built.structuredGT,
      record,
      persisted: persisted.persisted,
      ...(persisted.reason ? { reason: persisted.reason } : {}),
    };
  } catch (error) {
    return { status: "error", reason: `写入异常：${messageOf(error)}` };
  }
}

export function readGuazhanGtSnapshot(): GuazhanGtReadOutcome {
  let record: TechniqueSnapshotRecord | null = null;
  try {
    record = loadTechniqueSnapshot(GUAZHAN_GT_MODULE);
  } catch {
    record = null;
  }

  if (record) {
    if (record.invalidated) return { status: "missing", reason: "当前盘未成盘，已保留上次侧车" };
    const meta = isRecord(record.meta) ? record.meta : null;
    const gt = meta && isRecord(meta.structuredGT) ? meta.structuredGT : null;
    if (!gt || !isRecord(gt.keyFactors) || !isRecord(gt.keyFactors.env)) {
      return { status: "corrupt", reason: "meta.structuredGT.keyFactors.env 缺失或形状不符" };
    }
    const persisted = verifyPersisted(record);
    return {
      status: "ready",
      structuredGT: gt as unknown as GuazhanGtStructured,
      record,
      persisted: persisted.persisted,
      ...(persisted.reason ? { reason: persisted.reason } : {}),
    };
  }

  const store = localStore();
  if (!store) return { status: "unavailable", reason: "当前环境无 localStorage" };
  try {
    const raw = store.getItem(GUAZHAN_GT_STORAGE_KEY);
    if (raw) return { status: "corrupt", reason: "localStorage 有记录但无法解析为有效侧车" };
    return { status: "missing", reason: "尚无 guazhan-gt 侧车" };
  } catch (error) {
    return { status: "unavailable", reason: `localStorage 读取失败：${messageOf(error)}` };
  }
}

export function describeGuazhanGtSave(outcome: GuazhanGtSaveOutcome): GuazhanGtUiStatus {
  switch (outcome.status) {
    case "written":
      return outcome.persisted
        ? { tone: "good", text: "已写入（键 guazhan-gt；keyFactors + elements/timeline/patterns）" }
        : { tone: "bad", text: `已写入内存，但持久化失败：${outcome.reason || "未知原因"}（旧值未被覆盖）` };
    case "skipped":
      return { tone: "muted", text: `未写入：${outcome.reason}` };
    case "error":
      return { tone: "bad", text: `写入失败：${outcome.reason}（旧值未被覆盖）` };
  }
}

export function describeGuazhanGtRead(outcome: GuazhanGtReadOutcome): GuazhanGtUiStatus {
  switch (outcome.status) {
    case "ready":
      return outcome.persisted
        ? { tone: "good", text: "已载入历史侧车" }
        : { tone: "bad", text: `已载入内存侧车，持久化不可用：${outcome.reason || "未知原因"}` };
    case "missing":
      return { tone: "muted", text: `暂无数据：${outcome.reason}` };
    case "corrupt":
      return { tone: "bad", text: `加载失败：${outcome.reason}（未覆盖旧值）` };
    case "unavailable":
      return { tone: "bad", text: `加载失败：${outcome.reason}` };
  }
}

export function guazhanGtKeyFactorsLines(gt: GuazhanGtStructured | null | undefined): string[] {
  const keyFactors = gt && isRecord(gt.keyFactors) ? gt.keyFactors : null;
  const env = keyFactors && isRecord(keyFactors.env) ? keyFactors.env : null;
  if (!env) return ["要点汇总：暂无数据"];
  const lines = [
    `环境：太岁${text(env.taiSui) || "—"}（岁破${text(env.suiPo) || "—"}） 月建${text(env.yueJian) || "—"}（月破${text(env.yuePo) || "—"}） 日建${text(env.riZhi) || "—"}（日破${text(env.riPo) || "—"}）`,
  ];
  const shiShen = keyFactors && isRecord(keyFactors.shiShen) ? keyFactors.shiShen : null;
  lines.push(
    shiShen
      ? `世身：第${numberOrNull(shiShen.pos) ?? "?"}爻 ${text(shiShen.zhi)}${text(shiShen.wuxing)}${text(shiShen.liuqin)}（${text(shiShen.mode)}）`
      : "世身：未启用或暂无数据",
  );
  return lines;
}
