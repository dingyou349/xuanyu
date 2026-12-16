import { Table as SharedTable, TableCell as Td } from "@/components/ui/table";
import { Card as SharedCard, CardContent } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import type { ReactNode } from "react";
import {
  BRANCHES, ZODIAC, daoLabel, YIZHANGJING_DATA,
  type YiZhangJingModel,
} from "../../platform/yizhangjing";
import {
  gradeClass,
  type YiZhangJingClashHit, type YiZhangJingDaoRow, type YiZhangJingDataMap,
  type YiZhangJingHarmText, type YiZhangJingPairHit, type YiZhangJingPillarQuickHit,
  type YiZhangJingPillarWuxingRow, type YiZhangJingPosQuickItem,
  type YiZhangJingRepeatRow, type YiZhangJingSishiRow,
} from "./yizhangjingTypes";

const DATA = YIZHANGJING_DATA as YiZhangJingDataMap;

export function YzjCard({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <SharedCard as="section" size="sm" className="min-w-0 gap-0 py-0 wrap-anywhere">
      <SectionHeader title={title} titleAs="h3" />
      <CardContent className="yizhangjing-info-section">{children}</CardContent>
    </SharedCard>
  );
}

export function YzjKv({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <KeyValueRow label={label} value={children} />;
}

export function YzjEmpty({ message }: { message: string }) {
  return (
    <div className="p-4 text-sm leading-relaxed text-xy-text-secondary">
      <div className="font-semibold text-xy-gold">暂无数据</div>
      <div>{message}</div>
    </div>
  );
}

export function renderYiZhangJingOverview(m: YiZhangJingModel) {
  const c = m.chart;
  const raw = m.input.lunarMonth || c.input.month;
  const core = `${m.input.leap ? "闰" : ""}${raw}月${c.input.day}日`;
  const pai = c.input.month !== raw
    ? `（${`${m.input.monthNote || ""}`.includes("节气") ? "节气" : "闰月"}排作${c.input.month}月）`
    : "";
  const pillarStarData = (star: string) => DATA.data?.[star] || {};
  const sishiRows = (m.sishi?.rows || []) as YiZhangJingSishiRow[];
  const daoRows = (m.daoRows || []) as YiZhangJingDaoRow[];
  const posQuick = (m.posQuick || []) as YiZhangJingPosQuickItem[];

  return (
    <div className="grid min-w-0 gap-2">
      <YzjCard title="命宫 · 格局速览">
        <YzjKv label="命宫"><span className="yizhangjing-inspector-star">{c.mingBranch}·{c.mingStar}</span></YzjKv>
        <YzjKv label="四宫等第">{c.fourPalaceRank}</YzjKv>
        <YzjKv label="命格">{c.mingGe}</YzjKv>
        <YzjKv label="九品定格">{(m.ninePinExact && m.ninePinExact.grade) || c.nineGrade}</YzjKv>
      </YzjCard>
      <YzjCard title="起盘信息">
        <YzjKv label="性别 / 生年支">{c.input.gender} / {c.input.yearBranch}（{ZODIAC[BRANCHES.indexOf(c.input.yearBranch)]}）</YzjKv>
        <YzjKv label="农历">{core} {c.input.hourBranch}时{pai}</YzjKv>
        <YzjKv label="阴阳 / 顺逆">{c.yinyang}年 / {c.dirText}</YzjKv>
        <YzjKv label="命宫定法">{c.opts.mgMethod === "shuZhiMao" ? "数至卯" : "时上起命"}</YzjKv>
      </YzjCard>
      {m.sishi && m.sishi.rows ? (
        <YzjCard title={`四世权重（加权分 ${m.sishi.score}）`}>
          <SharedTable density="compact" wrap aria-label="四世权重">
            <thead><tr><th>世</th><th>柱·星</th><th>权重</th><th>品级</th></tr></thead>
            <tbody>
              {sishiRows.map((r, i) => (
                <tr key={i}>
                  <th scope="row">{String(r.shi).split("·")[0]}</th>
                  <Td>{r.pillar}·{r.star}</Td>
                  <Td>{r.weight}%</Td>
                  <Td><span className={gradeClass(r.grade)}>{r.grade}</span></Td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        </YzjCard>
      ) : null}
      {daoRows.length ? (
        <YzjCard title="六道分布">
          {daoRows.map((d, i) => (
            <div key={i}>
              <YzjKv label={`${daoLabel(d.dao, m.daoTerm)}×${d.count}`}>{d.traits}</YzjKv>
              {(d.prevLife || []).length ? <p className="yizhangjing-info-note">前世：{(d.prevLife || []).join("；")}</p> : null}
            </div>
          ))}
        </YzjCard>
      ) : null}
      {m.pillars.map((p, i) => {
        const jy = pillarStarData(p.star).jingyue || "";
        const pq = posQuick[i]?.text || "";
        return (
          <YzjCard key={i} title={`${["年柱(祖上)", "月柱(父母/兄弟/事业)", "日柱(夫妻)", "时柱(子女/自身·主星)"][i]}：${p.star}（${p.dao}·${p.grade}）`}>
            <p><b>该柱：</b>{p.text || "—"}</p>
            {jy ? <p><b>经曰：</b>{jy}</p> : null}
            {pq ? <p><b>位置速断：</b>{pq}</p> : null}
            <p><b>象义：</b>{p.xiangyi || "—"}</p>
            <p className="yizhangjing-info-note"><b>星性：</b>{p.xingxing || "—"}</p>
          </YzjCard>
        );
      })}
    </div>
  );
}

function renderChongfan(m: YiZhangJingModel) {
  const repeats = (m.repeats || []) as YiZhangJingRepeatRow[];
  if (!repeats.length) {
    return (
      <YzjCard title="重犯（伏吟）">
        <p className="yizhangjing-info-note">四柱无重犯（四星各异）。</p>
      </YzjCard>
    );
  }
  return (
    <div className="grid min-w-0 gap-2">
      <h3 className="px-1 text-sm font-semibold">重犯（伏吟）</h3>
      {repeats.map((r, i) => (
        <YzjCard key={i} title={`${r.star} ×${r.count}（${r.count}犯）`}>
          <p><b>详解：</b>{r.detail || "—"}</p>
          <YzjKv label="速断·常见组"><span className={r.chosen === "alpha" ? "text-xy-gold" : undefined}>{r.alpha || "—"}</span></YzjKv>
          <YzjKv label="速断·异传组"><span className={r.chosen === "beta" ? "text-xy-gold" : undefined}>{r.beta || "—"}</span></YzjKv>
        </YzjCard>
      ))}
      <p className="yizhangjing-info-note">
        两组口诀结论有别，依所宗取用；当前左栏选「{repeats[0].chosen === "beta" ? "异传组" : "常见组"}」。{DATA.gradeTables?.chongfanRule || ""}
      </p>
    </div>
  );
}

/** 格局页：格局判定 / 九品定格 / 年上运程 / 各柱逢星速断 / 交互格 / 职业适性 / 重犯。 */
export function renderYiZhangJingGeju(m: YiZhangJingModel) {
  const c = m.chart;
  const np = m.ninePinExact || { grade: "", level: "", matched: false, kind: "" };
  const pillarQuickHits = (m.pillarQuickHits || []) as YiZhangJingPillarQuickHit[];
  return (
    <div className="grid min-w-0 gap-2">
      <YzjCard title="格局判定（以时宫为主）">
        <YzjKv label="四宫等第">{c.fourPalaceRank}</YzjKv>
        <YzjKv label="命格">{c.mingGe}</YzjKv>
        <YzjKv label="品级分布">上品×{c.gradeCount.up}{"　"}中品×{c.gradeCount.mid}{"　"}下品×{c.gradeCount.down}</YzjKv>
        {c.opts.gradeSet === "variant" ? <p className="yizhangjing-info-note">品级分类：变体（天驿归下品）——与九品格口径冲突，仅一家之言。</p> : null}
      </YzjCard>
      <YzjCard title="九品定格">
        {np.matched
          ? <YzjKv label="星组合精确">{np.grade}{np.level ? "·" + np.level : ""}</YzjKv>
          : <YzjKv label="按品级数估">{np.grade || c.nineGrade}</YzjKv>}
        {np.matched && np.text ? <p>{np.text}</p> : null}
        {!np.matched ? <p className="yizhangjing-info-note">四星组合未落精确表，按上/中/下品数估算层次。</p> : null}
      </YzjCard>
      {m.nianyun ? (
        <YzjCard title={`年上运程 · 生年星${c.pillars[0].star}`}>
          <p>{m.nianyun}</p>
        </YzjCard>
      ) : null}
      {pillarQuickHits.length ? (
        <YzjCard title="各柱逢星速断">
          {pillarQuickHits.map((r, i) => (
            <p key={i}><b>{r.pillar}柱</b>（{(r.stars || []).join("/")}）：{r.text}</p>
          ))}
        </YzjCard>
      ) : null}
      <YzjCard title="主星象义（时柱）">
        <p>{m.pillars[3]?.xiangyi || "—"}</p>
      </YzjCard>
      {m.rishi ? (
        <YzjCard title={`交互格 · 日${m.dayStar}×时${m.timeStar}`}>
          <p>{m.rishi}</p>
        </YzjCard>
      ) : null}
      {m.zhiye ? (
        <YzjCard title={`职业适性 · 月柱${m.monthStar}`}>
          <p>{m.zhiye}</p>
        </YzjCard>
      ) : null}
      {renderChongfan(m)}
    </div>
  );
}

/** 断法页：刑冲害/星组合互见/阴阳克父母/兄弟数/四柱旺衰/总纲男女/带疾延年。 */
export function renderYiZhangJingDuanfa(m: YiZhangJingModel) {
  const hits = (m.clashes?.hits || []) as YiZhangJingClashHit[];
  const harmTexts = (m.clashes?.harmTexts || []) as YiZhangJingHarmText[];
  const pairHits = (m.pairHits || []) as YiZhangJingPairHit[];
  const pillarWuxing = (m.pillarWuxing || []) as YiZhangJingPillarWuxingRow[];
  const pol = m.polarity || { yang: 0, yin: 0, judge: "" };
  const gen = DATA.general || {};

  return (
    <div className="grid min-w-0 gap-2">
      <YzjCard title="刑冲害叠断">
        {hits.length
          ? hits.map((h, i) => (
            <p key={i}>{h.type === "刑" ? `${h.group}相刑` : (h.type === "自刑" ? `${h.a}自刑` : `${h.a}${h.b}相${h.type}`)}</p>
          ))
          : <p className="yizhangjing-info-note">四柱地支无显著刑冲害。</p>}
        {harmTexts.length ? harmTexts.map((t, i) => (
          <p key={"h" + i} className="yizhangjing-info-note">{t.branch}：{t.text}</p>
        )) : null}
      </YzjCard>
      {pairHits.length ? (
        <YzjCard title="星组合互见">
          {pairHits.map((r, i) => <p key={i}>{r.text}</p>)}
        </YzjCard>
      ) : null}
      <YzjCard title="阴阳克父母">
        <YzjKv label="星曜阴阳">六阳×{pol.yang}{"　"}六阴×{pol.yin}</YzjKv>
        <p>{pol.judge}</p>
        <p className="yizhangjing-info-note">此「阴阳」按星曜本身归六阳六阴，与判顺逆用的「年支阴阳」是两回事。</p>
      </YzjCard>
      {m.brothers ? (
        <YzjCard title="兄弟数（取象）">
          <YzjKv label={`${m.brothers.wuxing}月·区间`}>{m.brothers.text}</YzjKv>
          <p className="yizhangjing-info-note">{m.brothers.note}。</p>
        </YzjCard>
      ) : null}
      {pillarWuxing.length ? (
        <YzjCard title="四柱旺衰">
          <SharedTable density="compact" wrap aria-label="四柱旺衰">
            <thead><tr><th>柱</th><th>支·五行</th><th>状态</th><th>断</th></tr></thead>
            <tbody>
              {pillarWuxing.map((w, i) => (
                <tr key={i}>
                  <th scope="row">{w.pillar}</th>
                  <Td>{w.branch}·{w.wuxing}</Td>
                  <Td>{w.state}{w.stateText ? `（${w.stateText}）` : ""}</Td>
                  <Td>{w.omen}</Td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        </YzjCard>
      ) : null}
      {(gen.male || gen.female) ? (
        <YzjCard title="总纲（男女所忌）">
          {gen.male ? <p><b>男：</b>{gen.male}</p> : null}
          {gen.female ? <p><b>女：</b>{gen.female}</p> : null}
          {gen.pureYang ? <p className="yizhangjing-info-note">{gen.pureYang}</p> : null}
          {gen.tianE ? <p className="yizhangjing-info-note"><b>天厄带疾延年：</b>{gen.tianE}</p> : null}
        </YzjCard>
      ) : null}
      {gen.femaleNote ? (
        <YzjCard title="女命专论">
          <p>{gen.femaleNote}</p>
        </YzjCard>
      ) : null}
    </div>
  );
}
