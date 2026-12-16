import { readDuanJue } from "../../platform/liuyao/duanJueResult";
import type { LiuYaoDuanJueData } from "./liuyaoTypes";

/** 断诀卡片仅显示经同盘核对的引擎结果。 */
export function LiuYaoDuanJue({ analysis, context, settings, cast }: { analysis: unknown; context?: unknown; settings?: unknown; cast?: unknown }) {
  const result = readDuanJue(analysis, context, settings, cast);
  if (result.status === "off") return <p role="status">断诀命中已关闭。</p>;
  if (result.status === "invalid") return <p role="status" aria-label="断诀结果">断诀暂无数据，或与当前卦盘不一致。</p>;
  const dj = result.value as unknown as LiuYaoDuanJueData;
  const noHits = !dj.anDong.length && !dj.chongSan.length && !dj.jueSheng.length && !dj.heChong.length &&
    !dj.suiGuan && !dj.zhuGui && !dj.wuGui && !dj.mieMo && !dj.chengGang.length && !dj.xieQi.length;
  return <div className="xy-liuyao-stack">
    <strong>断诀：</strong>
    <section className="xy-liuyao-opening" aria-label="通例命中">
      <strong>通例命中</strong>
      {dj.anDong.length ? <div>暗动{dj.anDong.map((p) => `第${p}爻`).join("、")}（静而旺相被日冲，能生克他爻）</div> : null}
      {dj.chongSan.length ? <div>日破冲散{dj.chongSan.map((p) => `第${p}爻`).join("、")}</div> : null}
      {dj.jueSheng.map((j, i) => <div key={`j${i}`}>绝处逢生第{j.pos}爻{j.liuqin}，动爻{j.savers.join("/")}生之</div>)}
      {dj.heChong.map((j, i) => <div key={`h${i}`}>合处逢冲第{j.pos}爻{j.liuqin}被日{j.by}：{j.duan}</div>)}
      {dj.suiGuan ? <div>{dj.suiGuan.hits.map((h) => h.kind).join("·")} {dj.suiGuan.duan}</div> : null}
      {dj.zhuGui ? <div>助鬼伤身 {dj.zhuGui.duan}</div> : null}
      {dj.wuGui ? <div>无鬼无气 {dj.wuGui.duan}</div> : null}
      {dj.mieMo ? <div>四卦{dj.mieMo.kind}例 {dj.mieMo.duan}（{dj.mieMo.season}）</div> : null}
      {dj.chengGang.length ? <div>承刚{dj.chengGang.map((p) => `第${p}爻`).join("、")}（阴居阳下）</div> : null}
      {dj.xieQi.map((x, i) => <div key={`x${i}`}>泄气第{x.pos}爻{x.duan}</div>)}
      {noHits ? <div>本盘无通例命中。</div> : null}
    </section>
    {dj.suiJinFu.length ? <section className="xy-liuyao-opening" aria-label="碎金赋·动爻作用链（对用神）">
      <strong>碎金赋·动爻作用链（对用神）</strong>
      {dj.suiJinFu.map((ch, i) => <div key={i}><b>{ch.kind}</b> 第{ch.from}爻{ch.liuqin}
        {ch.notes.map((note, j) => <div key={j}>· {note}</div>)}</div>)}
    </section> : null}
    {dj.feiFu.length ? <section className="xy-liuyao-opening" aria-label="飞伏生克">
      <strong>飞伏生克</strong>
      {dj.feiFu.map((f, i) => <div key={i}>第{f.pos}爻 <b>{f.rel}</b> {f.duan}
        {f.usable ? ` ${f.usable.usable ? "伏神可用" : "伏神难出"}（${f.usable.reasons.join("·")}）` : ""}</div>)}
    </section> : null}
    {dj.jinSuoShi ? <section className="xy-liuyao-opening" aria-label="金锁八要素（世爻）">
      <strong>金锁八要素（世爻）</strong>
      <div>{dj.jinSuoShi.map((item) => <span key={item.k} style={{ marginRight: 8 }}>{item.k}{item.on ? "✓" : "—"}</span>)}</div>
      <div>德合刑冲克旺墓空：明其向背则休咎自分。</div>
    </section> : null}
    {dj.xinpaiShi ? <section className="xy-liuyao-opening" aria-label="新派旺衰量化（世 · 用神）">
      <strong>新派旺衰量化（世 · 用神）</strong>
      <div>世爻 综合 {dj.xinpaiShi.score}分 → {dj.xinpaiShi.grade}</div>
      <div>{dj.xinpaiShi.parts.join(" / ")}（{dj.xinpaiShi.note}）</div>
      {dj.xinpaiYong ? <div>用神{dj.xinpaiYongLiuqin} 综合 {dj.xinpaiYong.score}分 → {dj.xinpaiYong.grade}
        <div>{dj.xinpaiYong.parts.join(" / ")}</div></div> : <div>用神不上卦（无量化）</div>}
    </section> : null}
  </div>;
}
