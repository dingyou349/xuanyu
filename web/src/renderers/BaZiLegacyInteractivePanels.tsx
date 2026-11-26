import { XQSelect } from "@/components/xq-ui";
import React, {useEffect, useState} from "react";
import {
  LEGACY_ZS_BRANCHES, LEGACY_ZS_STEMS, LEGACY_ZS_TYPES,
  getLegacyZhangSheng,
} from "./baziLegacyZhangShengSource";
import {filterBaziShenShaByGroups} from "./baziShenShaGroupsSource";
import type {BaZiOpt} from "./baziSettings/baziSettingsConstants";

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
  return <div className="horosa-bazi-legacy-zhangsheng">
    <div className="horosa-bazi-legacy-form-row">
      <XQSelect label="十二长生算法" value={type} onChange={setType}
        options={LEGACY_ZS_TYPES.map((label,i)=>({value:i,label}))}/>
      <XQSelect label="天干与纳音五行" value={stem} onChange={setStem}
        options={LEGACY_ZS_STEMS.map(name=>({value:name,label:name}))}/>
    </div>
    <div className="horosa-bazi-legacy-zhangsheng-grid" aria-label="十二地支长生状态">
      {LEGACY_ZS_BRANCHES.map(zi=><div key={zi} className="horosa-bazi-legacy-zhangsheng-cell">
        <strong>{zi}</strong><span>{getLegacyZhangSheng(stem,zi,type)}</span>
      </div>)}
    </div>
  </div>;
}
/** Gua glyph lines are sourced strictly from original gua64/huGua/tongGua .yao. */
export function BaZiLegacyGuaPanel({four}: {four:any}) {
  const [pillarKey,setPillarKey]=useState<string>("day");
  const [guaType,setGuaType]=useState<GuaType>("gua64");
  useEffect(()=>{setPillarKey("day");setGuaType("gua64");},[
    four?.year?.ganzi,four?.month?.ganzi,four?.day?.ganzi,four?.time?.ganzi
  ]);
  const choices=PILLARS.filter(([key])=>Boolean(four?.[key]?.gua64));
  const selected=choices.some(([key])=>key===pillarKey) ? pillarKey : (choices[0]?.[0] || "");
  const pillar=selected?four?.[selected]:null;
  const gua=pillar?.[guaType];
  const yaos=Array.isArray(gua?.yao) && gua.yao.length===6 && gua.yao.every((n:any)=>n===0||n===1)
    ? (gua.yao as (0|1)[]):null;
  if (!choices.length) return <p className="horosa-bazi-legacy-empty">源结果未提供卦象</p>;
  return <section className="horosa-bazi-legacy-gua">
    <div className="horosa-bazi-legacy-form-row">
      <XQSelect label="选择柱卦" value={selected} onChange={setPillarKey}
        options={choices.map(([key,label])=>({value:key,
          label:`${label}－${pillarGanzi(four[key])}－${four[key].gua64?.abrname || four[key].gua64?.name || ""}`}))}/>
      <XQSelect label="选择卦型" value={guaType} onChange={setGuaType}
        options={GUA_TYPES.map(([key,label])=>({value:key,label}))}/>
    </div>
    <div className="horosa-bazi-legacy-gua-result">
      <div>
        <h3>{gua?.abrname || gua?.name || "—"}</h3>
        <p>{pillarGanzi(pillar)} · {GUA_TYPES.find(([k])=>k===guaType)?.[1]}</p>
        {gua?.desc && <p>{gua?.url ? <a href={gua.url} rel="noreferrer" target="_blank">{gua.desc}</a> : gua.desc}</p>}
        <p>天干卦：{pillar?.stem?.gua?.name || "—"} · 地支卦：{pillar?.branch?.gua?.name || "—"}</p>
      </div>
      {yaos ? <div className="horosa-bazi-legacy-hexagram" aria-label={`${gua?.name || ""}六爻卦象`}>
        {[...yaos].reverse().map((n,i)=><div key={i} className={"horosa-bazi-legacy-yao"+(n?" is-yang":" is-yin")}>
          {n ? <span/> : <><span/><span/></>}
        </div>)}
      </div>:<p className="horosa-bazi-legacy-empty">当前卦无原始六爻数据</p>}
    </div>
  </section>;
}
function pillarGanzi(p:any):string {
  return p?.ganzi || p?.ganZhi || ((p?.stem?.cell||"")+(p?.branch?.cell||""));
}
const GODS_GROUPS = [
  ["整柱","self"],["天干","stem"],["地支","branch"],
] as const;
function godList(node:any,opt?:BaZiOpt):string[] {
  const collected=["goodGods","neutralGods","badGods"].flatMap(key=>
    Array.isArray(node?.[key]) ? node[key] : []);
  return filterBaziShenShaByGroups(
    collected.filter((x:any):x is string=>typeof x==="string"&&x.length>0),opt?.shenshaGroups
  );
}
/** PC Gods.js shows 3 scoped good/neutral/bad collections + independent 太岁. */
export function BaZiLegacyGodsPanel({four,opt}: {four:any;opt?:BaZiOpt}) {
  if(opt?.showShenSha===false) return <p className="horosa-bazi-legacy-empty">神煞显示已关闭</p>;
  return <div className="horosa-bazi-legacy-card-list horosa-bazi-legacy-gods">
    {GODS_PILLARS.map(([key,title])=>{
      const pillar=four?.[key];
      if(!pillar && !["year","month","day","time"].includes(key)) return null;
      const rows=GODS_GROUPS.map(([label,scope])=>
        [label,godList(scope==="self"?pillar:pillar?.[scope],opt)] as const
      ).filter(([,list])=>list.length>0);
      const taisui=filterBaziShenShaByGroups(
        Array.isArray(pillar?.branch?.taisuiGods)?pillar.branch.taisuiGods:[],opt?.shenshaGroups
      );
      return <section key={key}>
        <h3>{title}</h3>
        {rows.map(([label,items])=><p key={label} className="horosa-bazi-legacy-gods-row">
          <strong>{label}：</strong>{items.join("　")}
        </p>)}
        {taisui.length>0 && <p className="horosa-bazi-legacy-gods-row">
          <strong>太岁：</strong>{taisui.join("　")}
        </p>}
        {!rows.length&&!taisui.length && <p>—</p>}
      </section>;
    })}
  </div>;
}
