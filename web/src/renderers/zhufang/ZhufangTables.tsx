import {ArtsKv,ArtsTable} from "../arts/ArtsControls";
import {MAYAN_CORRELATIONS,mayanDate,gregorianToJdn,HD_TYPE_CN,HD_AUTHORITY_CN,HD_PROFILE_CN,HD_DEFINITION_CN,HD_CENTER_CN,HD_POINT_CN,SPIRIT_POINT_CN} from "../../platform/zhufang/model";
import type {LocalZhufangModel,ZhufangRemote} from "../../platform/zhufang/model";
import type {ZhufangSettings} from "../../platform/eastasia/settings";

interface HumanDesignChannel{gates:number[]}
interface HumanDesignPoint{id:string;gate:number;line:number}
interface HumanDesignData{
  type:string;
  authority:string;
  profile:number[];
  definition:number;
  cross:number[];
  defined:string[];
  channels:HumanDesignChannel[];
  personality:HumanDesignPoint[];
  design:HumanDesignPoint[];
}
interface SpiritLetter{glyph:string;name:string;index:number}
interface SpiritIbnEzraPoint{id:string;letter:SpiritLetter|null}
interface SpiritHouseRow{house?:number;almuten:string;score:number;letter:SpiritLetter}
interface SpiritNamesData{
  ibnEzra:SpiritIbnEzraPoint[];
  eleventh:SpiritHouseRow;
  quadrantRows:SpiritHouseRow[];
}

const PLANETS:Record<string,string>={Sun:"太阳",Moon:"月亮",Mercury:"水星",Venus:"金星",Mars:"火星",Jupiter:"木星",Saturn:"土星"};
const HD_TYPE_MAP:Record<string,string>=HD_TYPE_CN;
const HD_AUTHORITY_MAP:Record<string,string>=HD_AUTHORITY_CN;
const HD_PROFILE_MAP:Record<number,string>=HD_PROFILE_CN;
const HD_DEFINITION_MAP:Record<number,string>=HD_DEFINITION_CN;
const HD_CENTER_MAP:Record<string,string>=HD_CENTER_CN;
const HD_POINT_MAP:Record<string,string>=HD_POINT_CN;
const SPIRIT_POINT_MAP:Record<string,string>=SPIRIT_POINT_CN;

export function ZhufangTables({local,remote,settings}:{local:LocalZhufangModel|null;remote?:ZhufangRemote;settings:ZhufangSettings}){
  const m=local?.mayan,ds=local?.dreamspell;
  const hd=remote?.humanDesign as HumanDesignData|null|undefined;
  const sn=remote?.spiritNames as SpiritNamesData|null|undefined;
  const tab=settings.tab;
  if(tab==="mayan")return m&&local?<>
    <ArtsKv title="玛雅历" rows={[
      ["长历",m.longCountText],["卓尔金",`${m.tzolkin.number} ${m.tzolkin.name}`],["哈布",`${m.haab.day} ${m.haab.name}`],
      ["历轮",`${m.tzolkin.number} ${m.tzolkin.name.split(" ")[0]} ${m.haab.day} ${m.haab.name}`],["十三日组",`${m.trecena.name} 组第 ${m.trecena.day} 日`],
      ["九夜神",`G${m.lordOfNight}`],["长历日数",m.days],["儒略日数",gregorianToJdn(local.y,local.mo,local.d)],["关联常数",settings.mayanCorrelation],
    ]}/><ArtsTable title="关联常数对照" headers={["常数","长历","卓尔金","哈布","夜神"]} rows={MAYAN_CORRELATIONS.map((c:number)=>{
      const x=mayanDate(gregorianToJdn(local.y,local.mo,local.d),c);return[`${c}${c===settings.mayanCorrelation?" ★":""}`,x.longCountText,`${x.tzolkin.number} ${x.tzolkin.name.split(" ")[0]}`,`${x.haab.day} ${x.haab.name}`,`G${x.lordOfNight}`];
    })}/>
  </>:<p className="arts-notice">{local?"公元前日期不排玛雅历。":"出生日期无效，玛雅历未算出。"}</p>;
  if(tab==="dreamspell")return ds?<ArtsKv title="十三月亮历" rows={[
    ["Kin",ds.kin],["调性",`${ds.tone} ${ds.toneName}`],["图腾",`${ds.seal} ${ds.sealName}`],["波符",`Kin ${ds.wavespell.kin} ${ds.wavespell.sealName}`],
    ["十三月亮历日期",ds.moonDate.special||`${ds.year} 年第 ${ds.moonDate.moon} 月第 ${ds.moonDate.day} 日`],
  ]}/>:<p className="arts-notice">{local?"公元前日期不排十三月亮历。":"出生日期无效，十三月亮历未算出。"}</p>;
  if(tab==="hd")return hd?<>
    <ArtsKv title="人类图要点" rows={[
      ["类型",HD_TYPE_MAP[hd.type]||hd.type],["内在权威",HD_AUTHORITY_MAP[hd.authority]||hd.authority],
      ["人生角色",`${hd.profile.join("/")} ${hd.profile.map(n=>HD_PROFILE_MAP[n]).join(" / ")}`],["定义",HD_DEFINITION_MAP[hd.definition]||""],
      ["轮回交叉",`${hd.cross[0]}/${hd.cross[1]} | ${hd.cross[2]}/${hd.cross[3]}`],["有定义中心",hd.defined.map(c=>HD_CENTER_MAP[c]||c).join("、")||"无"],["通道",hd.channels.map(c=>c.gates.join("-")).join("、")||"无"],
    ]}/><ArtsTable title="个人与设计" headers={["点","个人","设计"]} rows={hd.personality.map((p,i)=>[HD_POINT_MAP[p.id]||p.id,`${p.gate}.${p.line}`,`${hd.design[i].gate}.${hd.design[i].line}`])}/>
  </>:<p role="status" className="arts-notice">人类图未算出；可在参数中重算。玛雅历和十三月亮历可继续查看。</p>;
  return sn?<>
    <ArtsTable title="灵名五要点" headers={["要点","字母"]} rows={sn.ibnEzra.map(p=>[SPIRIT_POINT_MAP[p.id]||p.id,p.letter?`${p.letter.glyph} ${p.letter.name}(${p.letter.index})`:"—"])}/>
    <ArtsTable title="灵名宫主评分" headers={["宫","度数主星","分","字母"]} rows={[sn.eleventh,...sn.quadrantRows].map((p,i)=>[i===0?"11":String(p.house),PLANETS[p.almuten]||p.almuten,p.score,`${p.letter.glyph} ${p.letter.name}`])}/>
  </>:<p role="status" className="arts-notice">灵名字母未算出；可在参数中重算。玛雅历和十三月亮历可继续查看。</p>;
}
