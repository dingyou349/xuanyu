/** From unchanged Windows baziShenShaLocal.js SHENSHA_GROUP_TAGS.
 * Nature (ji/xiong) and source (yue/ri) are orthogonal filters. */
const tags:Record<string,string[]>={
 "天乙贵人":["ji"],"太极贵人":["ji"],"文昌贵人":["ji"],"国印贵人":["ji"],"福星贵人":["ji"],
 "天德贵人":["ji","yue"],"月德贵人":["ji","yue"],"天德合":["ji","yue"],"月德合":["ji","yue"],
 "德秀贵人":["ji","yue"],"天医":["ji","yue"],"地医":["ji","yue"],"天马":["ji","yue"],
 "天喜":["ji"],"红鸾":["ji"],"金舆":["ji"],"三奇":["ji"],
 "学堂":["ji","ri"],"词馆":["ji","ri"],"禄神":["ji","ri"],"暗禄":["ji","ri"],
 "驿马":["ji"],"将星":["ji"],"华盖":["ji"],
 "羊刃":["xiong","ri"],"红艳":["xiong","ri"],"流霞":["xiong","ri"],
 "沐浴":["xiong","ri"],"八专":["xiong","ri"],
 "劫煞":["xiong"],"灾煞":["xiong"],"亡神":["xiong"],"桃花":["xiong"],
 "孤辰":["xiong"],"寡宿":["xiong"],"病符":["xiong"],"小耗":["xiong"],"大耗":["xiong"],
 "太岁":["xiong"],"丧门":["xiong"],"吊客":["xiong"],"破碎":["xiong"],
 "血支":["xiong","yue"],"月厌":["xiong","yue"],"月破":["xiong","yue"],
 "阴差阳错":["xiong","ri"],"十恶大败":["xiong","ri"],
 "九丑":["xiong","ri"],"四废":["xiong","ri"]
};
export type BaZiShenShaGroups=Partial<Record<"ji"|"xiong"|"yue"|"ri",boolean>>;
export function filterBaziShenShaByGroups(names:string[],groups?:BaZiShenShaGroups):string[]{
 if(!Array.isArray(names)||!names.length||!groups)return names;
 if(["ji","xiong","yue","ri"].every(k=>groups[k as keyof BaZiShenShaGroups]!==false))return names;
 const dimOk=(all:string[],dim:string[])=>{
  const own=all.filter(t=>dim.includes(t));
  return !own.length||own.some(t=>groups[t as keyof BaZiShenShaGroups]!==false);
 };
 return names.filter(name=>{
  const t=tags[name];
  return !t||(dimOk(t,["ji","xiong"])&&dimOk(t,["yue","ri"]));
 });
}
