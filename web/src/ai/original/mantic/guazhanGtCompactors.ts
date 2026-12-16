/**
 * 六爻（guazhan）结构化真值侧车的字段压缩与校验工具（拆自 guazhanGtSnapshot.ts）。
 */
export type UnknownRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function text(value: unknown): string {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

export function numberOrNull(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function localStore(): Storage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function compactYao(rawYao: unknown, gans: unknown[]): Record<string, unknown> {
  const yao = isRecord(rawYao) ? rawYao : {};
  const pos = numberOrNull(yao.pos);
  const fushen = isRecord(yao.fushen)
    ? {
        liuqin: text(yao.fushen.liuqin),
        zhi: text(yao.fushen.zhi),
        wuxing: text(yao.fushen.wuxing),
      }
    : null;
  return {
    pos,
    yin: Boolean(yao.yin),
    moving: Boolean(yao.moving),
    gan: pos !== null ? text(gans[pos - 1]) : "",
    zhi: text(yao.zhi),
    wuxing: text(yao.wuxing),
    liuqin: text(yao.liuqin),
    shiYing: text(yao.shiYing) || null,
    wangShuai: text(yao.wangShuai) || null,
    yuqiStrong: typeof yao.yuqiStrong === "boolean" ? yao.yuqiStrong : null,
    changsheng: text(yao.changsheng) || null,
    xunKong: Boolean(yao.xunKong),
    yuePo: Boolean(yao.yuePo),
    ruMu: Boolean(yao.ruMu),
    fushen,
    sanCeng: list(yao.sanCeng).map(text).filter(Boolean),
  };
}

function compactRiYueTag(tag: unknown): Record<string, unknown> | null {
  if (!isRecord(tag)) return null;
  return { t: text(tag.t), tone: text(tag.tone), why: text(tag.why) };
}

export function compactRiYue(riYue: unknown): Record<string, unknown> | null {
  if (!isRecord(riYue)) return null;
  return {
    perYao: list(riYue.perYao).map((rawItem) => {
      const item = isRecord(rawItem) ? rawItem : {};
      const day = isRecord(item.day) ? item.day : {};
      const month = isRecord(item.month) ? item.month : {};
      return {
        pos: numberOrNull(item.pos),
        gan: text(item.gan),
        zhi: text(item.zhi),
        wuxing: text(item.wuxing),
        liuqin: text(item.liuqin),
        day: { tags: list(day.tags).map(compactRiYueTag).filter(Boolean) },
        month: { tags: list(month.tags).map(compactRiYueTag).filter(Boolean) },
      };
    }),
  };
}

export function compactShenSha(shenSha: unknown): Record<string, unknown> | null {
  if (!isRecord(shenSha)) return null;
  return {
    perYao: list(shenSha.perYao).map((rawItem) => {
      const item = isRecord(rawItem) ? rawItem : {};
      return {
        pos: numberOrNull(item.pos),
        zhi: text(item.zhi),
        shensha: list(item.shensha).map(text).filter(Boolean),
      };
    }),
  };
}

function compactGuaRef(gua: unknown): Record<string, unknown> | null {
  if (!isRecord(gua)) return null;
  return { name: text(gua.name), index: numberOrNull(gua.index) };
}

function compactMove(rawMove: unknown): Record<string, unknown> {
  const move = isRecord(rawMove) ? rawMove : {};
  const ben = isRecord(move.ben) ? move.ben : {};
  const bian = isRecord(move.bian) ? move.bian : {};
  const huiTou = isRecord(move.huiTou) ? move.huiTou : {};
  return {
    pos: numberOrNull(move.pos),
    ben: {
      zhi: text(ben.zhi),
      wuxing: text(ben.wuxing),
      liuqin: text(ben.liuqin),
    },
    bian: {
      zhi: text(bian.zhi),
      wuxing: text(bian.wuxing),
      liuqin: text(bian.liuqin),
    },
    jinShen: Boolean(move.jinShen),
    tuiShen: Boolean(move.tuiShen),
    fuYin: Boolean(move.fuYin),
    fanYin: Boolean(move.fanYin),
    huiTou: {
      sheng: Boolean(huiTou.sheng),
      ke: Boolean(huiTou.ke),
      chong: Boolean(huiTou.chong),
      he: Boolean(huiTou.he),
    },
    huaKong: Boolean(move.huaKong),
    huaPo: Boolean(move.huaPo),
    huaMu: Boolean(move.huaMu),
    huaJue: Boolean(move.huaJue),
    bianChangsheng: text(move.bianChangsheng) || null,
  };
}

export function compactDongBian(dongBian: unknown): Record<string, unknown> | null {
  if (!isRecord(dongBian)) return null;
  return {
    movingCount: numberOrNull(dongBian.movingCount),
    bianGua: compactGuaRef(dongBian.bianGua),
    guaFuYin: Boolean(dongBian.guaFuYin),
    guaFanYin: Boolean(dongBian.guaFanYin),
    moves: list(dongBian.moves).map(compactMove),
    blindEffects: list(dongBian.blindEffects).map((rawEffect) => {
      const effect = isRecord(rawEffect) ? rawEffect : {};
      return {
        from: numberOrNull(effect.from),
        to: numberOrNull(effect.to),
        toLiuqin: text(effect.toLiuqin) || null,
        rel: text(effect.rel),
      };
    }),
  };
}

function compactLocated(located: unknown): Record<string, unknown> | null {
  if (!isRecord(located)) return null;
  return {
    primary: located.primary == null ? null : numberOrNull(located.primary),
    candidates: list(located.candidates).map((rawCandidate) => {
      const candidate = isRecord(rawCandidate) ? rawCandidate : {};
      return {
        pos: numberOrNull(candidate.pos),
        score: numberOrNull(candidate.score),
      };
    }),
  };
}

export function compactYongShen(yongShen: unknown): Record<string, unknown> | null {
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

function compactRelatedGua(gua: unknown): Record<string, unknown> | null {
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

export function compactRelated(related: unknown): Record<string, unknown> | null {
  if (!isRecord(related)) return null;
  return {
    bian: compactRelatedGua(related.bian),
    hu: compactRelatedGua(related.hu),
    fu: compactRelatedGua(related.fu),
    zong: compactRelatedGua(related.zong),
    cuo: compactRelatedGua(related.cuo),
  };
}
