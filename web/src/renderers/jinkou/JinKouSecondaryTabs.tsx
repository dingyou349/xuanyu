import { SidebarSection } from "../../components/shared";
import {
  JINKOU_BASHE_DOC,
  JINKOU_SIXIANG_SHU_COLS,
  JINKOU_SIXIANG_SHU_NOTES,
  JINKOU_SIXIANG_WUXING_COLS,
  JINKOU_SIXIANG_WUXING_NOTES,
} from "../../platform/jinkou/JinKouDoc.js";
import { JINKOU_FUWEN, JINKOU_FUWEN_NOTE } from "../../platform/jinkou/JinKouFuwen.js";
import type { JinKouData } from "./jinKouTypes";
import { Card, Grid, Notes, Rows, list, text, valueOrDash, type JinKouGridColumn } from "./JinKouInfoPrimitives";

interface BasheDocItem {
  step: number;
  title: string;
  detail: string;
}

interface FuwenItem {
  key: string;
  title: string;
  volume: string;
  use: string;
  lines: string[];
}

const SIXIANG_SHU_COLS = JINKOU_SIXIANG_SHU_COLS as readonly JinKouGridColumn[];
const SIXIANG_WUXING_COLS = JINKOU_SIXIANG_WUXING_COLS as readonly JinKouGridColumn[];
const SIXIANG_SHU_NOTES = JINKOU_SIXIANG_SHU_NOTES as readonly string[];
const SIXIANG_WUXING_NOTES = JINKOU_SIXIANG_WUXING_NOTES as readonly string[];
const BASHE_DOC = JINKOU_BASHE_DOC as readonly BasheDocItem[];
const FUWEN_LIST = JINKOU_FUWEN as readonly FuwenItem[];

export function JinKouUseGodTab({ data }: { data: JinKouData | null | undefined }) {
  return (
    <div className="jinkou-info-stack">
      {data?.hezhan && (
        <Card title="合占 · 扣题直断">
          <p>所问：{data.hezhan.askLabel || "未限定"}　取用：{valueOrDash(data.hezhan.usePosition)}　时段：{valueOrDash(data.hezhan.timeLabel)}</p>
          <ol className="jinkou-chain">{list(data.hezhan.chain).map((line, index) => <li key={index}>{text(line)}</li>)}</ol>
          {list(data.neiwai?.rows).length > 0 && (
            <Rows rows={list(data.neiwai?.rows).map((item) => [`${item.side || ""} · ${item.label || ""}${item.yong ? "（用）" : ""}`, item.content])} />
          )}
        </Card>
      )}
      {list(data?.sixiangShu).length > 0 && (
        <Card title="四象所属 · 定位取用">
          <Grid
            rows={list(data?.sixiangShu).map((item) => ({ ...item, label: [item.label, item.ganzhi].filter(Boolean).join(" · ") }))}
            columns={[{ key: "label", label: "位" }, ...SIXIANG_SHU_COLS]}
          />
          <ul className="jinkou-chain">{SIXIANG_SHU_NOTES.map((note) => <li key={note}>{note}</li>)}</ul>
        </Card>
      )}
      {list(data?.sixiangWuxing?.rows).length > 0 && (
        <Card title="四象五行 · 取象">
          <p>主象：{valueOrDash(data?.sixiangWuxing?.mainElem)}　{data?.sixiangWuxing?.tianqiText}</p>
          <Grid
            rows={list(data?.sixiangWuxing?.rows).map((item) => ({ ...item, label: `${item.label || ""} · ${item.elem || ""}${item.kong ? " · 空" : ""}` }))}
            columns={[{ key: "label", label: "位 · 五行" }, ...SIXIANG_WUXING_COLS]}
          />
          <ul className="jinkou-chain">{SIXIANG_WUXING_NOTES.map((note) => <li key={note}>{note}</li>)}</ul>
        </Card>
      )}
      <Card title="四位类象">
        <Rows
          rows={[
            ["四、人元", "尊、客、天、君、祖、外"],
            ["三、贵神", "上、主、宰相、臣、父、官禄"],
            ["二、月将", "中、己身、妻财、亲戚、内"],
            ["一、地分", "下、田宅、子孙、奴仆、鞍马、六畜"],
          ]}
        />
      </Card>
      {list(data?.categoryRules).map((item, idx) => (
        <Card key={item.key || idx} title={item.name || ""}>
          <p>用神：{item.yongHint}</p>
          <Notes entries={list(item.texts).map((line) => ({ text: text(line) }))} />
        </Card>
      ))}
    </div>
  );
}

export function JinKouTopicTab({ data }: { data: JinKouData | null | undefined }) {
  return (
    <div className="jinkou-info-stack">
      {!data?.topic && !data?.shiJian && !data?.xingNian && !data?.erDun && !list(data?.cike).length && (
        <p className="jinkou-empty">在左栏选择专题或测年月日；部分专题需要先确认问测人出生资料。</p>
      )}
      {data?.topic && (
        <Card title={`专题起式 · ${data.topic.title || ""}`}>
          <p>{data.topic.note}</p>
          <p>{data.topic.ready === false ? `待补：${valueOrDash(data.topic.needText)}` : data.topic.result}</p>
          {list(data.topic.rows).length > 0 && (
            <Grid
              rows={list(data.topic.rows)}
              columns={[
                { key: "fang", label: "方位" },
                { key: "jiangZi", label: "将神" },
                { key: "jiangName", label: "将名" },
                { key: "gan", label: "将干" },
              ]}
            />
          )}
        </Card>
      )}
      {data?.topicJue && (
        <Card title={`专题断诀 · ${data.topicJue.kind || ""}`}>
          <Rows rows={list(data.topicJue.items).map((item) => [`${item.wei || ""}${item.zhi ? ` · ${item.zhi}` : ""}`, item.xiang])} />
          <Notes entries={list(data.topicJue.notes).map((line) => ({ text: text(line) }))} />
        </Card>
      )}
      {data?.shiJian && (
        <Card title={data.shiJian.title || ""}>
          <Rows
            rows={[
              ["月将加于", data.shiJian.addAt],
              ["数至（地分）", data.shiJian.diFen],
              ["得将神", `${valueOrDash(data.shiJian.jiangZi)}（${valueOrDash(data.shiJian.jiangName)}）`],
            ]}
          />
          <p>{data.shiJian.note}</p>
        </Card>
      )}
      {data?.erDun && (
        <Card title="二遁人元">
          <Rows
            rows={[
              [`原人元 ${valueOrDash(data.erDun.yuan)}`, `二遁 ${valueOrDash(data.erDun.gan)} · 三遁 ${valueOrDash(data.erDun.thirdGan)}`],
              ["衣物之色", data.erDun.se],
              ["住宅物象", data.erDun.xiang],
            ]}
          />
          <p>{data.erDun.note}</p>
        </Card>
      )}
      {list(data?.cike).length > 0 && (
        <Card title="次客法 · 参考式">
          <Notes
            entries={list(data?.cike).map((item) => ({
              title: item.method,
              text: [
                item.note,
                item.guiName && `次课贵神 ${item.guiName}`,
                text(item.altTimeZi) && `代时之支 ${text(item.altTimeZi)}`,
                text(item.altDayGan) && `换日干 ${text(item.altDayGan)}`,
                item.altDiFen && `新地分 ${item.altDiFen}`,
                item.jiangZi && `将神 ${item.jiangZi}`,
              ]
                .filter(Boolean)
                .join(" · "),
            }))}
          />
          {data?.yiXing && <p>{data.yiXing.note} 前日干 {data.yiXing.prevDayGan}、后日干 {data.yiXing.nextDayGan}</p>}
        </Card>
      )}
      {data?.xingNian && (
        <Card title="金口诀行年 · 旬法">
          <Rows
            rows={[
              [`${data.xingNian.gender || ""} · ${data.xingNian.age ?? ""}岁`, `行年 ${data.xingNian.ganZhi || ""}（${data.xingNian.zhi || ""}）`],
              [`生年 ${data.xingNian.birthGanZi || ""} · ${data.xingNian.xunHead || ""}旬`, `一岁起 ${data.xingNian.startGanZi || ""}`],
              ["灾福歌", data.xingNian.ge],
            ]}
          />
          <p>{data.xingNian.note}</p>
        </Card>
      )}
    </div>
  );
}

export function JinKouReferenceTab() {
  return (
    <div className="jinkou-info-stack">
      <Card title="绿色解断 · 标准八步">
        <Notes entries={BASHE_DOC.map((item) => ({ title: `${item.step}. ${item.title}`, text: item.detail }))} />
      </Card>
      <Card title="经典赋文 · 古籍原文">
        <p>{JINKOU_FUWEN_NOTE}</p>
        {FUWEN_LIST.map((item) => (
          <SidebarSection key={item.key} title={`${item.title} · ${item.volume}`} defaultOpen={false}>
            <p>{item.use}</p>
            {item.lines.map((line, index) => <p key={index}>{line}</p>)}
          </SidebarSection>
        ))}
      </Card>
    </div>
  );
}
