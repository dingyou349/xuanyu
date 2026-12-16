import { FieldSelect } from "@/components/shared";
import React, {useEffect, useState} from "react";
import {
  LEGACY_ZS_BRANCHES, LEGACY_ZS_STEMS, LEGACY_ZS_TYPES,
  getLegacyZhangSheng,
} from "./baziLegacyZhangShengSource";
import {filterBaziShenShaByGroups} from "./baziShenShaGroupsSource";
import { legacyNodeGods, legacyPillarGanzi } from "./baziLegacyLuckOriginalSource";
import type {BaZiOpt} from "./settings/baziSettingsConstants";
import {
  getBranchNode,
  getFourPillar,
  getStemNode,
  type BaZiFourColumns,
  type BaZiPillarKey,
} from "./baziTypes";

const PILLARS = [
  ["tai","胎元"],["year","年柱"],["month","月柱"],["day","日柱"],["time","时柱"],
] as const;
const GODS_PILLARS = [
  ["year","年柱"],["month","月柱"],["day","日柱"],["time","时柱"],
  ["tai","胎元"],["ming","命宫"],["shen","身宫"],
] as const;
const GUA_TYPES = [["gua64","本卦"],["huGua","互卦"],["tongGua","旁通卦"]] as const;
type GuaType = typeof GUA_TYPES[number][0];

/** PC BaZiZhangSheng.js: independent type+stem pickers; nayin ignores type. */
export function BaZiLegacyZhangShengPanel() {
  const [type,setType]=useState(0);
  const [stem,setStem]=useState<string>("甲");
  return <div className="xuanyu-bazi-legacy-zhangsheng">
    <div className="xuanyu-bazi-legacy-form-row">
      <FieldSelect label="十二长生算法" value={type} onChange={setType}
        options={LEGACY_ZS_TYPES.map((label,i)=>({value:i,label}))}/>
      <FieldSelect label="天干与纳音五行" value={stem} onChange={setStem}
        options={LEGACY_ZS_STEMS.map(name=>({value:name,label:name}))}/>
    </div>
    <div className="xuanyu-bazi-legacy-zhangsheng-grid" aria-label="十二地支长生状态">
      {LEGACY_ZS_BRANCHES.map(zi=><div key={zi} className="xuanyu-bazi-legacy-zhangsheng-cell">
        <strong>{zi}</strong><span>{getLegacyZhangSheng(stem,zi,type)}</span>
      </div>)}
    </div>
  </div>;
}
/** Gua glyph lines are sourced strictly from original gua64/huGua/tongGua .yao. */
export function BaZiLegacyGuaPanel({four}: {four:BaZiFourColumns|null|undefined}) {
  const [pillarKey,setPillarKey]=useState<BaZiPillarKey>("day");
  const [guaType,setGuaType]=useState<GuaType>("gua64");
  useEffect(()=>{setPillarKey("day");setGuaType("gua64");},[
    four?.year?.ganzi,four?.month?.ganzi,four?.day?.ganzi,four?.time?.ganzi
  ]);
  const choices=PILLARS.filter(([key])=>Boolean(getFourPillar(four,key)?.gua64));
  const selected: BaZiPillarKey | "" =choices.some(([key])=>key===pillarKey) ? pillarKey : (choices[0]?.[0] || "");
  const pillar=selected?getFourPillar(four,selected):null;
  const gua=pillar?.[guaType];
  const yaos=Array.isArray(gua?.yao) && gua.yao.length===6 && gua.yao.every((n)=>n===0||n===1)
    ? (gua.yao as readonly (0|1)[]):null;
  if (!choices.length) return <p className="xuanyu-bazi-legacy-empty">源结果未提供卦象</p>;
  return <section className="xuanyu-bazi-legacy-gua">
    <div className="xuanyu-bazi-legacy-form-row">
      <FieldSelect label="选择柱卦" value={selected} onChange={(v)=>setPillarKey(v as BaZiPillarKey)}
        options={choices.map(([key,label])=>{
          const col=getFourPillar(four,key);
          return {value:key,
            label:`${label}－${legacyPillarGanzi(col)}－${col?.gua64?.abrname || col?.gua64?.name || ""}`};
        })}/>
      <FieldSelect label="选择卦型" value={guaType} onChange={setGuaType}
        options={GUA_TYPES.map(([key,label])=>({value:key,label}))}/>
    </div>
    <div className="xuanyu-bazi-legacy-gua-result">
      <div>
        <h3>{gua?.abrname || gua?.name || "—"}</h3>
        <p>{legacyPillarGanzi(pillar)} · {GUA_TYPES.find(([k])=>k===guaType)?.[1]}</p>
        {gua?.desc && <p>{gua?.url ? <a href={gua.url} rel="noreferrer" target="_blank">{gua.desc}</a> : gua.desc}</p>}
        <p>天干卦：{getStemNode(pillar)?.gua?.name || "—"} · 地支卦：{getBranchNode(pillar)?.gua?.name || "—"}</p>
      </div>
      {yaos ? <div className="xuanyu-bazi-legacy-hexagram" aria-label={`${gua?.name || ""}六爻卦象`}>
        {yaos.toReversed().map((n,i)=><div key={i} className={"xuanyu-bazi-legacy-yao"+(n?" is-yang":" is-yin")}>
          {n ? <span/> : <><span/><span/></>}
        </div>)}
      </div>:<p className="xuanyu-bazi-legacy-empty">当前卦无原始六爻数据</p>}
    </div>
  </section>;
}
const GODS_GROUPS = [
  ["整柱","self"],["天干","stem"],["地支","branch"],
] as const;
/** PC Gods.js shows 3 scoped good/neutral/bad collections + independent 太岁. */
export function BaZiLegacyGodsPanel({four,opt}: {four:BaZiFourColumns|null|undefined;opt?:BaZiOpt}) {
  if(opt?.showShenSha===false) return <p className="xuanyu-bazi-legacy-empty">神煞显示已关闭</p>;
  return <div className="xuanyu-bazi-legacy-card-list xuanyu-bazi-legacy-gods">
    {GODS_PILLARS.map(([key,title])=>{
      const pillar=getFourPillar(four,key);
      if(!pillar && !["year","month","day","time"].includes(key)) return null;
      const rows=GODS_GROUPS.map(([label,scope])=>
        [label,legacyNodeGods(scope==="self"?pillar:pillar?.[scope],opt)] as const
      ).filter(([,list])=>list.length>0);
      const branchNode=getBranchNode(pillar);
      const taisui=filterBaziShenShaByGroups(
        Array.isArray(branchNode?.taisuiGods)?branchNode.taisuiGods:[],opt?.shenshaGroups
      );
      return <section key={key}>
        <h3>{title}</h3>
        {rows.map(([label,items])=><p key={label} className="xuanyu-bazi-legacy-gods-row">
          <strong>{label}：</strong>{items.join("　")}
        </p>)}
        {taisui.length>0 && <p className="xuanyu-bazi-legacy-gods-row">
          <strong>太岁：</strong>{taisui.join("　")}
        </p>}
        {!rows.length&&!taisui.length && <p>—</p>}
      </section>;
    })}
  </div>;
}
