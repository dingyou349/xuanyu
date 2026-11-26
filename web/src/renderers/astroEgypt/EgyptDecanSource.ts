/** True original 36-decan source data from Windows divination/data/egyptianData.js:37–74.
 * Original decan ruler, name and anchor algorithms; no approximated 36-row list. */
export const EGYPT_DECANS = [
	{ greek: 1,  signId: 'aries',       decanInSign: 1, range: '0–10°',    ancient: 28, egyptName: 'Khent-kheru',            copticGreek: 'Xont-har',     hermesName: 'Chenlachori', star: '待核', face: 'Mars',    tarotSuit: 'wands',  tarotPip: 2,  tarotTitle: '支配 Dominion',      tarotMeaning: '开创、意志、掌控' },
	{ greek: 2,  signId: 'aries',       decanInSign: 2, range: '10–20°',   ancient: 29, egyptName: 'Qeṭ',                    copticGreek: 'Xont-χre',     hermesName: 'Chontaret',   star: '待核', face: 'Sun',     tarotSuit: 'wands',  tarotPip: 3,  tarotTitle: '既得之力 Virtue',    tarotMeaning: '远见、合作有成' },
	{ greek: 3,  signId: 'aries',       decanInSign: 3, range: '20–30°',   ancient: 30, egyptName: 'Sasaqeṭ',                copticGreek: 'Si-ket',       hermesName: 'Siket',       star: '待核', face: 'Venus',   tarotSuit: 'wands',  tarotPip: 4,  tarotTitle: '完成 Completion',    tarotMeaning: '和谐、安顿、阶段达成' },
	{ greek: 4,  signId: 'taurus',      decanInSign: 1, range: '30–40°',   ancient: 31, egyptName: 'Ārt',                    copticGreek: 'Xau',          hermesName: 'Soou',        star: '待核', face: 'Mercury', tarotSuit: 'coins',  tarotPip: 5,  tarotTitle: '物质忧虑 Worry',     tarotMeaning: '匮乏、不安、被排斥' },
	{ greek: 5,  signId: 'taurus',      decanInSign: 2, range: '40–50°',   ancient: 32, egyptName: 'Khau',                   copticGreek: 'Arat',         hermesName: 'Aron',        star: '待核', face: 'Moon',    tarotSuit: 'coins',  tarotPip: 6,  tarotTitle: '物质成功 Success',   tarotMeaning: '给予/获得、流通' },
	{ greek: 6,  signId: 'taurus',      decanInSign: 3, range: '50–60°',   ancient: 33, egyptName: 'Remen-ḥeru-an-Saḥ',      copticGreek: 'Remen-hare',   hermesName: 'Rhomenos',    star: '猎户 Saḥ 之肩臂', face: 'Saturn', tarotSuit: 'coins', tarotPip: 7, tarotTitle: '失败 Failure',       tarotMeaning: '停滞、怀疑、收成未达' },
	{ greek: 7,  signId: 'gemini',      decanInSign: 1, range: '60–70°',   ancient: 34, egyptName: 'Mestcher-Saḥ',           copticGreek: 'Θosalk',       hermesName: 'Xocha',       star: '猎户 Saḥ 相关', face: 'Jupiter', tarotSuit: 'swords', tarotPip: 8, tarotTitle: '受阻 Interference',  tarotMeaning: '束缚、进退失据' },
	{ greek: 8,  signId: 'gemini',      decanInSign: 2, range: '70–80°',   ancient: 35, egyptName: 'Remen-kher-Saḥ',         copticGreek: 'Uaret',        hermesName: 'Ouari',       star: '猎户 Saḥ 之下肩', face: 'Mars', tarotSuit: 'swords', tarotPip: 9, tarotTitle: '残酷 Cruelty',       tarotMeaning: '焦虑、噩梦、苦楚' },
	{ greek: 9,  signId: 'gemini',      decanInSign: 3, range: '80–90°',   ancient: 36, egyptName: 'A-Saḥ',                  copticGreek: 'Phu-hor',      hermesName: 'Pepisoth',    star: '猎户 Saḥ 相关', face: 'Sun', tarotSuit: 'swords', tarotPip: 10, tarotTitle: '毁灭 Ruin',         tarotMeaning: '崩盘、终结、触底' },
	{ greek: 10, signId: 'cancer',      decanInSign: 1, range: '90–100°',  ancient: 1,  egyptName: 'Sepṭet',                 copticGreek: 'Sopdet',       hermesName: 'Sotheir',     star: '天狼星 Sirius / Sothis', face: 'Venus', tarotSuit: 'cups', tarotPip: 2, tarotTitle: '爱 Love',            tarotMeaning: '结合、吸引、共鸣' },
	{ greek: 11, signId: 'cancer',      decanInSign: 2, range: '100–110°', ancient: 2,  egyptName: 'Ṭepā-Kenmut',            copticGreek: 'Seta',         hermesName: 'Ouphisit',    star: 'Kenmut 群「前」', face: 'Mercury', tarotSuit: 'cups', tarotPip: 3, tarotTitle: '丰盈 Abundance',     tarotMeaning: '喜庆、友情、丰收' },
	{ greek: 12, signId: 'cancer',      decanInSign: 3, range: '110–120°', ancient: 3,  egyptName: 'Kenmut',                 copticGreek: 'Knum',         hermesName: 'Chnouphos',   star: 'Chnoumis / Knum(狮蛇宝石旬)', face: 'Moon', tarotSuit: 'cups', tarotPip: 4, tarotTitle: '安逸 Luxury',        tarotMeaning: '满足/倦怠、停滞' },
	{ greek: 13, signId: 'leo',         decanInSign: 1, range: '120–130°', ancient: 4,  egyptName: 'Kher-khept-Kenmut',      copticGreek: 'Xar-Knum',     hermesName: 'Chnoumos',    star: 'Charchnoumis', face: 'Saturn', tarotSuit: 'wands', tarotPip: 5, tarotTitle: '争斗 Strife',        tarotMeaning: '竞争、摩擦' },
	{ greek: 14, signId: 'leo',         decanInSign: 2, range: '130–140°', ancient: 5,  egyptName: 'Ḥā-tchat',               copticGreek: 'Ha-tet',       hermesName: 'Ipi',         star: '待核', face: 'Jupiter', tarotSuit: 'wands', tarotPip: 6, tarotTitle: '胜利 Victory',       tarotMeaning: '凯旋、荣誉' },
	{ greek: 15, signId: 'leo',         decanInSign: 3, range: '140–150°', ancient: 6,  egyptName: 'Peḥui-tchat',            copticGreek: 'Phu-Tet',      hermesName: 'Phatiti',     star: '待核', face: 'Mars', tarotSuit: 'wands', tarotPip: 7, tarotTitle: '勇毅 Valour',        tarotMeaning: '坚守、以寡敌众' },
	{ greek: 16, signId: 'virgo',       decanInSign: 1, range: '150–160°', ancient: 7,  egyptName: 'Themat-ḥert',            copticGreek: 'Tom',          hermesName: 'Athoum',      star: '待核', face: 'Sun', tarotSuit: 'coins', tarotPip: 8, tarotTitle: '勤勉 Prudence',      tarotMeaning: '钻研、精进、积累' },
	{ greek: 17, signId: 'virgo',       decanInSign: 2, range: '160–170°', ancient: 8,  egyptName: 'Themat-khert',           copticGreek: 'Uste-bikot',   hermesName: 'Brysous',     star: '待核', face: 'Venus', tarotSuit: 'coins', tarotPip: 9, tarotTitle: '收益 Gain',          tarotMeaning: '自力丰收、独立' },
	{ greek: 18, signId: 'virgo',       decanInSign: 3, range: '170–180°', ancient: 9,  egyptName: 'Usthȧ',                  copticGreek: 'Aposot',       hermesName: 'Amphatham',   star: '待核', face: 'Mercury', tarotSuit: 'coins', tarotPip: 10, tarotTitle: '财富 Wealth',       tarotMeaning: '圆满、传承、家业' },
	{ greek: 19, signId: 'libra',       decanInSign: 1, range: '180–190°', ancient: 10, egyptName: 'Bekathȧ',                copticGreek: 'Souchos',      hermesName: 'Sphoukou',    star: '待核', face: 'Moon', tarotSuit: 'swords', tarotPip: 2, tarotTitle: '休战 Peace',         tarotMeaning: '平衡、僵持、抉择' },
	{ greek: 20, signId: 'libra',       decanInSign: 2, range: '190–200°', ancient: 11, egyptName: 'Ṭepā-khentet',           copticGreek: 'Tpa-χont',     hermesName: 'Nephthimes',  star: '待核', face: 'Saturn', tarotSuit: 'swords', tarotPip: 3, tarotTitle: '悲伤 Sorrow',        tarotMeaning: '心碎、分离' },
	{ greek: 21, signId: 'libra',       decanInSign: 3, range: '200–210°', ancient: 12, egyptName: 'Khentet-ḥert',           copticGreek: 'Xont-har',     hermesName: 'Phou',        star: '待核', face: 'Jupiter', tarotSuit: 'swords', tarotPip: 4, tarotTitle: '休整 Truce',         tarotMeaning: '静养、恢复' },
	{ greek: 22, signId: 'scorpio',     decanInSign: 1, range: '210–220°', ancient: 13, egyptName: 'Khentet-khert',          copticGreek: 'Spt-χne',      hermesName: 'Audameoth(待核)', star: '待核', face: 'Mars', tarotSuit: 'cups', tarotPip: 5, tarotTitle: '失落 Disappointment', tarotMeaning: '损失、遗憾' },
	{ greek: 23, signId: 'scorpio',     decanInSign: 2, range: '220–230°', ancient: 14, egyptName: 'Themes-en-khentet',      copticGreek: 'Sesme',        hermesName: 'Oustichos',   star: '待核', face: 'Sun', tarotSuit: 'cups', tarotPip: 6, tarotTitle: '欢愉 Pleasure',      tarotMeaning: '回忆、温情' },
	{ greek: 24, signId: 'scorpio',     decanInSign: 3, range: '230–240°', ancient: 15, egyptName: 'Sapt-khennu',            copticGreek: 'Si-sesme',     hermesName: 'Aphebis',     star: '待核', face: 'Venus', tarotSuit: 'cups', tarotPip: 7, tarotTitle: '沉湎 Debauch',       tarotMeaning: '幻象、过度' },
	{ greek: 25, signId: 'sagittarius', decanInSign: 1, range: '240–250°', ancient: 16, egyptName: 'Ḥer-ab-uȧa',             copticGreek: 'Hre-ua',       hermesName: 'Sebos',       star: '舟之中央(ḥry-ỉb wỉꜣ)', face: 'Mercury', tarotSuit: 'wands', tarotPip: 8, tarotTitle: '迅捷 Swiftness',     tarotMeaning: '消息、加速、推进' },
	{ greek: 26, signId: 'sagittarius', decanInSign: 2, range: '250–260°', ancient: 17, egyptName: 'Shesmu',                 copticGreek: 'Sesme',        hermesName: 'Teuchmos',    star: '待核', face: 'Moon', tarotSuit: 'wands', tarotPip: 9, tarotTitle: '韧力 Strength',      tarotMeaning: '戒备、积蓄之力' },
	{ greek: 27, signId: 'sagittarius', decanInSign: 3, range: '260–270°', ancient: 18, egyptName: 'Kenmu',                  copticGreek: 'Konime',       hermesName: 'Chthisar',    star: '待核', face: 'Saturn', tarotSuit: 'wands', tarotPip: 10, tarotTitle: '重压 Oppression',   tarotMeaning: '负担、过载' },
	{ greek: 28, signId: 'capricorn',   decanInSign: 1, range: '270–280°', ancient: 19, egyptName: 'Semṭet',                 copticGreek: 'Smat',         hermesName: 'Tair',        star: '待核', face: 'Jupiter', tarotSuit: 'coins', tarotPip: 2, tarotTitle: '变易 Change',        tarotMeaning: '调度、动态平衡' },
	{ greek: 29, signId: 'capricorn',   decanInSign: 2, range: '280–290°', ancient: 20, egyptName: 'Ṭepā-semṭ',              copticGreek: 'Srat',         hermesName: 'Epitek',      star: '待核', face: 'Mars', tarotSuit: 'coins', tarotPip: 3, tarotTitle: '营造 Works',         tarotMeaning: '匠艺、协作建造' },
	{ greek: 30, signId: 'capricorn',   decanInSign: 3, range: '290–300°', ancient: 21, egyptName: 'Sert',                   copticGreek: 'Si-srat',      hermesName: 'Epichnaus',   star: '待核', face: 'Sun', tarotSuit: 'coins', tarotPip: 4, tarotTitle: '权柄 Power',         tarotMeaning: '稳固、掌权、守成' },
	{ greek: 31, signId: 'aquarius',    decanInSign: 1, range: '300–310°', ancient: 22, egyptName: 'Sasa-sert',              copticGreek: 'Tpa-χu',       hermesName: 'Isi',         star: '待核', face: 'Venus', tarotSuit: 'swords', tarotPip: 5, tarotTitle: '落败 Defeat',        tarotMeaning: '失利、失和' },
	{ greek: 32, signId: 'aquarius',    decanInSign: 2, range: '310–320°', ancient: 23, egyptName: 'Kher-khept-sert',        copticGreek: 'Xu',           hermesName: 'Sosomo',      star: '待核', face: 'Mercury', tarotSuit: 'swords', tarotPip: 6, tarotTitle: '凭技得功 Science',   tarotMeaning: '过渡、方法、迁移' },
	{ greek: 33, signId: 'aquarius',    decanInSign: 3, range: '320–330°', ancient: 24, egyptName: 'Khukhu',                 copticGreek: 'Tpa-Biu',      hermesName: 'Chonoumous',  star: '待核', face: 'Moon', tarotSuit: 'swords', tarotPip: 7, tarotTitle: '徒劳 Futility',      tarotMeaning: '投机、半成、回避' },
	{ greek: 34, signId: 'pisces',      decanInSign: 1, range: '330–340°', ancient: 25, egyptName: 'Baba',                   copticGreek: 'Biu',          hermesName: 'Tetimo',      star: '待核', face: 'Saturn', tarotSuit: 'cups', tarotPip: 8, tarotTitle: '怠离 Indolence',     tarotMeaning: '抽身、舍弃' },
	{ greek: 35, signId: 'pisces',      decanInSign: 2, range: '340–350°', ancient: 26, egyptName: 'Khent-ḥeru',             copticGreek: 'Xont-Har',     hermesName: 'Sopphi',      star: '待核', face: 'Jupiter', tarotSuit: 'cups', tarotPip: 9, tarotTitle: '如愿 Happiness',     tarotMeaning: '心愿达成、满足' },
	{ greek: 36, signId: 'pisces',      decanInSign: 3, range: '350–360°', ancient: 27, egyptName: 'Ḥer-ȧb-khentu',          copticGreek: 'Tpi-biu',      hermesName: 'Syro',        star: '待核', face: 'Mars', tarotSuit: 'cups', tarotPip: 10, tarotTitle: '圆满 Satiety',      tarotMeaning: '丰盈、福泽、收束' },
];

export type EgyptRulerSystem="chaldean"|"triplicity";
export type EgyptAnchor="greek"|"ancient";
export type EgyptNaming="egypt"|"coptic"|"hermes";
const SIGN_ORDER=["aries","taurus","gemini","cancer","leo","virgo","libra","scorpio","sagittarius","capricorn","aquarius","pisces"];
const SIGN_DOMICILE=["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
export const norm360=(x:number)=>((x%360)+360)%360;
export const greekDecan=(lon:number)=>Math.floor(norm360(lon)/10)+1;
export const ancientDecan=(lon:number)=>((Math.floor(norm360(lon-90)/10)%36)+36)%36+1;
export function egyptDecanRuler(d:typeof EGYPT_DECANS[number],system:EgyptRulerSystem):string{
 if(system!=="triplicity")return d.face;
 const si=SIGN_ORDER.indexOf(d.signId);
 return si<0?d.face:SIGN_DOMICILE[(si+(d.decanInSign-1)*4)%12];
}
export function egyptDecans(anchor:EgyptAnchor="greek",ruler:EgyptRulerSystem="chaldean",naming:EgyptNaming="egypt"){
 const field=naming==="coptic"?"copticGreek":naming==="hermes"?"hermesName":"egyptName";
 const list=anchor==="ancient"?[...EGYPT_DECANS].sort((a,b)=>a.ancient-b.ancient):[...EGYPT_DECANS];
 return list.map(d=>({...d,number:anchor==="ancient"?d.ancient:d.greek,ruler:egyptDecanRuler(d,ruler),primaryName:d[field],altNames:["egyptName","copticGreek","hermesName"].filter(k=>k!==field).map(k=>d[k as "egyptName"|"copticGreek"|"hermesName"])}));
}
export function egyptNatalDecans(chartObj:any,anchor:EgyptAnchor="greek",ruler:EgyptRulerSystem="chaldean",naming:EgyptNaming="egypt"){
 const byGreek=new Map(egyptDecans(anchor,ruler,naming).map(d=>[d.greek,d]));
 const c=chartObj?.result?.chart||chartObj?.chart;
 const entries=[...(Array.isArray(c?.objects)?c.objects:[]),...(Array.isArray(c?.angles)?c.angles:[])];
 const lookup=new Map(entries.filter(o=>o?.id).map(o=>[o.id,o]));
 return ["Asc","Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","MC"].flatMap(id=>{
  const o=lookup.get(id);const lon=Number(o?.lon);
  if(!o||o.lon===null||o.lon===undefined||!Number.isFinite(lon))return [];
  return [{id,lon:norm360(lon),decan:byGreek.get(greekDecan(lon))}];
 });
}
