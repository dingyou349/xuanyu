import type React from "react";

// 洛书九宫固定排布与属性定义
export interface PalaceMeta {
  key: string; // 巽, 离, 坤, 震, 中, 兑, 艮, 坎, 乾
  number: number; // 4, 9, 2, 3, 5, 7, 8, 1, 6
  name: string; // 巽四宫
  direction: string; // 东南
  bagua: string; // ☴
  element: "木" | "火" | "土" | "金" | "水";
  branches: string[];
}

export const PALACES_LUOSHU: PalaceMeta[] = [
  { key: "巽", number: 4, name: "巽宫", direction: "东南 · 巽木", bagua: "☴", element: "木", branches: ["辰", "巳"] },
  { key: "離", number: 9, name: "离宫", direction: "正南 · 离火", bagua: "☲", element: "火", branches: ["午"] },
  { key: "坤", number: 2, name: "坤宫", direction: "西南 · 坤土", bagua: "☷", element: "土", branches: ["未", "申"] },
  { key: "震", number: 3, name: "震宫", direction: "正东 · 震木", bagua: "☳", element: "木", branches: ["卯"] },
  { key: "中", number: 5, name: "中宫", direction: "天心 · 寄坤艮", bagua: "☯", element: "土", branches: [] },
  { key: "兌", number: 7, name: "兑宫", direction: "正西 · 兑金", bagua: "☱", element: "金", branches: ["酉"] },
  { key: "艮", number: 8, name: "艮宫", direction: "东北 · 艮土", bagua: "☶", element: "土", branches: ["丑", "寅"] },
  { key: "坎", number: 1, name: "坎宫", direction: "正北 · 坎水", bagua: "☵", element: "水", branches: ["子"] },
  { key: "乾", number: 6, name: "乾宫", direction: "西北 · 乾金", bagua: "☰", element: "金", branches: ["戌", "亥"] },
];

// 归一化宫位名映射（支持繁简）
export const NORMALIZE_PALACE: Record<string, string> = {
  "巽": "巽", "离": "離", "離": "離",
  "坤": "坤", "震": "震", "中": "中", "中宫": "中",
  "兑": "兌", "兌": "兌", "艮": "艮",
  "坎": "坎", "乾": "乾",
};

// 十干克应经典口诀大系
export const STEM_INTERACTIONS: Record<string, { title: string; auspicious: boolean; text: string }> = {
  "戊戊": { title: "青龙伏吟", auspicious: false, text: "凡事闭塞阻滞，静守为吉，妄动招灾。" },
  "戊乙": { title: "青龙合会", auspicious: true, text: "贵人相助，百事大吉。利谒贵求财。" },
  "戊丙": { title: "青龙返首", auspicious: true, text: "百事大吉，谋事皆谐，求财百倍，功名显达。" },
  "戊丁": { title: "青龙耀明", auspicious: true, text: "利见大人，谒贵求谋，文书显遂。" },
  "戊己": { title: "贵人入狱", auspicious: false, text: "公私皆不利，凡谋阻滞，破耗拖延。" },
  "戊庚": { title: "值符飞宫", auspicious: false, text: "吉事化凶，凶事更凶。主换易迁改。" },
  "戊辛": { title: "青龙折足", auspicious: false, text: "足目伤残，求财折本，门户不利。" },
  "戊壬": { title: "青龙入天牢", auspicious: false, text: "贵人闭塞，祸患频生，凡事迟滞。" },
  "戊癸": { title: "青龙华盖", auspicious: true, text: "吉门大吉，凶门招祸。得贵人庇佑。" },

  "乙乙": { title: "日奇伏吟", auspicious: false, text: "不宜谒贵求名，安分守己，只宜安居。" },
  "乙丙": { title: "奇仪顺遂", auspicious: true, text: "吉星迁拔，官星升迁，谋为顺达。" },
  "乙丁": { title: "奇仪相佐", auspicious: true, text: "文书吉庆，百事大利，贵人扶助。" },
  "乙戊": { title: "阴害阳门", auspicious: false, text: "利阴人不利阳人，门户闭塞，退守大吉。" },
  "乙己": { title: "日奇入雾", auspicious: false, text: "门庭昏暗，谋事疑惑，小人作祟。" },
  "乙庚": { title: "日奇被刑", auspicious: false, text: "夫妻反目，争讼官非，凡事不利。" },
  "乙辛": { title: "青龙逃走", auspicious: false, text: "奴婢拐带，六畜皆伤，财物破耗。" },
  "乙壬": { title: "日奇入天罗", auspicious: false, text: "奴仆侵害，尊卑悖乱，行止有阻。" },
  "乙癸": { title: "日奇入地网", auspicious: false, text: "退步自保，妄动招愆，只宜退遁。" },

  "丙乙": { title: "日月并行", auspicious: true, text: "公谋私利，百事亨通，求谋大利。" },
  "丙丙": { title: "月奇悖师", auspicious: false, text: "文书逼迫，逼乱火灾，盗贼并起。" },
  "丙丁": { title: "月奇朱雀", auspicious: true, text: "贵人喜悦，文书利达，名利双收。" },
  "丙戊": { title: "飞鸟跌穴", auspicious: true, text: "谋事皆成，百事大吉。利求财官职。" },
  "丙己": { title: "火悖入刑", auspicious: false, text: "囚人杖责，官非口舌，事有羁绊。" },
  "丙庚": { title: "荧入白", auspicious: false, text: "门户破败，盗贼内侵，主大凶破耗。" },
  "丙辛": { title: "谋机就格", auspicious: true, text: "求谋称意，暗室逢明，大利婚姻。" },
  "丙壬": { title: "火入天罗", auspicious: false, text: "为客不利，官讼连绵，主破财忧惊。" },
  "丙癸": { title: "奇入华盖", auspicious: false, text: "吉门得吉，凶门得凶。多逢阴私。" },

  "丁乙": { title: "玉女伏底", auspicious: true, text: "利见大人，谋求皆遂，婚姻喜庆。" },
  "丁丙": { title: "星随月转", auspicious: true, text: "贵人升迁，吉事增荣，凡谋百倍。" },
  "丁丁": { title: "星奇伏吟", auspicious: true, text: "文书即至，喜事从心，官运恒通。" },
  "丁戊": { title: "青龙得光", auspicious: true, text: "官人升迁，常人发福，百事称意。" },
  "丁己": { title: "火入勾陈", auspicious: false, text: "奸私仇怨，事多羁绊，求谋反复。" },
  "丁庚": { title: "星奇受制", auspicious: false, text: "文书阻隔，行人不归，音信皆绝。" },
  "丁辛": { title: "朱雀入狱", auspicious: false, text: "罪人释免，官长降迁，谋事有阻。" },
  "丁壬": { title: "奇仪相合", auspicious: true, text: "贵人相助，百事皆吉，婚娶大祥。" },
  "丁癸": { title: "朱雀投江", auspicious: false, text: "文书口舌，词讼不利，盗贼失财。" },

  "庚戊": { title: "天乙伏宫", auspicious: false, text: "主破财伤人，百事不利，大宜静守。" },
  "庚乙": { title: "太白逢星", auspicious: false, text: "进退两难，退吉进凶，官讼连累。" },
  "庚丙": { title: "白入荧", auspicious: false, text: "占贼必来，为客大吉，为主大凶。" },
  "庚丁": { title: "亭亭之格", auspicious: false, text: "因私起讼，男女相争，凡谋失利。" },
  "庚己": { title: "官符刑格", auspicious: false, text: "官司词讼，兄弟相残，行路阻滞。" },
  "庚庚": { title: "太白同宫", auspicious: false, text: "战败兵亡，破财伤人，谋为不利。" },
  "庚辛": { title: "白虎干格", auspicious: false, text: "远行车折，百事不利，求财大亏。" },
  "庚壬": { title: "小格 / 上格", auspicious: false, text: "远行不利，音信阻隔，道路艰难。" },
  "庚癸": { title: "大格 / 冲格", auspicious: false, text: "行路艰难，车马倾折，词讼牵连。" },

  "辛戊": { title: "困龙被伤", auspicious: false, text: "破财受辱，屈抑难伸，官讼连绵。" },
  "辛乙": { title: "白虎猖狂", auspicious: false, text: "家败人亡，远行发祸，尊卑失序。" },
  "辛丙": { title: "干合悖师", auspicious: false, text: "谋事反常，小人弄权，吉事成凶。" },
  "辛丁": { title: "狱神得奇", auspicious: true, text: "经商求谋，获利倍蓰，凡谋易就。" },
  "辛己": { title: "入狱自刑", auspicious: false, text: "奴仆背主，官司反复，退避自保。" },
  "辛庚": { title: "白虎出力", auspicious: false, text: "刀刃相伤，车折马死，主见血光。" },
  "辛辛": { title: "伏吟天庭", auspicious: false, text: "公废私毁，凡事难就，自受困顿。" },
  "辛壬": { title: "凶蛇入狱", auspicious: false, text: "两男争女，官事纠缠，退步无忧。" },
  "辛癸": { title: "天牢华盖", auspicious: false, text: "日月失明，门庭破败，求谋难就。" },

  "壬戊": { title: "小蛇化龙", auspicious: true, text: "吉庆荣显，贵人相生，百事亨通。" },
  "壬乙": { title: "小蛇得势", auspicious: true, text: "女子柔顺，男子得财，百事大吉。" },
  "壬丙": { title: "水蛇入火", auspicious: false, text: "官讼破耗，惊恐不安，盗贼相侵。" },
  "壬丁": { title: "干合星奇", auspicious: true, text: "文书喜庆，贵人提拔，诸事通泰。" },
  "壬己": { title: "反吟蛇刑", auspicious: false, text: "官非重叠，破财伤损，进退维谷。" },
  "壬庚": { title: "太白擒蛇", auspicious: false, text: "刑狱争讼，为客大凶，主百事耗。" },
  "壬辛": { title: "腾蛇相缠", auspicious: false, text: "男女不和，尊卑受侮，百事不遂。" },
  "壬壬": { title: "天狱自刑", auspicious: false, text: "求谋无成，祸起萧墙，诸事不利。" },
  "壬癸": { title: "幼女奸淫", auspicious: false, text: "家门不正，暗昧不明，财物散失。" },

  "癸戊": { title: "天乙会合", auspicious: true, text: "婚姻和睦，求财称意，百事吉祥。" },
  "癸乙": { title: "华盖逢星", auspicious: true, text: "贵人禄位，福德日新，宜修善事。" },
  "癸丙": { title: "华盖悖师", auspicious: false, text: "贵贱反目，损财伤目，多招官非。" },
  "癸丁": { title: "腾蛇夭矫", auspicious: false, text: "百事不利，惊恐怪异，火烛官非。" },
  "癸己": { title: "华盖地户", auspicious: false, text: "男女暗昧，隐匿生灾，阴人作梗。" },
  "癸庚": { title: "太白重刑", auspicious: false, text: "吉事变凶，祸延门户，官司临头。" },
  "癸辛": { title: "网盖天牢", auspicious: false, text: "占病难痊，官事淹留，诸谋无望。" },
  "癸壬": { title: "复见重罗", auspicious: false, text: "外人欺凌，官讼难逃，破耗多端。" },
  "癸癸": { title: "天网四张", auspicious: false, text: "步履艰难，求谋大凶，逃亡受阻。" },
};

// 八门吉凶与属性
export const DOOR_META: Record<string, { type: "lucky" | "danger" | "neutral"; element: string; desc: string }> = {
  "生门": { type: "lucky", element: "土", desc: "大吉 · 求财营谋，起造嫁娶，百事俱吉" },
  "开门": { type: "lucky", element: "金", desc: "大吉 · 见贵求官，经商远行，升迁利达" },
  "休门": { type: "lucky", element: "水", desc: "吉 · 谒贵休养，求婚宴会，安居无虞" },
  "景门": { type: "neutral", element: "火", desc: "平 · 词讼火烛，文书策论，防虚诈惊忧" },
  "杜门": { type: "neutral", element: "木", desc: "平 · 闭关隐遁，防灾逃避，不宜谋事" },
  "伤门": { type: "danger", element: "木", desc: "凶 · 讨债捕盗，索债克敌，凡事招殃" },
  "惊门": { type: "danger", element: "金", desc: "凶 · 虚惊疑虑，争讼怪异，祸事缠身" },
  "死门": { type: "danger", element: "土", desc: "大凶 · 送丧吊唁，断绝谋求，百事大忌" },
};

// 九星五行
export const STAR_META: Record<string, { element: string; nature: string }> = {
  "天蓬": { element: "水", nature: "大凶星 · 水曜大盗" },
  "天任": { element: "土", nature: "吉星 · 生气慈祥" },
  "天冲": { element: "木", nature: "次吉 · 威勇长生" },
  "天辅": { element: "木", nature: "大吉星 · 文曲文昌" },
  "天英": { element: "火", nature: "平星 · 烈火炎上" },
  "天芮": { element: "土", nature: "大凶星 · 病符死气" },
  "天禽": { element: "土", nature: "大吉星 · 天心德曜" },
  "天柱": { element: "金", nature: "次凶 · 肃杀折损" },
  "天心": { element: "金", nature: "大吉星 · 延年德泽" },
};

// 八神五行
export const SPIRIT_META: Record<string, { color: string; desc: string }> = {
  "值符": { color: "var(--xy-accent)", desc: "诸神之首，吉曜之尊，逢凶化吉" },
  "螣蛇": { color: "var(--xy-danger)", desc: "火神之变，惊恐虚诈，怪异缠绵" },
  "太阴": { color: "var(--horosa-bazi-water)", desc: "阴祐之灵，隐匿密谋，避难安泰" },
  "六合": { color: "var(--xy-success)", desc: "和合之神，契约婚姻，谋事皆谐" },
  "白虎": { color: "var(--xy-warning)", desc: "凶煞之使，兵争刑戮，道路阻绝" },
  "玄武": { color: "var(--xy-text)", desc: "阴谋盗贼，口舌是非，失物难寻" },
  "九地": { color: "var(--horosa-bazi-earth)", desc: "厚重深潜，伏藏自保，大宜安居" },
  "九天": { color: "var(--horosa-bazi-metal)", desc: "扬威九霄，行军进击，扬名四海" },
};

// 单字简写映射（对齐星阙端 1:1 九宫大字呈现）
export const SHORT_STAR: Record<string, string> = {
  天蓬: "蓬", 天任: "任", 天冲: "冲", 天辅: "辅", 天英: "英",
  天芮: "芮", 天禽: "禽", 天柱: "柱", 天心: "心",
  蓬: "蓬", 任: "任", 冲: "冲", 辅: "辅", 英: "英",
  芮: "芮", 禽: "禽", 柱: "柱", 心: "心", 内: "芮",
};

export const SHORT_DOOR: Record<string, string> = {
  休门: "休", 生门: "生", 伤门: "伤", 杜门: "杜",
  景门: "景", 死门: "死", 惊门: "惊", 开门: "开", 中门: "中",
  休: "休", 生: "生", 伤: "伤", 杜: "杜",
  景: "景", 死: "死", 惊: "惊", 开: "开", 中: "中",
};

export const SHORT_GOD: Record<string, string> = {
  值符: "符", 螣蛇: "蛇", 腾蛇: "蛇", 太阴: "阴", 六合: "合",
  白虎: "虎", 玄武: "玄", 九地: "地", 九天: "天",
  符: "符", 蛇: "蛇", 阴: "阴", 合: "合",
  虎: "虎", 玄: "玄", 地: "地", 天: "天",
};

export const QIMEN_WU_HE: Record<string, string> = {
  甲: "己", 乙: "庚", 丙: "辛", 丁: "壬", 戊: "癸",
  己: "甲", 庚: "乙", 辛: "丙", 壬: "丁", 癸: "戊",
};

export const DUNJIA_LEGEND_ITEMS = [
  { key: "jixing", label: "击刑" },
  { key: "rumu", label: "入墓" },
  { key: "both", label: "击刑+入墓" },
  { key: "menpo", label: "门迫" },
  { key: "kongwang", label: "空亡" },
  { key: "yima", label: "驿马" },
];

export function qimenStemMark(jiXing: boolean, ruMu: boolean) {
  return jiXing && ruMu ? "both" : jiXing ? "jixing" : ruMu ? "rumu" : undefined;
}

// 八卦朝向中宫定位
export const PALACE_POS_MAP: Record<string, React.CSSProperties> = {
  巽: { right: 12, bottom: 8 },
  離: { left: "50%", bottom: 8, transform: "translateX(-50%)" },
  离: { left: "50%", bottom: 8, transform: "translateX(-50%)" },
  坤: { left: 12, bottom: 8 },
  震: { right: 12, top: "50%", transform: "translateY(-50%)" },
  兌: { left: 12, top: "50%", transform: "translateY(-50%)" },
  兑: { left: 12, top: "50%", transform: "translateY(-50%)" },
  艮: { right: 12, top: 8 },
  坎: { left: "50%", top: 8, transform: "translateX(-50%)" },
  乾: { left: 12, top: 8 },
};

// 五行干支着色
export const GAN_COLOR_MAP: Record<string, string> = {
  甲: "var(--horosa-bazi-wood)", 乙: "var(--horosa-bazi-wood)",
  丙: "var(--horosa-bazi-fire)", 丁: "var(--horosa-bazi-fire)",
  戊: "var(--horosa-bazi-earth)", 己: "var(--horosa-bazi-earth)",
  庚: "var(--horosa-bazi-metal)", 辛: "var(--horosa-bazi-metal)",
  壬: "var(--horosa-bazi-water)", 癸: "var(--horosa-bazi-water)",
};

export const ZHI_COLOR_MAP: Record<string, string> = {
  寅: "var(--horosa-bazi-wood)", 卯: "var(--horosa-bazi-wood)",
  巳: "var(--horosa-bazi-fire)", 午: "var(--horosa-bazi-fire)",
  辰: "var(--horosa-bazi-earth)", 戌: "var(--horosa-bazi-earth)", 丑: "var(--horosa-bazi-earth)", 未: "var(--horosa-bazi-earth)",
  申: "var(--horosa-bazi-metal)", 酉: "var(--horosa-bazi-metal)",
  亥: "var(--horosa-bazi-water)", 子: "var(--horosa-bazi-water)",
};

// 神煞词条
export const SHENSHA_DOC: Record<string, { luck: "吉" | "凶" | "中"; brief: string }> = {
  日禄: { luck: "吉", brief: "衣食俸禄、财源稳定，落用神宫尤佳。" },
  日德: { luck: "吉", brief: "逢凶化吉、福德相助，遇难有救。" },
  文昌: { luck: "吉", brief: "文思学业、聪慧利考试文书。" },
  游都: { luck: "凶", brief: "盗劫游荡、漂泊不定，防失防骗。" },
  贵人: { luck: "吉", brief: "贵人扶持、暗中相助，化解危难。" },
  驿马: { luck: "中", brief: "走动迁移、外出传播；逢冲愈动、逢合被绊。" },
  日马: { luck: "中", brief: "同驿马，主动、变迁、流转。" },
  桃花: { luck: "中", brief: "情缘异性、人缘佳；亦防风流放纵。" },
  破碎: { luck: "凶", brief: "破耗损财、零碎不顺、东修西补。" },
  天马: { luck: "中", brief: "迁动升迁、利远行驿动。" },
  医星: { luck: "吉", brief: "利医药、疾病得治、宜求医。" },
  生气: { luck: "吉", brief: "生机生发、利养育发展。" },
  死气: { luck: "凶", brief: "衰败沉滞、不利病弱老幼。" },
  血支: { luck: "凶", brief: "血光外伤，手术、经产、刀刃慎。" },
  成神: { luck: "中", brief: "成事可期、事易促成。" },
  会神: { luck: "中", brief: "会合聚集、人事汇聚。" },
  解神: { luck: "吉", brief: "解纷解厄、逢凶得救、消灾。" },
  天目: { luck: "中", brief: "明察洞见，亦主易被窥探。" },
  月厌: { luck: "凶", brief: "厌秽阻滞，婚嫁出行忌。" },
  月破: { luck: "凶", brief: "冲破不成，计划易破、约难守。" },
  贼神: { luck: "凶", brief: "盗窃暗害、防小人觊觎。" },
  丧车: { luck: "凶", brief: "丧病孝服之象，探病送葬慎。" },
  年马: { luck: "中", brief: "流年走动、变迁奔波。" },
  病符: { luck: "凶", brief: "疾病缠身、旧疾复发，注意健康。" },
  孤辰: { luck: "凶", brief: "孤独刑克、婚姻孤寡，宜以六合解。" },
  寡宿: { luck: "凶", brief: "寡居冷清、感情孤单，宜以六合解。" },
  丧门: { luck: "凶", brief: "孝服哀伤、防丧病之扰。" },
  吊客: { luck: "凶", brief: "吊丧探病、阴煞缠扰，少近凶事。" },
};

// 用神取用静态数据
export const QIMEN_YONGSHEN_BASIC: [string, string][] = [
  ["日干", "求测人自己(主方/我方)"],
  ["时干", "所测之事 / 对方 / 客方"],
  ["值符(星)", "领导、贵人、大环境、核心势力"],
  ["值使(门)", "事情发展通道、办事\"门路\""],
  ["年命", "求测者本人(年支/年干所落宫=年命宫)"],
  ["旬空·马星", "事之虚实、动静缓急"],
];

export const QIMEN_YONGSHEN_LOOKUP: [string, string, string][] = [
  ["求财·生意", "生门、日干、财(我克者/戊)", "天任、值符、生门落宫旺衰"],
  ["事业·求官·求职", "开门、值符", "日干生旺、官星、太岁"],
  ["婚姻(男测)", "日干(己)、庚/对方干、六合", "太阴、咸池、乙(女方)"],
  ["婚姻(女测)", "日干、乙/对方干、六合", "太阴、庚(男方)"],
  ["官司诉讼", "开门(官府)、庚(对方/法)、值符", "伤门、惊门、白虎、日干vs时干"],
  ["疾病", "天芮(病)、死门、年命宫", "天心(医)、休门(药)、日干旺衰"],
  ["出行·外出", "马星、开门、日干", "所往方位之宫、杜门(阻)"],
  ["考试·文书·信息", "景门、天辅、丁奇", "值符、日干、文书宫旺衰"],
  ["寻人·走失", "玄武(逃向)、日干、马星", "杜门(藏)、所落宫方位"],
  ["失物·盗窃", "玄武、天蓬(盗)、生门(财物)", "物类象干、地盘方位"],
  ["合作·谈判·交易", "六合、日干vs时干、生门", "值符、太阴"],
  ["怀孕·生育", "九地、天芮(胎)、生门", "乙、年命、子孙"],
  ["房产·置业", "生门、坤2/艮8宫、戊(不动产)", "天任、值符"],
];

export const QIMEN_YONGSHEN_SHENGKE: [string, string][] = [
  ["比和", "用神与所临星门宫同五行——平稳、顺"],
  ["生入(生我)", "他来生用神——得助、有利、被帮"],
  ["生出(我生)", "用神生他——耗泄、付出、被求"],
  ["克入(克我)", "他来克用神——受制、阻碍、被压"],
  ["克出(我克)", "用神克他——我主动、得财/得制(克者为财)"],
];

// 旺相休囚死
export const STAR_WUXING: Record<string, string> = {
  蓬: "水", 任: "土", 冲: "木", 辅: "木", 英: "火",
  芮: "土", 禽: "土", 内: "土", 柱: "金", 心: "金",
};

export const MEN_WUXING: Record<string, string> = {
  休: "水", 生: "土", 伤: "木", 杜: "木", 景: "火", 死: "土", 惊: "金", 开: "金",
};

export const BRANCH_WUXING: Record<string, string> = {
  寅: "木", 卯: "木", 巳: "火", 午: "火", 申: "金", 酉: "金", 亥: "水", 子: "水",
  辰: "土", 戌: "土", 丑: "土", 未: "土",
};

export const WANGSHUAI_BY_MONTH: Record<string, Record<string, string>> = {
  木: { 木: "旺", 火: "相", 水: "休", 金: "囚", 土: "死" },
  火: { 火: "旺", 土: "相", 木: "休", 水: "囚", 金: "死" },
  金: { 金: "旺", 水: "相", 土: "休", 火: "囚", 木: "死" },
  水: { 水: "旺", 木: "相", 金: "休", 土: "囚", 火: "死" },
  土: { 土: "旺", 金: "相", 火: "休", 木: "囚", 水: "死" },
};

