import { MANGPAI_SHIKAN } from "../../platform/liuyao/liuyaoReference.js";
import { isLiuYaoCastConsistent, isLiuYaoCoreConsistent, readDuanJue } from "../../platform/liuyao/duanJueResult";
import { annotateShenSha } from "../../platform/liuyao/liuyaoShenSha.js";

type ShiKan = { n: number; k: string; hint: string; hit: string };
type Props = { analysis: any; context?: unknown; settings?: unknown; cast?: unknown };
const record = (value: unknown): value is Record<string, any> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));

function currentShaMap(analysis: Record<string, any>, context: unknown): Record<string, string[]> | null {
  if (!record(context) || !record(analysis.settings?.shensha) || !record(analysis.shenSha?.shaMap)) return null;
  try {
    const actual = analysis.shenSha.shaMap;
    const expected = annotateShenSha(analysis.yaos, {
      dayGan: context.dayGan, dayZhi: context.dayZhi, yearGan: context.yearGan, yearZhi: context.yearZhi,
    }, { ...analysis.settings.shensha, guirenFa: analysis.settings.guirenFa }).shaMap;
    const keys = Object.keys(expected);
    if (Object.keys(actual).length !== keys.length || !keys.every(key =>
      Array.isArray(actual[key]) && actual[key].length === expected[key].length &&
      Array.from(expected[key]).every((zhi, index) => index in actual[key] && actual[key][index] === zhi))) return null;
    return actual;
  } catch {
    return null;
  }
}

/** 十看诀使用本次装卦和断诀命中；外应与来人气色须由人观察。 */
export function LiuYaoShiKan({ analysis, context, settings, cast }: Props) {
  if (!isLiuYaoCastConsistent(analysis, cast) || !isLiuYaoCoreConsistent(analysis, context)) {
    return <p role="status" aria-label="十看诀结果">十看诀未取数或与本盘不一致。</p>;
  }
  const yaos = analysis.yaos as any[];
  const db = analysis.dongBian;
  const moves = db.moves as any[];
  const duanJue = readDuanJue(analysis, context, settings, cast);
  const dj = duanJue.status === "valid" ? duanJue.value : null;
  const yong = analysis.yongShen;
  const primary = yong?.located?.yong?.primary;
  const shenshaOn = analysis.settings?.shensha?.on === true;
  const shaMap = shenshaOn ? currentShaMap(analysis, context) : null;
  const hits: Record<string, string[]> = {
    kong: yaos.filter(y => y.xunKong).map(y => `第${y.pos}爻${y.liuqin}${y.voidKind || "空"}`),
    chong: dj ? [...dj.anDong.map((p: number) => `第${p}爻暗动`), ...dj.chongSan.map((p: number) => `第${p}爻日破`)] : [],
    wangshuai: [],
    dongbian: moves.filter(m => m.jinShen || m.tuiShen || m.huaMu || m.huaJue || m.huaKong)
      .map(m => `第${m.pos}爻${[m.jinShen && "进神", m.tuiShen && "退神", m.huaMu && "化墓", m.huaJue && "化绝", m.huaKong && "化空"].filter(Boolean).join("")}`),
    shensha: shaMap ? Object.keys(shaMap) : [],
    yongwei: primary ? [`用神在第${primary}爻`] : yong?.yong ? ["用神不上卦(看伏神)"] : [],
    fushen: yaos.filter(y => y.fushen).map(y => `第${y.pos}爻伏${y.fushen.liuqin || ""}`),
    fanfuyin: [...(db.guaFanYin ? ["卦反吟"] : []), ...(db.guaFuYin ? ["卦伏吟"] : []),
      ...moves.filter(m => m.fanYin).map(m => `第${m.pos}爻反吟`),
      ...moves.filter(m => m.fuYin).map(m => `第${m.pos}爻伏吟`)],
    waiying: [], rongyi: [],
  };
  const soft: Record<string, string> = {
    wangshuai: "见装卦表旺衰列", waiying: "外象·程序不计", rongyi: "来人气色·程序不计",
  };
  if (duanJue.status === "off") soft.chong = "断诀命中已关闭";
  if (duanJue.status === "invalid") soft.chong = "断诀未取数或与本盘不一致";
  if (!shaMap && shenshaOn) soft.shensha = "基础神煞未取数或与本盘不一致";

  return <section className="xy-liuyao-opening xy-liuyao-shikan" aria-label="盲派十看诀次第">
    <strong>盲派 · 十看诀次第</strong>
    <details open={analysis.settings?.school === "mangpai"}>
      <summary>断卦次第（一看空 → 十观容）</summary>
      <ol>
        {(MANGPAI_SHIKAN as ShiKan[]).map(item => <li key={item.n} aria-label={item.k}>
          <div><b>{item.n}. {item.k}</b> <span>{item.hint}</span></div>
          <div className="xy-liuyao-shikan-hits">{hits[item.hit]?.length
            ? hits[item.hit].map((hit, i) => <span key={`${hit}-${i}`}>{hit}</span>)
            : <span className="xy-liuyao-shikan-empty">{soft[item.hit] || "本盘无"}</span>}</div>
        </li>)}
      </ol>
    </details>
  </section>;
}
