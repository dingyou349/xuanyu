import { Table as SharedTable } from "@/components/ui/table";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import type { ReactNode } from "react";
import type { JinKouRunYear } from "../../platform/jinkou/runYear";
import { XQSideSection } from "../../components/xq-ui";
import { InspectorSection } from "../../components/workbench/InspectorSection";
import { WorkbenchInfoTabs } from "../../components/workbench/WorkbenchInfoTabs";
import { JINKOU_BASHE_DOC, JINKOU_SIXIANG_SHU_COLS, JINKOU_SIXIANG_SHU_NOTES, JINKOU_SIXIANG_WUXING_COLS, JINKOU_SIXIANG_WUXING_NOTES } from "../../platform/jinkou/JinKouDoc.js";
import { JINKOU_FUWEN, JINKOU_FUWEN_NOTE } from "../../platform/jinkou/JinKouFuwen.js";

const text = (value: unknown): string => {
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join("、");
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
};
const list = (value: unknown): any[] => Array.isArray(value) ? value : [];
const valueOrDash = (value: unknown) => text(value) || "—";

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <InspectorSection title={title} className="jinkou-info-card">{children}</InspectorSection>;
}
function Rows({ rows, empty = "暂无数据" }: { rows: Array<[string, unknown]>; empty?: string }) {
  return rows.length ? <dl className="jinkou-info-rows">{rows.map(([key, value], index) =>
    <SharedKeyValueRow as="div" key={`${key}-${index}`} label={<>{key}</>} value={<>{valueOrDash(value)}</>} />)}</dl> : <p className="jinkou-empty">{empty}</p>;
}
function Notes({ entries, empty }: { entries: Array<{ title?: string; text?: string }>; empty?: string }) {
  return entries.length ? <div className="jinkou-notes">{entries.map((entry, index) =>
    <div className="jinkou-note" key={`${entry.title || "note"}-${index}`}>{entry.title && <strong>{entry.title}</strong>}{entry.text && <p>{entry.text}</p>}</div>)}</div>
    : empty ? <p className="jinkou-empty">{empty}</p> : null;
}
function Grid({ rows, columns }: { rows: any[]; columns: Array<{ key: string; label: string }> }) {
  return <SharedTable density="compact" containerProps={{"className":"jinkou-table-wrap"}} className="jinkou-table"><thead><tr>{columns.map(col => <th key={col.key} scope="col">{col.label}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={`${row.label || row.fang || "row"}-${index}`}>{columns.map(col => <td key={col.key}>{valueOrDash(row[col.key])}</td>)}</tr>)}</tbody></SharedTable>;
}
function mapRows(value: unknown): Array<[string, unknown]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>).filter(([, item]) => typeof item === "string" || typeof item === "number" || Array.isArray(item));
}

const ZHI = Array.from("子丑寅卯辰巳午未申酉戌亥");
function RelationDiagram({ rows, relations }: { rows: any[]; relations: any[] }) {
  if (!rows.length) return null;
  const position = (index: number) => {
    const angle = (-90 + index * 30) * Math.PI / 180;
    return { x: 130 + 104 * Math.cos(angle), y: 130 + 104 * Math.sin(angle) };
  };
  const labels = new Map<string, string>();
  rows.forEach(row => { if (ZHI.includes(row?.branch)) labels.set(row.branch, text(row.label)); });
  return <svg viewBox="0 -24 260 288" className="jinkou-relation-diagram" role="img" aria-label="地支刑冲合害破关系图">
    <circle cx="130" cy="130" r="104" className="jinkou-relation-ring" />
    {relations.map((relation, index) => {
      const a = ZHI.indexOf(relation.a), b = ZHI.indexOf(relation.b);
      if (a < 0 || b < 0) return null;
      const pa = position(a), pb = position(b), type = text(relation.type);
      const tone = type === "合" || type === "三合" ? "he" : type === "冲" ? "chong" : "other";
      return <line key={index} x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} className={`jinkou-relation-${tone}`}
        strokeDasharray={["刑", "害", "破"].includes(type) ? "5 4" : undefined}>
        <title>{`${relation.a}${type}${relation.b}`}</title>
      </line>;
    })}
    {ZHI.map((branch, index) => {
      const point = position(index), label = labels.get(branch);
      return <g key={branch}><circle cx={point.x} cy={point.y} r={label ? 16 : 12} className={label ? "jinkou-relation-node is-selected" : "jinkou-relation-node"} />
        <text x={point.x} y={point.y + 5} textAnchor="middle" className="jinkou-relation-branch">{branch}</text>
        {label && <text x={point.x} y={point.y - 21} textAnchor="middle" className="jinkou-relation-label">{label}</text>}
      </g>;
    })}
  </svg>;
}

/** The six tabs use the same committed course as the central board. */
export function JinKouInfoDeck({ data, liureng, params, wuxing, birthGanZi, birthGender, xuSui, runyear, activeKey, onTabChange }: {
  data: any; liureng: any; params: Record<string, unknown>; wuxing: string; birthGanZi?: string; birthGender?: string;
  xuSui?: number | null; runyear: JinKouRunYear | null; activeKey: string; onTabChange: (key: string) => void;
}) {
  const nongli = liureng?.nongli || {};
  const columns = liureng?.fourColumns || {};
  const pillar = (key: string, fallback: string) => columns[key]?.ganzi || nongli[fallback];
  const overview = <div className="jinkou-info-stack">
    {data?.jishi?.hit && <Card title="断课忌时"><p>{data.jishi.text}</p></Card>}
    {data?.yinPan && <Card title="阴盘 · 六亲 / 六神 / 旺衰分">
      <p>以日干 {valueOrDash(data.yinPan.self)}（{valueOrDash(data.yinPan.selfElem)}）为我</p>
      <Grid rows={list(data.yinPan.wangScore).map((row: any) => ({ ...row,
        qin: list(data.yinPan.liuqin).find((entry: any) => entry.wei === row.wei)?.qin,
        shen: list(data.yinPan.liushen).find((entry: any) => entry.wei === row.wei)?.name }))}
        columns={[{ key: "wei", label: "位" }, { key: "qin", label: "六亲" }, { key: "shen", label: "六神" }, { key: "level", label: "旺衰" }, { key: "score", label: "分值" }]} />
      <p>{data.yinPan.scoreNote}</p>
    </Card>}
    <Card title="课情"><Rows rows={[
      ["日期", params.date], ["时间", params.time], ["真太阳时", nongli.solarTime || nongli.birth],
      ["时间基准", (params.options as Record<string, unknown> | undefined)?.timeBasis === "trueSolar" ? "真太阳时" : "直接时间"],
      ["节气", nongli.jiedelta], ["地点", params.cityName || params.place],
      ["四柱", [pillar("year", "yearGanZi"), pillar("month", "monthGanZi"), pillar("day", "dayGanZi"), pillar("time", "time")].map(valueOrDash).join(" · ")],
      ["地分/月将/占时", [data?.topInfo?.diFen, data?.topInfo?.yuejiang, data?.topInfo?.zhanshi].map(valueOrDash).join(" / ")],
      ["空亡/四大空亡", [data?.topInfo?.xunKong, data?.topInfo?.siDaKong].map(valueOrDash).join(" / ")],
      ["用爻", data?.yongYao?.label ? `${data.yongYao.label}${data.yongYao.sign ? `（${data.yongYao.sign}）` : ""}` : ""],
      ["昼夜", data ? `${data.isDay ? "昼占" : "夜占"}（${valueOrDash(data.dayBasisText)}）` : ""],
      ["十二长生", wuxing], ["本命属相/虚岁", `${birthGanZi?.charAt(1) || "—"} / ${xuSui == null ? "—" : `${xuSui}岁`}`],
      ["行年", runyear ? `${runyear.year} / ${runyear.age}岁` : ""],
      ["金口诀行年 · 旬法", data?.xingNian ? `${valueOrDash(data.xingNian.ganZhi)} / ${valueOrDash(data.xingNian.age)}岁` : ""],
      ["性别", birthGender === "male" ? "男" : birthGender === "female" ? "女" : "未知"],
    ]} /></Card>
    <Card title="三盘 · 天将"><Rows empty="暂无三盘数据" rows={list(data?.plates).map(row => [text(row.di), `天${valueOrDash(row.tian)} · 将${valueOrDash(row.jiang)} · 神${valueOrDash(row.shen)} · 贵${valueOrDash(row.gui)}`])} /></Card>
    {(data?.xiangyi?.guishen || data?.xiangyi?.yuejiang) && <Card title="贵神 · 月将象意"><Notes entries={[
      data?.xiangyi?.guishen && { title: `贵神 · ${valueOrDash(data.xiangyi.guishen.name)}`, text: [data.xiangyi.guishen.renwu ? `人物：${data.xiangyi.guishen.renwu}。` : "", data.xiangyi.guishen.desc].join("") },
      data?.xiangyi?.yuejiang && { title: `将神 · ${valueOrDash(data.xiangyi.yuejiang.name)}`, text: data.xiangyi.yuejiang.desc },
    ].filter(Boolean) as any} /></Card>}
  </div>;
  const gods = <div className="jinkou-info-stack">
    <Card title="四位神煞">{list(data?.shenshaDocRows).length ? list(data.shenshaDocRows).map(row => <section key={row.label} className="jinkou-god-group"><h5>{row.position}</h5>
      <Notes empty="无" entries={list(row.items).map(item => ({ title: item.name, text: item.desc }))} /></section>) : <p className="jinkou-empty">同课神煞尚未取到</p>}</Card>
    <Card title="支煞"><Rows rows={mapRows(liureng?.godsZi)} empty="同课支煞尚未取到" /></Card>
    <Card title="年煞"><Rows rows={mapRows(liureng?.godsYear?.taisui1)} empty="同课年煞尚未取到" /></Card>
    {list(data?.fangWeiShensha).length > 0 && <Card title="方位神煞"><Notes entries={list(data.fangWeiShensha).map(item => ({ title: `${item.name} · ${item.gua}（${item.fang}）`, text: item.text }))} /></Card>}
    <Card title={`${wuxing || "—"}十二长生`}><Rows rows={mapRows(data?.phaseTable)} empty="十二长生尚未取到" /></Card>
  </div>;
  const dong = [...list(data?.dong?.wu).map(item => ({ ...item, group: "五动" })), ...list(data?.dong?.san).map(item => ({ ...item, group: "三动" }))];
  const analysis = <div className="jinkou-info-stack">
    <Card title="四位关系图"><RelationDiagram rows={list(data?.rows)} relations={list(data?.branchRelations)} />
      <Notes empty="四位与日辰无刑冲合害破" entries={list(data?.branchRelations).map(item => ({ title: `${item.aLabel}${item.a} ${item.type} ${item.bLabel}${item.b}`, text: item.desc }))} /></Card>
    <Card title="发用 · 五动三动"><Notes empty="四位无显著动象" entries={dong.map(item => ({ title: `${item.type}动${item.kong ? " · 逢空" : ""} · ${item.group} ${item.from}→${item.to}`, text: item.text }))} /></Card>
    {list(data?.geju).length > 0 && <Card title="格局"><Notes entries={list(data.geju).map(item => ({ title: item.name, text: item.text }))} /></Card>}
    {data?.yongStrength?.text && <Card title="用神强弱"><p>{data.yongStrength.text}</p></Card>}
    {data?.yingQi?.text && <Card title="应期 · 合德六法"><p>{data.yingQi.text}</p><Notes entries={list(data.yingQi.methods).map(item => ({ title: `${item.fa}${item.when ? ` · ${item.when}` : ""}`, text: item.text }))} /></Card>}
    <Card title="四位生克"><Notes empty="四位无显著生克" entries={[
      ...list(data?.relations).map(item => ({ title: `${item.from}${item.rel}${item.to}`, text: item.text })),
      ...list(data?.bihe).map(item => ({ title: item.name, text: item.text })),
    ]} /></Card>
    {list(data?.nianYueRi).length > 0 && <Card title="年月日入课 · 太岁月建"><Notes entries={list(data.nianYueRi).map(item => ({ title: `${item.name} ${item.zhi}${item.hit ? " · 入课" : ""}`, text: item.text }))} /></Card>}
    <Card title="数理 · 太玄数"><Rows rows={list(data?.taixuan).map(item => [item.label, `${valueOrDash(item.tokens)} · 太玄数 ${valueOrDash(item.num)}`])} empty="暂无数理" /></Card>
  </div>;
  const useGod = <div className="jinkou-info-stack">
    {data?.hezhan && <Card title="合占 · 扣题直断"><p>所问：{data.hezhan.askLabel || "未限定"}　取用：{valueOrDash(data.hezhan.usePosition)}　时段：{valueOrDash(data.hezhan.timeLabel)}</p>
      <ol className="jinkou-chain">{list(data.hezhan.chain).map((line, index) => <li key={index}>{text(line)}</li>)}</ol>
      {list(data.neiwai?.rows).length > 0 && <Rows rows={list(data.neiwai.rows).map(item => [`${item.side} · ${item.label}${item.yong ? "（用）" : ""}`, item.content])} />}</Card>}
    {list(data?.sixiangShu).length > 0 && <Card title="四象所属 · 定位取用">
      <Grid rows={data.sixiangShu.map((item: any) => ({ ...item, label: [item.label, item.ganzhi].filter(Boolean).join(" · ") }))} columns={[{ key: "label", label: "位" }, ...JINKOU_SIXIANG_SHU_COLS]} />
      <ul className="jinkou-chain">{JINKOU_SIXIANG_SHU_NOTES.map((note: string) => <li key={note}>{note}</li>)}</ul>
    </Card>}
    {list(data?.sixiangWuxing?.rows).length > 0 && <Card title="四象五行 · 取象"><p>主象：{valueOrDash(data.sixiangWuxing.mainElem)}　{data.sixiangWuxing.tianqiText}</p>
      <Grid rows={data.sixiangWuxing.rows.map((item: any) => ({ ...item, label: `${item.label} · ${item.elem}${item.kong ? " · 空" : ""}` }))}
        columns={[{ key: "label", label: "位 · 五行" }, ...JINKOU_SIXIANG_WUXING_COLS]} />
      <ul className="jinkou-chain">{JINKOU_SIXIANG_WUXING_NOTES.map((note: string) => <li key={note}>{note}</li>)}</ul>
    </Card>}
    <Card title="四位类象"><Rows rows={[
      ["四、人元", "尊、客、天、君、祖、外"], ["三、贵神", "上、主、宰相、臣、父、官禄"],
      ["二、月将", "中、己身、妻财、亲戚、内"], ["一、地分", "下、田宅、子孙、奴仆、鞍马、六畜"],
    ]} /></Card>
    {list(data?.categoryRules).map(item => <Card key={item.key} title={item.name}><p>用神：{item.yongHint}</p><Notes entries={list(item.texts).map(line => ({ text: text(line) }))} /></Card>)}
  </div>;
  const topic = <div className="jinkou-info-stack">
    {!data?.topic && !data?.shiJian && !data?.xingNian && !data?.erDun && !list(data?.cike).length && <p className="jinkou-empty">在左栏选择专题或测年月日；部分专题需要先确认问测人出生资料。</p>}
    {data?.topic && <Card title={`专题起式 · ${data.topic.title}`}><p>{data.topic.note}</p><p>{data.topic.ready === false ? `待补：${valueOrDash(data.topic.needText)}` : data.topic.result}</p>
      {list(data.topic.rows).length > 0 && <Grid rows={data.topic.rows} columns={[{ key: "fang", label: "方位" }, { key: "jiangZi", label: "将神" }, { key: "jiangName", label: "将名" }, { key: "gan", label: "将干" }]} />}</Card>}
    {data?.topicJue && <Card title={`专题断诀 · ${data.topicJue.kind}`}><Rows rows={list(data.topicJue.items).map(item => [`${item.wei}${item.zhi ? ` · ${item.zhi}` : ""}`, item.xiang])} /><Notes entries={list(data.topicJue.notes).map(line => ({ text: text(line) }))} /></Card>}
    {data?.shiJian && <Card title={data.shiJian.title}><Rows rows={[["月将加于", data.shiJian.addAt], ["数至（地分）", data.shiJian.diFen], ["得将神", `${valueOrDash(data.shiJian.jiangZi)}（${valueOrDash(data.shiJian.jiangName)}）`]]} /><p>{data.shiJian.note}</p></Card>}
    {data?.erDun && <Card title="二遁人元"><Rows rows={[[`原人元 ${valueOrDash(data.erDun.yuan)}`, `二遁 ${valueOrDash(data.erDun.gan)} · 三遁 ${valueOrDash(data.erDun.thirdGan)}`], ["衣物之色", data.erDun.se], ["住宅物象", data.erDun.xiang]]} /><p>{data.erDun.note}</p></Card>}
    {list(data?.cike).length > 0 && <Card title="次客法 · 参考式"><Notes entries={list(data.cike).map(item => ({ title: item.method, text: [item.note, item.guiName && `次课贵神 ${item.guiName}`, text(item.altTimeZi) && `代时之支 ${text(item.altTimeZi)}`, text(item.altDayGan) && `换日干 ${text(item.altDayGan)}`, item.altDiFen && `新地分 ${item.altDiFen}`, item.jiangZi && `将神 ${item.jiangZi}`].filter(Boolean).join(" · ") }))} />
      {data.yiXing && <p>{data.yiXing.note} 前日干 {data.yiXing.prevDayGan}、后日干 {data.yiXing.nextDayGan}</p>}</Card>}
    {data?.xingNian && <Card title="金口诀行年 · 旬法"><Rows rows={[[`${data.xingNian.gender} · ${data.xingNian.age}岁`, `行年 ${data.xingNian.ganZhi}（${data.xingNian.zhi}）`], [`生年 ${data.xingNian.birthGanZi} · ${data.xingNian.xunHead}旬`, `一岁起 ${data.xingNian.startGanZi}`], ["灾福歌", data.xingNian.ge]]} /><p>{data.xingNian.note}</p></Card>}
  </div>;
  const reference = <div className="jinkou-info-stack"><Card title="绿色解断 · 标准八步"><Notes entries={JINKOU_BASHE_DOC.map((item: any) => ({ title: `${item.step}. ${item.title}`, text: item.detail }))} /></Card>
    <Card title="经典赋文 · 古籍原文"><p>{JINKOU_FUWEN_NOTE}</p>{JINKOU_FUWEN.map((item: any) => <XQSideSection key={item.key} title={`${item.title} · ${item.volume}`} defaultOpen={false}>
      <p>{item.use}</p>{item.lines.map((line: string, index: number) => <p key={index}>{line}</p>)}</XQSideSection>)}</Card></div>;
  const tabContents = { overview, gods, analysis, aux: useGod, topic, ref: reference };
  return <WorkbenchInfoTabs label="金口诀信息" value={activeKey} onChange={onTabChange} items={[
    { value: "overview", label: "概览" }, { value: "gods", label: "神煞" },
    { value: "analysis", label: "分析" }, { value: "aux", label: "用神" },
    { value: "topic", label: "专题" }, { value: "ref", label: "参考" },
  ]}>{tabContents[activeKey as keyof typeof tabContents]}</WorkbenchInfoTabs>;
}
