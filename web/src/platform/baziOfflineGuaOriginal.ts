/** Source port of Windows baziLunarLocal.js TRIGRAMS, GAN_GUA, ZHI_GUA,
 * makeGua, makeHuGua and makeTongGua (lines 199-218, 456-501).
 * Six yao run from bottom/初 to top/上; 1 denotes 阳.
 */
const TRIGRAMS={
  "乾":{name:"乾",yao:[1,1,1]}, "兑":{name:"兑",yao:[1,1,0]},
  "离":{name:"离",yao:[1,0,1]}, "震":{name:"震",yao:[1,0,0]},
  "巽":{name:"巽",yao:[0,1,1]}, "坎":{name:"坎",yao:[0,1,0]},
  "艮":{name:"艮",yao:[0,0,1]}, "坤":{name:"坤",yao:[0,0,0]},
} as const;
type Trigram=typeof TRIGRAMS[keyof typeof TRIGRAMS];
// v3.16.0: 天干按纳甲（《钦定协纪辨方书》卷一〈纳甲〉）、地支按二十四方位（《御定星历考原》卷一）。
const GAN_GUA:Record<string,Trigram>={
  "甲":TRIGRAMS.乾,"乙":TRIGRAMS.坤,"丙":TRIGRAMS.艮,
  "丁":TRIGRAMS.兑,"戊":TRIGRAMS.坎,"己":TRIGRAMS.离,
  "庚":TRIGRAMS.震,"辛":TRIGRAMS.巽,"壬":TRIGRAMS.乾,"癸":TRIGRAMS.坤,
};
const ZHI_GUA:Record<string,Trigram>={
  "子":TRIGRAMS.坎,"丑":TRIGRAMS.艮,"寅":TRIGRAMS.艮,
  "卯":TRIGRAMS.震,"辰":TRIGRAMS.巽,"巳":TRIGRAMS.巽,
  "午":TRIGRAMS.离,"未":TRIGRAMS.坤,"申":TRIGRAMS.坤,
  "酉":TRIGRAMS.兑,"戌":TRIGRAMS.乾,"亥":TRIGRAMS.乾,
};
function fromYao(three:readonly number[]):Trigram {
  return Object.values(TRIGRAMS).find(t=>t.yao.every((n,i)=>n===three[i])) || TRIGRAMS.乾;
}
function guaFromYao(yao:number[]){
  const down=fromYao(yao.slice(0,3)),up=fromYao(yao.slice(3,6));
  const name=up.name+down.name;
  return {name,abrname:name,desc:"",url:"",yao};
}
const GAN_GUA_FANGWEI:Record<string,Trigram>={
  "甲":TRIGRAMS.震,"乙":TRIGRAMS.震,"丙":TRIGRAMS.离,"丁":TRIGRAMS.离,
  "庚":TRIGRAMS.兑,"辛":TRIGRAMS.兑,"壬":TRIGRAMS.坎,"癸":TRIGRAMS.坎,
};
const SPRING_SUMMER_ZHI=new Set(["寅","卯","辰","巳","午","未"]);
export function fangweiStemTrigram(gan:string,seasonZhi?:string):Trigram|null {
  if(gan==="戊") return SPRING_SUMMER_ZHI.has(seasonZhi||"")?TRIGRAMS.巽:TRIGRAMS.乾;
  if(gan==="己") return SPRING_SUMMER_ZHI.has(seasonZhi||"")?TRIGRAMS.坤:TRIGRAMS.艮;
  return GAN_GUA_FANGWEI[gan]||null;
}
export function baziOriginalPillarGua(gan:string,zhi:string,guaScheme?:"najia"|"fangwei",seasonZhi?:string) {
  const up=(guaScheme==="fangwei"?fangweiStemTrigram(gan,seasonZhi):null)||GAN_GUA[gan]||TRIGRAMS.乾;
  const down=ZHI_GUA[zhi]||TRIGRAMS.坤;
  const yao=[...down.yao,...up.yao];
  return {
    stemGua:up,branchGua:down,
    gua64:guaFromYao(yao),
    huGua:guaFromYao([...yao.slice(1,4),...yao.slice(2,5)]),
    tongGua:guaFromYao(yao.map(n=>n?0:1)),
    huGuaUp:up,huGuaDown:down,
  };
}
