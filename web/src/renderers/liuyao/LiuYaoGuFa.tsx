import { readGuFa } from "../../platform/liuyao/gufaResult";
import type { LiuYaoGuFaData } from "./liuyaoTypes";

/** 七项古法卡片均读取本盘实算结果；缺失与不一致时不拼造内容。 */
export function LiuYaoGuFa({ analysis, context, settings }: { analysis: unknown; context: unknown; settings?: unknown }) {
  const result = readGuFa(analysis, context, settings);
  if (result.status === "off") return null;
  if (result.status === "invalid") return <p role="status" aria-label="古法进阶结果">古法进阶暂无数据，或与当前卦盘不一致。</p>;
  const gf = result.value as unknown as LiuYaoGuFaData;
  return (
    <section aria-label="古法进阶" className="xy-liuyao-stack">
      {gf.shengJiang ? <div className="xy-liuyao-opening">
        <strong>升降（{gf.shengJiang.zhongqi}）</strong>
        <div>{gf.shengJiang.upYao.name} 第{gf.shengJiang.upYao.pos}爻（{gf.shengJiang.upYao.zhi}）{gf.shengJiang.upMatch ? "·得度" : "·阴阳反度（主退损）"}</div>
        <div>{gf.shengJiang.downYao.name} 第{gf.shengJiang.downYao.pos}爻（{gf.shengJiang.downYao.zhi}）</div>
        {gf.shengJiang.keSheng ? <div>动爻（第{gf.shengJiang.keSheng.fromPos}爻）克升爻，应{gf.shengJiang.keSheng.atZhi}月凶。</div> : null}
      </div> : null}
      {gf.sixteenPos ? <div className="xy-liuyao-opening">
        <strong>京房十六变</strong>
        <div>本卦在本宫十六变序中为第 {gf.sixteenPos.step} 变·{gf.sixteenPos.vname}{gf.sixteenPos.duan ? `（${gf.sixteenPos.duan}）` : ""}</div>
        <div>{gf.sixteen.map((sq) => `${sq.step}${sq.vname}·${sq.name}`).join(" → ")}</div>
      </div> : null}
      {gf.guaSheng?.hits.length ? <div className="xy-liuyao-opening">
        <strong>卦生（月卦身所生之爻）</strong>
        <div>卦身{gf.guaSheng.body}（{gf.guaSheng.bodyWx}）生{gf.guaSheng.target} → {gf.guaSheng.hits.map((h) => `第${h.pos}爻${h.liuqin}${h.liushen ? `（${h.liushen}）` : ""}`).join("、")}</div>
      </div> : null}
      {gf.zhiFu ? <div className="xy-liuyao-opening">
        <strong>直符四建</strong>
        {gf.zhiFu.perFu.map((f) => <div key={f.name}>{f.jian}{f.name}（{f.zhi}{f.wuxing}） {f.yaoPos.length ? `临第${f.yaoPos.join("/")}爻` : "不上卦"}</div>)}
        {gf.zhiFu.noneOn ? <div>四直皆不上卦：所为先聚后相抛。</div> : null}
      </div> : null}
      {gf.sanXian ? <div className="xy-liuyao-opening">
        <strong>三限荣枯（前后各十五年）</strong>
        {gf.sanXian.seg.map((sg) => <div key={sg.pos}>{sg.side}·第{sg.pos}爻 {sg.zhi}{sg.wuxing}{sg.liuqin} 管 {sg.years} 年{sg.moving ? "·动" : ""}</div>)}
        {gf.sanXian.bianSeg ? <div>之卦：{gf.sanXian.bianSeg.map((b) => `${b.pos}爻${b.zhi}（${b.zhu}）`).join("、")}</div> : null}
        <div>流年（{gf.sanXian.shiYang ? "阳世顺行" : "阴世逆行"}）：{gf.sanXian.liuNian.map((n) => `${n.year}年${n.zhi}`).join("、")}…</div>
      </div> : null}
      {gf.baJie ? <div className="xy-liuyao-opening">
        <strong>八节卦气（{gf.baJie.jie}）</strong>
        <div>{Object.keys(gf.baJie.map).map(key => `${key}${gf.baJie?.map[key] ?? ""}`).join("　")}</div>
        {gf.baJie.neiTai ? <div>内卦气：{gf.baJie.neiTai.state || "—"}{gf.baJie.neiTai.isTai ? "（内胎之象）" : ""}</div> : null}
      </div> : null}
      {gf.pastFuture ? <div className="xy-liuyao-opening">
        <strong>过去未来（以卦身为界）</strong>
        <div>{gf.pastFuture.perYao.map((p) => `${p.pos}爻${p.phase}`).join("、")}</div>
      </div> : null}
    </section>
  );
}
