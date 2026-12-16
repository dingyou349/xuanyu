import type { JinKouRunYear } from "../../platform/jinkou/runYear";
import { WorkbenchInfoTabs } from "../../components/workbench/WorkbenchInfoTabs";
import { zhangShengKeyLabel, zhangShengKeyShort } from "../../platform/liureng/LRZhangSheng.js";
import type { JinKouData, JinKouLiureng } from "./jinKouTypes";
import { Card, Grid, Notes, RelationDiagram, Rows, list, mapRows, text, valueOrDash, type JinKouNoteEntry } from "./JinKouInfoPrimitives";
import { JinKouReferenceTab, JinKouTopicTab, JinKouUseGodTab } from "./JinKouSecondaryTabs";

/** The six tabs use the same committed course as the central board. */
export function JinKouInfoDeck({
  data,
  liureng,
  params,
  wuxing,
  birthGanZi,
  birthGender,
  xuSui,
  runyear,
  activeKey,
  onTabChange,
}: {
  data: JinKouData | null | undefined;
  liureng: JinKouLiureng | null | undefined;
  params: Record<string, unknown>;
  wuxing: string;
  birthGanZi?: string;
  birthGender?: string;
  xuSui?: number | null;
  runyear: JinKouRunYear | null;
  activeKey: string;
  onTabChange: (key: string) => void;
}) {
  const nongli = liureng?.nongli || {};
  const columns = liureng?.fourColumns || {};
  const pillar = (key: string, fallback: string) => columns[key]?.ganzi || nongli[fallback];

  const xiangyiEntries: JinKouNoteEntry[] = [];
  if (data?.xiangyi?.guishen) {
    xiangyiEntries.push({
      title: `贵神 · ${valueOrDash(data.xiangyi.guishen.name)}`,
      text: [data.xiangyi.guishen.renwu ? `人物：${data.xiangyi.guishen.renwu}。` : "", data.xiangyi.guishen.desc || ""].join(""),
    });
  }
  if (data?.xiangyi?.yuejiang) {
    xiangyiEntries.push({
      title: `将神 · ${valueOrDash(data.xiangyi.yuejiang.name)}`,
      text: data.xiangyi.yuejiang.desc,
    });
  }

  const overview = (
    <div className="jinkou-info-stack">
      {data?.jishi?.hit && <Card title="断课忌时"><p>{data.jishi.text}</p></Card>}
      {data?.yinPan && (
        <Card title="阴盘 · 六亲 / 六神 / 旺衰分">
          <p>以日干 {valueOrDash(data.yinPan.self)}（{valueOrDash(data.yinPan.selfElem)}）为我</p>
          <Grid
            rows={list(data.yinPan.wangScore).map((row) => ({
              ...row,
              qin: list(data.yinPan?.liuqin).find((entry) => entry.wei === row.wei)?.qin,
              shen: list(data.yinPan?.liushen).find((entry) => entry.wei === row.wei)?.name,
            }))}
            columns={[
              { key: "wei", label: "位" },
              { key: "qin", label: "六亲" },
              { key: "shen", label: "六神" },
              { key: "level", label: "旺衰" },
              { key: "score", label: "分值" },
            ]}
          />
          <p>{data.yinPan.scoreNote}</p>
        </Card>
      )}
      <Card title="课情">
        <Rows
          rows={[
            ["日期", params.date],
            ["时间", params.time],
            ["真太阳时", nongli.solarTime || nongli.birth],
            ["时间基准", (params.options as Record<string, unknown> | undefined)?.timeBasis === "trueSolar" ? "真太阳时" : "直接时间"],
            ["节气", nongli.jiedelta],
            ["地点", params.cityName || params.place],
            ["四柱", [pillar("year", "yearGanZi"), pillar("month", "monthGanZi"), pillar("day", "dayGanZi"), pillar("time", "time")].map(valueOrDash).join(" · ")],
            ["地分/月将/占时", [data?.topInfo?.diFen, data?.topInfo?.yuejiang, data?.topInfo?.zhanshi].map(valueOrDash).join(" / ")],
            ["空亡/四大空亡", [data?.topInfo?.xunKong, data?.topInfo?.siDaKong].map(valueOrDash).join(" / ")],
            ["用爻", data?.yongYao?.label ? `${data.yongYao.label}${data.yongYao.sign ? `（${data.yongYao.sign}）` : ""}` : ""],
            ["昼夜", data ? `${data.isDay ? "昼占" : "夜占"}（${valueOrDash(data.dayBasisText)}）` : ""],
            ["十二长生", `${zhangShengKeyLabel(wuxing)}${wuxing === "土" ? `（${data?.schools?.soilChangSheng === "yin" ? "火土同宫·寅" : "水土同宫·申"}）` : ""}`],
            ["本命属相/虚岁", `${birthGanZi?.charAt(1) || "—"} / ${xuSui == null ? "—" : `${xuSui}岁`}`],
            ["行年", runyear ? `${runyear.year} / ${runyear.age}岁` : ""],
            ["金口诀行年 · 旬法", data?.xingNian ? `${valueOrDash(data.xingNian.ganZhi)} / ${valueOrDash(data.xingNian.age)}岁` : ""],
            ["性别", birthGender === "male" ? "男" : birthGender === "female" ? "女" : "未知"],
          ]}
        />
      </Card>
      <Card title="三盘 · 天将">
        <Rows
          empty="暂无三盘数据"
          rows={list(data?.plates).map((row) => [
            text(row.di),
            `天${valueOrDash(row.tian)} · 将${valueOrDash(row.jiang)} · 神${valueOrDash(row.shen)} · 贵${valueOrDash(row.gui)}`,
          ])}
        />
      </Card>
      {xiangyiEntries.length > 0 && (
        <Card title="贵神 · 月将象意">
          <Notes entries={xiangyiEntries} />
        </Card>
      )}
    </div>
  );

  const gods = (
    <div className="jinkou-info-stack">
      <Card title="四位神煞">
        {list(data?.shenshaDocRows).length ? (
          list(data?.shenshaDocRows).map((row, index) => (
            <section key={row.label || index} className="jinkou-god-group">
              <h5>{row.position}</h5>
              <Notes empty="无" entries={list(row.items).map((item) => ({ title: item.name, text: item.desc }))} />
            </section>
          ))
        ) : (
          <p className="jinkou-empty">同课神煞尚未取到</p>
        )}
      </Card>
      <Card title="支煞"><Rows rows={mapRows(liureng?.godsZi)} empty="同课支煞尚未取到" /></Card>
      <Card title="年煞"><Rows rows={mapRows(liureng?.godsYear?.taisui1)} empty="同课年煞尚未取到" /></Card>
      {list(data?.fangWeiShensha).length > 0 && (
        <Card title="方位神煞">
          <Notes entries={list(data?.fangWeiShensha).map((item) => ({ title: `${item.name} · ${item.gua}（${item.fang}）`, text: item.text }))} />
        </Card>
      )}
      <Card title={`${zhangShengKeyShort(wuxing) || "—"}十二长生`}>
        <Rows rows={mapRows(data?.phaseTable)} empty="十二长生尚未取到" />
      </Card>
    </div>
  );

  const dong = [
    ...list(data?.dong?.wu).map((item) => ({ ...item, group: "五动" })),
    ...list(data?.dong?.san).map((item) => ({ ...item, group: "三动" })),
  ];
  const analysis = (
    <div className="jinkou-info-stack">
      <Card title="四位关系图">
        <RelationDiagram rows={list(data?.rows)} relations={list(data?.branchRelations)} />
        <Notes
          empty="四位与日辰无刑冲合害破"
          entries={list(data?.branchRelations).map((item) => ({
            title: `${item.aLabel || ""}${item.a} ${item.type || ""} ${item.bLabel || ""}${item.b}`,
            text: item.desc,
          }))}
        />
      </Card>
      <Card title="发用 · 五动三动">
        <Notes
          empty="四位无显著动象"
          entries={dong.map((item) => ({
            title: `${item.type || ""}动${item.kong ? " · 逢空" : ""} · ${item.group} ${item.from || ""}→${item.to || ""}`,
            text: item.text,
          }))}
        />
      </Card>
      {list(data?.geju).length > 0 && (
        <Card title="格局"><Notes entries={list(data?.geju).map((item) => ({ title: item.name, text: item.text }))} /></Card>
      )}
      {data?.yongStrength?.text && <Card title="用神强弱"><p>{data.yongStrength.text}</p></Card>}
      {data?.yingQi?.text && (
        <Card title="应期 · 合德六法">
          <p>{data.yingQi.text}</p>
          <Notes entries={list(data.yingQi.methods).map((item) => ({ title: `${item.fa || ""}${item.when ? ` · ${item.when}` : ""}`, text: item.text }))} />
        </Card>
      )}
      <Card title="四位生克">
        <Notes
          empty="四位无显著生克"
          entries={[
            ...list(data?.relations).map((item) => ({ title: `${item.from || ""}${item.rel || ""}${item.to || ""}`, text: item.text })),
            ...list(data?.bihe).map((item) => ({ title: item.name, text: item.text })),
          ]}
        />
      </Card>
      {list(data?.nianYueRi).length > 0 && (
        <Card title="年月日入课 · 太岁月建">
          <Notes entries={list(data?.nianYueRi).map((item) => ({ title: `${item.name || ""} ${item.zhi || ""}${item.hit ? " · 入课" : ""}`, text: item.text }))} />
        </Card>
      )}
      <Card title="数理 · 太玄数">
        <Rows rows={list(data?.taixuan).map((item) => [item.label || "", `${valueOrDash(item.tokens)} · 太玄数 ${valueOrDash(item.num)}`])} empty="暂无数理" />
      </Card>
    </div>
  );

  const tabContents = {
    overview,
    gods,
    analysis,
    aux: <JinKouUseGodTab data={data} />,
    topic: <JinKouTopicTab data={data} />,
    ref: <JinKouReferenceTab />,
  };
  return (
    <WorkbenchInfoTabs
      label="金口诀信息"
      value={activeKey}
      onChange={onTabChange}
      items={[
        { value: "overview", label: "概览" },
        { value: "gods", label: "神煞" },
        { value: "analysis", label: "分析" },
        { value: "aux", label: "用神" },
        { value: "topic", label: "专题" },
        { value: "ref", label: "参考" },
      ]}
    >
      {tabContents[activeKey as keyof typeof tabContents]}
    </WorkbenchInfoTabs>
  );
}
