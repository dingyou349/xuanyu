import {ArtsKv,ArtsTable} from "../arts/ArtsControls";
import {tibetanDateText,type EastAsiaModel} from "../../platform/eastasia/model";
import {MEWA_COLOR,rabjungText,EAST_ASIA_ANIMALS,EAST_ASIA_BRANCHES,ZURKHAI_RELATION,hexName,trigramName} from "../../platform/eastasia/eastAsiaArts.js";

type EastAsiaForceRow={label:string;value:string};
type EastAsiaSanmeiPillar={label:string;gz:string};
type EastAsiaSanmeiSegment={gan:string;days:number};
type EastAsiaSanmeiHidden={ruler?:string|null;rulerPos?:string|null;segments:EastAsiaSanmeiSegment[]};
type EastAsiaSanmeiYear={year:number;zhi:string};
type EastAsiaSanmeiRelation={a:string;b:string;kind:string;text:string};
type EastAsiaLoshuCell={label:string;active:boolean};
type EastAsiaLoshuRow={beforeBirth?:boolean;year:number;age:number;center:number|null;active:number|null;cells:EastAsiaLoshuCell[]};
type EastAsiaIchingRow={
  id:string;trigram:number;toUpper:boolean;house:number|null;
  degree:number;degreeMerged:number|null;
  sign_:number;signMerged:number|null;
  house_:number|null;houseMerged:number|null;
};

const MEWA_COLOR_MAP:Record<number,string>=MEWA_COLOR;
const mewa=(n:number)=>n?`${n} ${MEWA_COLOR_MAP[n]||""}`:"—";
const PLANETS:Record<string,string>={Sun:"太阳",Moon:"月亮",Mercury:"水星",Venus:"金星",Mars:"火星",Jupiter:"木星",Saturn:"土星"};

export function EastAsiaTables({model:m,tab}:{model:EastAsiaModel;tab:string}){
  const t=m.tibetan,d=t.date;
  if(tab==="tibetan")return <ArtsKv title="藏历藏占" rows={[
    ["出生藏历",tibetanDateText(d,true)],["年",`${t.year.element}${t.year.male?"阳":"阴"}${t.year.animal} · ${rabjungText(t.year)}`],
    ["曜日",`${t.weekday}曜`],["真太阳",`${d.trueSun.toFixed(2)}°`],["今日藏历",tibetanDateText(t.today,false)],
    ["流年八卦",m.parkha.year?`${m.parkha.year.gua} ${m.parkha.year.tib} · ${m.parkha.year.dir} · ${m.parkha.year.element}(${m.parkha.age} 岁)`:`${m.flowYear} 年早于出生(藏历生年 ${d.year} 年),没有流年八卦`],
    ["出生日八卦",`${m.parkha.day.gua} ${m.parkha.day.tib} · ${m.parkha.day.dir}`],["本命九宫",mewa(m.mewa.birth)],["当年九宫",mewa(m.mewa.year)],
    ["生命力 / 个人力",`${mewa(m.mewa.vitality)} / ${mewa(m.mewa.power)}`],["下降九宫",mewa(m.mewa.descending)],
    ["太阴日 / 历日九宫",`${mewa(m.mewa.lunarDay)} / ${mewa(m.mewa.calendarDay)}`],...(m.forces as EastAsiaForceRow[]).map(f=>[f.label,f.value]),
  ]}/>;
  if(tab==="zurkhai")return <>
    <ArtsKv title="蒙古 Zurkhai" rows={[
      ["年柱(立春换年)",`${m.zurkhai.yearGz||m.zurkhai.yearZhi} · ${EAST_ASIA_ANIMALS[EAST_ASIA_BRANCHES.indexOf(m.zurkhai.yearZhi)]||""}`],
      ["月柱(交节换月)",`${m.zurkhai.monthGz||m.zurkhai.monthZhi} · ${EAST_ASIA_ANIMALS[EAST_ASIA_BRANCHES.indexOf(m.zurkhai.monthZhi)]||""}`],
      ["相位",`${m.zurkhai.aspect}${m.zurkhai.relation?`(${m.zurkhai.relation})`:""}`],
    ]}/><p className="arts-note">相位 = 年支与月支在十二支环上相距几位再加一；同支记 0，没有 1。</p>
    <ArtsTable title="蒙古相位关系" headers={["相位","两支关系","本盘"]} rows={Object.entries(ZURKHAI_RELATION).map(([key,text])=>[key,String(text),Number(key)===m.zurkhai.aspect?"★ 本盘":""])}/>
  </>;
  if(tab==="sanmei"){
    if(!m.sanmei)return <p>算命学未算出。</p>;
    const hidden=m.sanmei.hidden as EastAsiaSanmeiHidden[];
    const pillars=m.sanmei.pillars as EastAsiaSanmeiPillar[];
    const years=m.sanmei.years as EastAsiaSanmeiYear[];
    const relations=m.sanmei.relations as EastAsiaSanmeiRelation[];
    return <>
      <ArtsTable title="算命学三柱" headers={["柱","干支","藏干","元","分段"]} rows={pillars.map((p,i)=>{
        const h=hidden[i];return[`${p.label}柱`,p.gz,h.ruler||"—",h.rulerPos||"",h.segments.map(s=>`${s.gan}${s.days}`).join(" ")];
      })}/><p className="arts-note">天中杀 {m.sanmei.tenchusatsu.join("")} · 近年 {years.map(y=>`${y.year}${y.zhi}`).join("、")||"—"}</p>
      {!!relations.length&&<p className="arts-note">{relations.map(r=>`${r.a}${r.b}${r.kind}(${r.text})`).join("；")}</p>}
    </>;
  }
  if(tab==="ninestar")return m.ninestar?<ArtsKv title="九星气学" rows={[
    ["本命星",`${m.ninestar.honmeiName}(立春年 ${m.ninestar.year})`],["月命星",m.ninestar.getsumeiName],
    ["日命星",m.ninestar.nichimeiName?`${m.ninestar.nichimeiName}${m.ninestar.nichimeiDun?`(${m.ninestar.nichimeiDun})`:""}`:"—"],
    ["日命星口径","离冬至最近的甲子起一白阳遁顺行，离夏至最近的甲子起九紫阴遁逆行，逐日连续；遇闰在甲午换遁"],
  ]}/>:<p>九星气学未算出。</p>;
  if(tab==="loshu")return <ArtsTable title="洛书流年" headers={["年","岁","中宫","当年数","所在格"]} rows={(m.loshu as EastAsiaLoshuRow[]).map(r=>r.beforeBirth?[r.year,"—","—","—","早于出生"]:[r.year,r.age,r.center,r.active,r.cells.find(c=>c.active)?.label||""])}/>;
  const ichingRows=m.iching.rows as EastAsiaIchingRow[];
  return ichingRows.length?<>
    <ArtsTable title="易卦星盘" headers={["星","度卦 → 合后","座卦 → 合后","宫卦 → 合后"]}
      rows={Object.keys(PLANETS).map(id=>ichingRows.find(r=>r.id===id)).filter((r):r is EastAsiaIchingRow=>Boolean(r)).map(r=>[
        `${PLANETS[r.id]||r.id} ${trigramName(r.trigram)}${r.toUpper?"上":"下"}${r.house?` · ${r.house} 宫`:""}`,
        `${hexName(r.degree)} → ${hexName(r.degreeMerged)}`,`${hexName(r.sign_)} → ${hexName(r.signMerged)}`,r.house_?`${hexName(r.house_)} → ${hexName(r.houseMerged)}`:"—",
      ])}/><p className="arts-note">易卦推运：今日环位 {m.iching.progression.position}，{hexName(m.iching.progression.hexagram)}</p>
  </>:<p role="status" className="arts-notice">本命星位未算出，易卦星盘未出。其余五页可继续查看。</p>;
}
