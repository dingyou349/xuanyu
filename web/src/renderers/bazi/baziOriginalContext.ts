import {
  asRecord,
  getFourPillar,
  getPillarGanziText,
  getStemNode,
  isRecord,
  type BaZiPillarKey,
  type BaZiResultData,
  type BaZiStemBranchNode,
} from "./baziTypes";

/**
 * Bridge for legacy saved PCs and the REAL original Windows -> Rust UI result.
 * Original bazi gender values are "Female"/"Male"; input uses numeric 0/1.
 */
export function baziGenderLabel(value:unknown):"坤造"|"乾造"|"未知"{
 if(value===0||value==="0"||value==="Female"||value==="female"||value==="坤造"||value==="女")return "坤造";
 if(value===1||value==="1"||value==="Male"||value==="male"||value==="乾造"||value==="男")return "乾造";
 return "未知";
}
function getPillarGanzi(p:unknown):string{
 return getPillarGanziText(p);
}
export function baziRealResult(result:unknown):BaZiResultData|undefined{
 const rec=asRecord(result);
 if(!rec)return undefined;
 const nested=asRecord(rec.bazi);
 if(nested&&isRecord(nested.fourColumns))return nested as BaZiResultData;
 return rec as BaZiResultData;
}
const SOURCE_PILLARS:readonly [BaZiPillarKey,string][]=[
 ["year","年柱"],["month","月柱"],["day","日柱"],["time","时柱"],
 ["tai","胎元"],["ming","命宫"],["shen","身宫"]
];
export function baziOriginalContextLines(result:unknown):string[]{
 const b=baziRealResult(result);
 const four=b?.fourColumns;
 if(!four||!(["year","month","day","time"] as const).some(k=>!!getPillarGanzi(four[k])))
  return [];
 const lines:string[]=[];
 const rawRec=asRecord(result);
 const sex=baziGenderLabel(b.gender??rawRec?.gender);
 if(sex!=="未知")lines.push("· 命造："+sex);
 for(const [key,label] of SOURCE_PILLARS){
  const p=getFourPillar(four,key);const gz=getPillarGanzi(p);
  if(!gz||!p)continue;
  const rel=key==="day"?"日元":getStemNode(p)?.relative||"";
  const cg=Array.isArray(p.stemInBranch)?
   p.stemInBranch.map((s:BaZiStemBranchNode)=>String(s.cell||"")+(s.relative||"")).filter(Boolean).join("、"):"";
  lines.push("· "+label+"："+gz+(rel?"（"+rel+"）":"")+
   (p.naying?"，纳音 "+p.naying:"")+
   (p.nayingPhase?"，纳音长生 "+p.nayingPhase:"")+
   (cg?"，藏干 "+cg:""));
 }
 if(four.ming12?.zhi)lines.push("· 串宫："+four.ming12.zhi);
 const stat=b.wuxingStat;
 if(Array.isArray(stat?.scores)){
  lines.push("· 五行力量："+stat.scores.map((s)=>s.label+
   " "+s.score+"分／"+s.percent+"%").join("；"));
 }
 if(stat?.dayMaster?.verdict)
  lines.push("· 日主强弱："+stat.dayMaster.verdict+
   (stat.dayMaster.samePercent!==undefined?
    "（同党 "+stat.dayMaster.samePercent+"%）":""));
 const gy=b.gejuYongShen;
 if(gy?.geju?.name)lines.push("· 月令格局："+gy.geju.name+
  (gy.geju.via?"，取格依据 "+gy.geju.via:""));
 if(gy?.chengBai?.verdict)lines.push("· 格局成败："+gy.chengBai.verdict+
  (gy.chengBai.reason?"，"+gy.chengBai.reason:""));
 if(Array.isArray(gy?.schools)){
  for(const school of gy.schools){
   lines.push("· "+school.school+"：喜 "+
    (Array.isArray(school.xi)&&school.xi.length?school.xi.join("、"):"—")+
    "，忌 "+(Array.isArray(school.ji)&&school.ji.length?school.ji.join("、"):"—")+
    (school.note?"（"+school.note+"）":""));
  }
 }
 if(gy?.tiaohou?.primary)lines.push("· 调候用神："+gy.tiaohou.primary+
  (gy.tiaohou.climate?"，气候 "+gy.tiaohou.climate:""));
 const fen=b.fenYe;
 if(fen?.ruler?.gan)lines.push("· 月令司令："+fen.ruler.gan+
  "（"+(fen.ruler.pos||"")+"，节后 "+fen.daysAfterJie+"日）");
 if(b.directInfo)lines.push("· 起运说明："+b.directInfo);
 if(b.directTime)lines.push("· 交运时刻："+b.directTime);
 return lines;
}
export function baziOriginalLuckLines(result:unknown):string[]{
 const b=baziRealResult(result);
 const lines:string[]=[];
 if(b?.directInfo)lines.push("· 起运："+b.directInfo);
 if(b?.directTime)lines.push("· 交运："+b.directTime);
 const dirs=Array.isArray(b?.direction)?b.direction:[];
 for(const d of dirs){
  const gz=getPillarGanzi(d.mainDirect)||getPillarGanzi(d);
  if(!gz)continue;
  const start=Number.isInteger(d.startYear)?d.startYear:null;
  const end=Number.isInteger(d.endYear)?d.endYear:null;
  const age=Number.isFinite(d.age)?d.age:null;
  const mainStem=getStemNode(d.mainDirect);
  lines.push("· "+(age===null?"":age+"岁，")+
   (start===null?"":start+"年"+(end===null?"":"至"+end+"年")+"，")+
   "大运 "+gz+
   (mainStem?.relative?"（"+mainStem.relative+"）":""));
 }
 return lines;
}
