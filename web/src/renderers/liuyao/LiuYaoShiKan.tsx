import { MANGPAI_SHIKAN } from "../../platform/liuyao/liuyaoReference.js";
import { isLiuYaoCastConsistent, isLiuYaoCoreConsistent, readDuanJue } from "../../platform/liuyao/duanJueResult";
import { annotateShenSha } from "../../platform/liuyao/liuyaoShenSha.js";
import { isRecord, type LiuYaoAnalysis, type LiuYaoDuanJueData } from "./liuyaoTypes";

type ShiKan = { n: number; k: string; hint: string; hit: string };
type Props = { analysis: unknown; context?: unknown; settings?: unknown; cast?: unknown };

function currentShaMap(analysis: Record<string, unknown>, context: unknown): Record<string, string[]> | null {
  const settings = isRecord(analysis.settings) ? analysis.settings : null;
  const shenSha = isRecord(analysis.shenSha) ? analysis.shenSha : null;
  if (!isRecord(context) || !isRecord(settings?.shensha) || !isRecord(shenSha?.shaMap)) return null;
  try {
    const actual = shenSha.shaMap;
    const annotated = annotateShenSha(analysis.yaos, {
      dayGan: context.dayGan, dayZhi: context.dayZhi, yearGan: context.yearGan, yearZhi: context.yearZhi,
    }, { ...settings.shensha, guirenFa: settings.guirenFa }) as { shaMap: Record<string, string[]> };
    const expected = annotated.shaMap;
    const keys = Object.keys(expected);
    if (Object.keys(actual).length !== keys.length || !keys.every(key => {
      const actualList = actual[key];
      return Array.isArray(actualList) && actualList.length === expected[key].length &&
        Array.from(expected[key]).every((zhi, index) => index in actualList && actualList[index] === zhi);
    })) return null;
    return actual as Record<string, string[]>;
  } catch {
    return null;
  }
}

/** 十看诀使用本次装卦和断诀命中；外应与来人气色须由人观察。 */
export function LiuYaoShiKan({ analysis, context, settings, cast }: Props) {
  if (!isRecord(analysis) || !isLiuYaoCastConsistent(analysis, cast) || !isLiuYaoCoreConsistent(analysis, context)) {
    return <p role="status" aria-label="十看诀结果">十看诀暂无数据，或与当前卦盘不一致。</p>;
  }
  const typed = analysis as unknown as LiuYaoAnalysis;
  const yaos = typed.yaos ?? [];
  const db = typed.dongBian;
  const moves = db?.moves ?? [];
  const duanJue = readDuanJue(analysis, context, settings, cast);
  const dj = duanJue.status === "valid" ? (duanJue.value as unknown as LiuYaoDuanJueData) : null;
  const yong = typed.yongShen;
  const primary = yong?.located?.yong?.primary;
  const shenshaOn = typed.settings?.shensha?.on === true;
  const shaMap = shenshaOn ? currentShaMap(analysis, context) : null;
  const hits: Record<string, string[]> = {
    kong: yaos.filter(y => y.xunKong).map(y => `第${y.pos}爻${y.liuqin || ""}${y.voidKind || "空"}`),
    chong: dj ? [...dj.anDong.map((p) => `第${p}爻暗动`), ...dj.chongSan.map((p) => `第${p}爻日破`)] : [],
    wangshuai: [],
    dongbian: moves.filter(m => m.jinShen || m.tuiShen || m.huaMu || m.huaJue || m.huaKong)
      .map(m => `第${m.pos}爻${[m.jinShen && "进神", m.tuiShen && "退神", m.huaMu && "化墓", m.huaJue && "化绝", m.huaKong && "化空"].filter(Boolean).join("")}`),
    shensha: shaMap ? Object.keys(shaMap) : [],
    yongwei: primary ? [`用神在第${primary}爻`] : yong?.yong ? ["用神不上卦(看伏神)"] : [],
    fushen: yaos.filter(y => y.fushen).map(y => `第${y.pos}爻伏${y.fushen?.liuqin || ""}`),
    fanfuyin: [...(db?.guaFanYin ? ["卦反吟"] : []), ...(db?.guaFuYin ? ["卦伏吟"] : []),
      ...moves.filter(m => m.fanYin).map(m => `第${m.pos}爻反吟`),
      ...moves.filter(m => m.fuYin).map(m => `第${m.pos}爻伏吟`)],
    waiying: [], rongyi: [],
  };
  const soft: Record<string, string> = {
    wangshuai: "见装卦表旺衰列", waiying: "外象·程序不计", rongyi: "来人气色·程序不计",
  };
  if (duanJue.status === "off") soft.chong = "断诀命中已关闭";
  if (duanJue.status === "invalid") soft.chong = "断诀暂无数据或与本盘不一致";
  if (!shaMap && shenshaOn) soft.shensha = "基础神煞暂无数据或与本盘不一致";

  return <section className="xy-liuyao-opening xy-liuyao-shikan" aria-label="盲派十看诀次第">
    <strong>盲派 · 十看诀次第</strong>
    <details open={typed.settings?.school === "mangpai"}>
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
