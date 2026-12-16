import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import type { ReactNode } from "react";
import { sanCaiOf, splitVerse } from "../../ai/original/mantic/lingqi/lingqiCastSlice.js";
import { lingqiToSimp } from "../../ai/original/mantic/lingqi/lingqiT2S.js";
import { scriptWordAttrs } from "../../locale/scriptMode.js";
import { WorkbenchInfoTabs } from "../../components/workbench/WorkbenchInfoTabs";
import { ResultToolbar } from "../result-shell/ResultToolbar";
import { LINGQI_RITUAL } from "./lingqiRitual.js";
import type { LingQiVisibility } from "./LingQiSettingsPanel";
import type { GuaInfo, LingQiTab } from "./lingqiConstants";

const tabs: { value: LingQiTab; label: string }[] = [
  { value: "overview", label: "概览" }, { value: "yaoci", label: "繇辞" },
  { value: "annotations", label: "注解" }, { value: "keduan", label: "课断" }, { value: "yigui", label: "仪轨" },
];

// Reference lingqiSnapshot.js: the terms guide reading and never change the divination.
const CATEGORY_KEYWORDS: Record<string, string[]> = {
  general: [], career: ["求官", "仕", "禄位", "爵", "高迁", "迁官", "功名", "临官"],
  wealth: ["求财", "市贾", "田蚕", "财", "货", "渔猎"], marriage: ["婚姻", "婚", "嫁", "娶"],
  health: ["病", "疾", "医", "药", "瘥"], travel: ["行人", "远行", "出行", "行者", "未还", "当至", "未至"],
  lawsuit: ["官事", "讼", "狱", "囚", "系者", "刑"], home: ["家宅", "居家", "居宅", "宅", "移徙", "起造", "门户"],
};

interface SanCaiLayer {
  key: string;
  label: string;
  role: string;
  realm: string;
  value: number;
  xing: string;
}

interface SanCaiRelation {
  between: string;
  kind: string | null;
  label: string;
  gloss: string;
}

interface SanCaiStructure {
  layers: SanCaiLayer[];
  relations: SanCaiRelation[];
  yang: number;
  yin: number;
  tendency: string;
}

export function LingQiGuaDeck({ guaData, activeTab, setActiveTab, counts, visible, textMode, category, timeRows, wuDay, conclusionText }: {
  guaData: GuaInfo | null; activeTab: LingQiTab; setActiveTab: (tab: LingQiTab) => void;
  counts: number[]; visible: LingQiVisibility; textMode: "simplified" | "original"; category: string;
  timeRows: { label: string; value: string }[]; wuDay: boolean; conclusionText: string;
}) {
  const t = (value: string) => textMode === "simplified" ? lingqiToSimp(value) : value;
  const structure: SanCaiStructure | null = guaData ? (sanCaiOf(counts) as SanCaiStructure) : null;
  const card = (title: string, text: ReactNode, poetry = false) => <InspectorSection title={title} key={title}>
    <div className={poetry ? "lingqi-poetry" : "lingqi-reading-prose"}>{text || "本卦原书无此项内容。"}</div>
  </InspectorSection>;
  const rich = (body: string): ReactNode => {
    const words = textMode === "simplified" ? CATEGORY_KEYWORDS[category] || [] : [];
    if (!body || !words.length) return body;
    let at = 0;
    return body.split(new RegExp(`(${words.join("|")})`, "g")).map((part, index) => {
      const context = scriptWordAttrs(body, at);
      at += Array.from(part).length;
      if (!part) return null;
      return words.includes(part) ? <mark className="lingqi-category-mark" key={index} {...context}>{part}</mark>
        : <span key={index} {...context}>{part}</span>;
    });
  };
  const verse = (title: string, text: string, lines?: string[]) => card(title,
    text ? (lines?.length ? lines : splitVerse(text)).map((line: string, index: number) => <div key={index}>{line}</div>) : "", true);
  return <aside className="lingqi-deck" data-workbench-inspector="pane" aria-label="灵棋经卦辞">
    <h3 data-inspector-title>灵棋经卦辞</h3>
    <WorkbenchInfoTabs label="灵棋经卦辞" panelClassName="lingqi-reading-panel" value={activeTab} items={tabs} onChange={setActiveTab}>
      {activeTab === "yigui" ? <div className="lingqi-reading-sections">
        {card(t(LINGQI_RITUAL.making.title), t(LINGQI_RITUAL.making.text))}
        <InspectorSection title={t(LINGQI_RITUAL.rite.title)}>
          {LINGQI_RITUAL.rite.items.map((item: { label: string; text: string; note?: string }) =>
            <KeyValueRow key={item.label} layout="stacked" label={t(item.label)} value={[t(item.text), item.note && t(item.note)].filter(Boolean).join(" ")} />)}
        </InspectorSection>
        {card(t(LINGQI_RITUAL.sacrifice.title), t(`${LINGQI_RITUAL.sacrifice.text}\n${LINGQI_RITUAL.sacrifice.zhu}`))}
      </div> : !guaData || !structure ? <p data-inspector-status>尚无卦辞。可先查阅仪轨。</p> : <div className="lingqi-reading-sections">
        {activeTab === "overview" && <>
          <InspectorSection title="本卦">
            <div className="lingqi-reading-identity"><strong>第 {guaData.index} 卦 · {guaData.name}</strong>
              {guaData.xiang && <span>{guaData.xiang}之象</span>}
            </div>
            <KeyValueRow label="棋势" value={guaData.pattern} />
            {guaData.attr && <KeyValueRow label="格局" value={guaData.attr} />}
            {guaData.note && <p className="lingqi-reading-note">原书小注：{guaData.note}</p>}
          </InspectorSection>
          <InspectorSection title="三才结构" description="刘基后序口径">
            {structure.layers.map((layer) => <KeyValueRow key={layer.label} label={<>{layer.label} {layer.role} · {layer.realm}</>} value={<>{layer.value} 枚 · {t(layer.xing)}</>} />)}
            {structure.relations.filter((relation) => relation.kind).map((relation) => <p className="lingqi-reading-note" key={relation.between}>{relation.between} 成 {t(relation.label)} —— {t(relation.gloss)}</p>)}
            <p className="lingqi-reading-note">阳数 {structure.yang} 层 · 阴数 {structure.yin} 层 {t(structure.tendency)}</p>
          </InspectorSection>
          <InspectorSection title="占时">
            {timeRows.length ? timeRows.map(({ label, value }) => <KeyValueRow key={label} layout="stacked" label={label} value={value} />) : <p className="lingqi-reading-note">未提供完整起卦时间。</p>}
            {wuDay && <p data-inspector-status="warning">六戊日——六戊日不宜占卜（仅提示，不碍成卦）。</p>}
          </InspectorSection>
        </>}
        {activeTab === "yaoci" && <>{card("繇辞", rich(guaData.yaoci))}
          {visible.shi ? <>{verse("诗曰", guaData.duanshi, guaData.shiLines)}
            {guaData.shiEx && verse("又曰", guaData.shiEx, guaData.shiExLines)}</> : <p data-inspector-status>断诗显示已在参数中关闭。</p>}</>}
        {activeTab === "annotations" && <>{visible.yan && card("颜幼明注", rich(guaData.yanzhu))}{visible.he && card("何承天注", rich(guaData.hezhu))}
          {visible.chen && card("陈师凯解", rich(guaData.chenjie))}{visible.liu && card("刘伯温注", rich(guaData.liuzhu))}
          {!visible.yan && !visible.he && !visible.chen && !visible.liu && <p data-inspector-status>注家显示已在参数中全部关闭。</p>}</>}
        {activeTab === "keduan" && (visible.ke ? card("课断直决", rich(guaData.keduan)) : <p data-inspector-status>课断显示已在参数中关闭。</p>)}
      </div>}
    </WorkbenchInfoTabs>
    {conclusionText && <ResultToolbar className="result-tools lingqi-reading-tools" kind="lingqijing" conclusionText={conclusionText} hideRecalculate />}
  </aside>;
}
