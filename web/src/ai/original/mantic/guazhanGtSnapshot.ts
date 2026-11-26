/**
 * 六爻（guazhan）结构化真值侧车 —— 原版 `GuaZhanMain.js` [D1-sidecar] 的本仓端口。
 *
 * ## 原版写入点（逐行来源）
 * `astrostudyui/src/components/guazhan/GuaZhanMain.js:1600-1607`：
 * ```js
 * const _sgt = buildSnapshotAnalysis(state);
 * if(_sgt){
 *   saveModuleAISnapshot('guazhan-gt', JSON.stringify({ ok: 1 }), {
 *     structuredGT: { keyFactors: { env: _sgt.env || null, shiShen: _sgt.shiShen || null } },
 *   });
 * }
 * ```
 * `buildSnapshotAnalysis(state)`（`components/guazhan/liuyaoSnapshotEx.js:11`）的唯一真值源是
 * `analyzeLiuyao(nowGua, moving, ctx, settings)`；本仓对应 `computeLiuyaoCase(...).analysis`。
 *
 * ## 原版存储契约
 * - 键：`horosa.ai.snapshot.module.v1.guazhan-gt`（`utils/moduleAiSnapshot.js:9`）；
 * - 正文：哨兵 `{"ok":1}`（不是正文快照，原版备注「键在技法别名域外,绝不会被当正文挂载」）；
 * - 结构化真值：`record.meta.structuredGT`；原版读取端 `loadModuleStructuredGT('guazhan-gt')`
 *   （`moduleAiSnapshot.js:127-135`）只返回该对象，缺则回落文本解析；
 * - 原版 schema 注释（`moduleAiSnapshot.js:124-126`）：`structuredGT` 为
 *   `elements / timeline / patterns / keyFactors` 任意子集。原版 GuaZhanMain **实际只填**
 *   `keyFactors.env` 与 `keyFactors.shiShen`；本仓逐字保留这两个字段名与形状。
 *
 * ## 本仓实现取舍（不得造假）
 * - 原版只写 `keyFactors`；本仓另按同一 `structuredGT` schema 补 `elements/timeline/patterns`，
 *   每个字段都直接取自**同一次** `analysis`（卦名/六爻/动爻/世应/用神/断诀/应期/日月建/神煞/关联卦），
 *   不补默认值、不写示例、不做二次推演。这样面板与 TXT 导出可直接复用侧车真值。
 * - 完整性闸门：核心字段缺一即 `skipped`，**不写、不覆盖旧值**；设置关闭的块（六神/神煞/断诀/应期/
 *   世身）按引擎实际口径放行，并在 `patterns/elements` 中如实为 null。
 * - 同源校验：本卦线值/动爻/卦名必须与 `cast` 一致，否则视为「文本与侧车不同源」拒绝写入。
 * - 存储沿用本仓 `ai/techniqueSnapshots.ts`（内存 + localStorage）。写入失败不阻断排盘，
 *   但返回显式状态供面板展示；空/失败不覆盖旧记录。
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

/** 原版 GuaZhanMain 实际写入的两个字段（逐字同名同形）。 */
export interface GuazhanGtKeyFactors {
  env: GuazhanGtEnv | null;
  shiShen: GuazhanGtShiShen | null;
}

/**
 * 原版 `meta.structuredGT` 形状：四类任意子集。
 * `elements/timeline/patterns` 为本仓扩展，全部来自同一 analysis；`keyFactors` 与原版逐字对应。
 */
export interface GuazhanGtStructured {
  keyFactors: GuazhanGtKeyFactors;
  elements?: Record<string, unknown>;
  timeline?: Record<string, unknown>;
  patterns?: Record<string, unknown>;
}

export interface GuazhanGtInput {
  /** `computeLiuyaoCase(...).analysis`（原版 analyzeLiuyao 产物）。 */
  analysis: unknown;
  /** `computeLiuyaoCase(...).cast`，用于同源校验与 elements.cast。 */
  cast?: {
    mode?: unknown;
    lines?: unknown;
    moving?: unknown;
    guaName?: unknown;
  } | null;
  /** 面板设置；缺省时以 analysis.settings（引擎归一化后的实际设置）为准。 */
  settings?: Record<string, unknown> | null;
  /** 古法进阶启用时，须提供与分析同次产生的四柱和节气上下文。 */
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

function isRecord(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function numberOrNull(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function list(value: unknown): any[] {
  return Array.isArray(value) ? value : [];
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function localStore(): Storage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function compactYao(yao: any, gans: any[]): Record<string, unknown> {
  const pos = numberOrNull(yao?.pos);
  const fushen = isRecord(yao?.fushen)
    ? {
        liuqin: text(yao.fushen.liuqin),
        zhi: text(yao.fushen.zhi),
        wuxing: text(yao.fushen.wuxing),
      }
    : null;
  return {
    pos,
    yin: Boolean(yao?.yin),
    moving: Boolean(yao?.moving),
    gan: pos !== null ? text(gans[pos - 1]) : "",
    zhi: text(yao?.zhi),
    wuxing: text(yao?.wuxing),
    liuqin: text(yao?.liuqin),
    shiYing: text(yao?.shiYing) || null,
    wangShuai: text(yao?.wangShuai) || null,
    yuqiStrong: typeof yao?.yuqiStrong === "boolean" ? yao.yuqiStrong : null,
    changsheng: text(yao?.changsheng) || null,
    xunKong: Boolean(yao?.xunKong),
    yuePo: Boolean(yao?.yuePo),
    ruMu: Boolean(yao?.ruMu),
    fushen,
    sanCeng: list(yao?.sanCeng).map(text).filter(Boolean),
  };
}

function compactRiYueTag(tag: any): Record<string, unknown> | null {
  if (!isRecord(tag)) return null;
  return { t: text(tag.t), tone: text(tag.tone), why: text(tag.why) };
}

function compactRiYue(riYue: any): Record<string, unknown> | null {
  if (!isRecord(riYue)) return null;
  return {
    perYao: list(riYue.perYao).map((item) => ({
      pos: numberOrNull(item?.pos),
      gan: text(item?.gan),
      zhi: text(item?.zhi),
      wuxing: text(item?.wuxing),
      liuqin: text(item?.liuqin),
      day: { tags: list(item?.day?.tags).map(compactRiYueTag).filter(Boolean) },
      month: { tags: list(item?.month?.tags).map(compactRiYueTag).filter(Boolean) },
    })),
  };
}

function compactShenSha(shenSha: any): Record<string, unknown> | null {
  if (!isRecord(shenSha)) return null;
  return {
    perYao: list(shenSha.perYao).map((item) => ({
      pos: numberOrNull(item?.pos),
      zhi: text(item?.zhi),
      shensha: list(item?.shensha).map(text).filter(Boolean),
    })),
  };
}

function compactGuaRef(gua: any): Record<string, unknown> | null {
  if (!isRecord(gua)) return null;
  return { name: text(gua.name), index: numberOrNull(gua.index) };
}

function compactMove(move: any): Record<string, unknown> {
  return {
    pos: numberOrNull(move?.pos),
    ben: {
      zhi: text(move?.ben?.zhi),
      wuxing: text(move?.ben?.wuxing),
      liuqin: text(move?.ben?.liuqin),
    },
    bian: {
      zhi: text(move?.bian?.zhi),
      wuxing: text(move?.bian?.wuxing),
      liuqin: text(move?.bian?.liuqin),
    },
    jinShen: Boolean(move?.jinShen),
    tuiShen: Boolean(move?.tuiShen),
    fuYin: Boolean(move?.fuYin),
    fanYin: Boolean(move?.fanYin),
    huiTou: {
      sheng: Boolean(move?.huiTou?.sheng),
      ke: Boolean(move?.huiTou?.ke),
      chong: Boolean(move?.huiTou?.chong),
      he: Boolean(move?.huiTou?.he),
    },
    huaKong: Boolean(move?.huaKong),
    huaPo: Boolean(move?.huaPo),
    huaMu: Boolean(move?.huaMu),
    huaJue: Boolean(move?.huaJue),
    bianChangsheng: text(move?.bianChangsheng) || null,
  };
}

function compactDongBian(dongBian: any): Record<string, unknown> | null {
  if (!isRecord(dongBian)) return null;
  return {
    movingCount: numberOrNull(dongBian.movingCount),
    bianGua: compactGuaRef(dongBian.bianGua),
    guaFuYin: Boolean(dongBian.guaFuYin),
    guaFanYin: Boolean(dongBian.guaFanYin),
    moves: list(dongBian.moves).map(compactMove),
    blindEffects: list(dongBian.blindEffects).map((effect) => ({
      from: numberOrNull(effect?.from),
      to: numberOrNull(effect?.to),
      toLiuqin: text(effect?.toLiuqin) || null,
      rel: text(effect?.rel),
    })),
  };
}

function compactLocated(located: any): Record<string, unknown> | null {
  if (!isRecord(located)) return null;
  return {
    primary: located.primary == null ? null : numberOrNull(located.primary),
    candidates: list(located.candidates).map((candidate) => ({
      pos: numberOrNull(candidate?.pos),
      score: numberOrNull(candidate?.score),
    })),
  };
}

function compactYongShen(yongShen: any): Record<string, unknown> | null {
  if (!isRecord(yongShen)) return null;
  const located = isRecord(yongShen.located) ? yongShen.located : null;
  return {
    key: text(yongShen.key),
    label: text(yongShen.label),
    yong: text(yongShen.yong),
    secondary: text(yongShen.secondary) || null,
    note: text(yongShen.note) || null,
    manual: text(yongShen.manual) || null,
    roles: isRecord(yongShen.roles)
      ? {
          yuan: text(yongShen.roles.yuan),
          ji: text(yongShen.roles.ji),
          chou: text(yongShen.roles.chou),
        }
      : null,
    located: located
      ? {
          yong: compactLocated(located.yong),
          secondary: compactLocated(located.secondary),
          yuan: compactLocated(located.yuan),
          ji: compactLocated(located.ji),
          chou: compactLocated(located.chou),
        }
      : null,
  };
}

function compactRelatedGua(gua: any): Record<string, unknown> | null {
  if (!isRecord(gua)) return null;
  const gans = list(gua.gans);
  const palaceType = isRecord(gua.palaceType) ? gua.palaceType : null;
  return {
    name: text(gua.name),
    index: numberOrNull(gua.index),
    palaceType: palaceType
      ? {
          palace: text(palaceType.palace),
          type: text(palaceType.type),
          shi: numberOrNull(palaceType.shi),
          ying: numberOrNull(palaceType.ying),
        }
      : null,
    yaos: list(gua.yaos).map((yao) => compactYao(yao, gans)),
  };
}

function compactRelated(related: any): Record<string, unknown> | null {
  if (!isRecord(related)) return null;
  return {
    bian: compactRelatedGua(related.bian),
    hu: compactRelatedGua(related.hu),
    fu: compactRelatedGua(related.fu),
    zong: compactRelatedGua(related.zong),
    cuo: compactRelatedGua(related.cuo),
  };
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

  // 设置开关按引擎归一化后的实际口径放行；启用的块缺产出即视为字段不齐。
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
  // 六亲可能不上卦，世应在完整卦盘中必有；缺失或矛盾的定位数据不能视为完整结果。
  const yongAbsent = locatedYong?.primary === null && Array.isArray(locatedYong.candidates) && locatedYong.candidates.length === 0 &&
    ["父母", "兄弟", "子孙", "妻财", "官鬼"].includes(target) && text(locatedYong.target) === target &&
    yaos.every((yao) => ["父母", "兄弟", "子孙", "妻财", "官鬼"].includes(yao.liuqin)) &&
    !yaos.some((yao) => yao.liuqin === target);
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

  const guaOfAnalysis = gua as Record<string, any>;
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
    // 原版逐字字段（GuaZhanMain.js:1606）
    keyFactors: {
      env: envOut,
      shiShen,
    },
    // 本仓扩展：同一 analysis 真值，按 schema 的 elements/timeline/patterns 三类归档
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
        name: text(guaOfAnalysis.name),
        index: numberOrNull(guaOfAnalysis.index),
        zhouyiOrdinal: zhouyiOrdinal(guaOfAnalysis.value),
        palace: text((palaceType as Record<string, any>).palace),
        type: text((palaceType as Record<string, any>).type),
        shi,
        ying,
        kongPair: text(analysis.kongPair) || null,
        monthKong: text(analysis.monthKong) || null,
        guaShen,
        guaXing,
      },
      yaos: yaos.map((yao) => compactYao(yao, gans)),
      liuShen: liuShenList.length
        ? liuShenList.map((item) => ({
            pos: numberOrNull(item?.pos),
            liushen: text(item?.liushen),
          }))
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
    const parsed = JSON.parse(raw);
    if (parsed?.content === record.content && parsed?.createdAt === record.createdAt) {
      return { persisted: true };
    }
    return { persisted: false, reason: "localStorage 中仍是旧记录（本次写入未持久化）" };
  } catch (error) {
    return { persisted: false, reason: `localStorage 记录校验失败：${messageOf(error)}` };
  }
}

/**
 * 保存一次侧车：真实且字段齐全才写；空/缺字段不写、不覆盖旧值。
 * 返回显式状态（含持久化结果），供面板/导出展示。
 */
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

/** 读取侧车并校验 `meta.structuredGT.keyFactors.env`；失败态显式返回，不静默。 */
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
        : {
            tone: "bad",
            text: `已写入内存，但持久化失败：${outcome.reason || "未知原因"}（旧值未被覆盖）`,
          };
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
        : {
            tone: "bad",
            text: `已载入内存侧车，持久化不可用：${outcome.reason || "未知原因"}`,
          };
    case "missing":
      return { tone: "muted", text: `未取数：${outcome.reason}` };
    case "corrupt":
      return { tone: "bad", text: `加载失败：${outcome.reason}（未覆盖旧值）` };
    case "unavailable":
      return { tone: "bad", text: `加载失败：${outcome.reason}` };
  }
}

/** 侧车 keyFactors 的人读行（面板/导出复用；缺项如实写「未取数」）。 */
export function guazhanGtKeyFactorsLines(gt: GuazhanGtStructured | null | undefined): string[] {
  const keyFactors = gt && isRecord(gt.keyFactors) ? gt.keyFactors : null;
  const env = keyFactors && isRecord(keyFactors.env) ? keyFactors.env : null;
  if (!env) return ["结构化侧车 keyFactors：未取数"];
  const lines = [
    `环境：太岁${text(env.taiSui) || "—"}（岁破${text(env.suiPo) || "—"}） 月建${text(env.yueJian) || "—"}（月破${text(env.yuePo) || "—"}） 日建${text(env.riZhi) || "—"}（日破${text(env.riPo) || "—"}）`,
  ];
  const shiShen = keyFactors && isRecord(keyFactors.shiShen) ? keyFactors.shiShen : null;
  lines.push(
    shiShen
      ? `世身：第${numberOrNull(shiShen.pos) ?? "?"}爻 ${text(shiShen.zhi)}${text(shiShen.wuxing)}${text(shiShen.liuqin)}（${text(shiShen.mode)}）`
      : "世身：未启用（设置 shishen=off）或未取数",
  );
  return lines;
}
