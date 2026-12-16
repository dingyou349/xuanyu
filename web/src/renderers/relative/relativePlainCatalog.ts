export type RelativeModeKey =
  | "synastry"
  | "composite"
  | "davison"
  | "midpoint"
  | "marks"
  | "scoring"
  | "ashtakoota";

export interface RelativeModeGuide {
  title: string;
  shortLabel: string;
  eyebrow: string;
  whatItShows: string;
  bestFor: string;
  bidirectional?: boolean;
}

export const RELATIVE_MODE_GUIDE: Record<RelativeModeKey, RelativeModeGuide> = {
  synastry: {
    title: "比较盘",
    shortLabel: "比较",
    eyebrow: "双盘叠加 · 互动触发",
    whatItShows: "把两人本命星盘内外叠看，直观呈现一方行星落入另一方宫位并形成精确相位时的即时吸引、共鸣与摩擦点。",
    bestFor: "最适合作为合盘第一站，快速看懂“谁在情绪、沟通或行动上最牵动对方”。",
    bidirectional: true,
  },
  composite: {
    title: "组合盘",
    shortLabel: "组合",
    eyebrow: "中点合盘 · 关系共同体",
    whatItShows: "取两人同名行星的黄经中点合成一张新盘，象征这段关系作为独立整体呈现出的“第三人格”与长期发展氛围。",
    bestFor: "适合观察关系确立后的整体气质、共同目标与长线走向。",
  },
  davison: {
    title: "影响盘",
    shortLabel: "影响",
    eyebrow: "双向影响 · 能量投射",
    whatItShows: "从关系能量场分别审视 A 与 B 各自向外投射与承受的互动格局，对比双方在关系里的主导感与受力面。",
    bestFor: "适合对照两人在同一段关系中截然不同的角色重心与影响力强弱。",
    bidirectional: true,
  },
  midpoint: {
    title: "时空中点盘",
    shortLabel: "中点",
    eyebrow: "时空交汇 · 现实缘分",
    whatItShows: "取两人出生时间与出生地点的真实几何中点重新起盘，反映这段关系落地在现实世界中的际遇、契机与外部环境。",
    bestFor: "适合与组合盘互参，观察关系在现实生活层面的落点与事件节奏。",
  },
  marks: {
    title: "马克斯盘",
    shortLabel: "马盘",
    eyebrow: "心理印记 · 主观感受",
    whatItShows: "以时空中点盘分别与 A、B 各自本命再取中点，呈现“在某一方内心世界里，对这段关系的主观体验、期待与情绪滤镜”。",
    bestFor: "适合换位理解对方心里的在意点、安全感需求与隐秘情绪。",
    bidirectional: true,
  },
  scoring: {
    title: "关系量化",
    shortLabel: "量化",
    eyebrow: "精密权重 · 顺畅与张力",
    whatItShows: "基于两张独立瑞士星历本命盘的双向精确相位、星体权重与容许度衰减综合计分（50 分为中性基准）。",
    bestFor: "适合一眼把握整体顺畅度与磨合比重，并定位权重最高的关键相位。",
  },
  ashtakoota: {
    title: "八重合",
    shortLabel: "八重",
    eyebrow: "印度占星 · 恒星月亮 36 分",
    whatItShows: "依古印度恒星黄道月亮星座与二十七宿落位，从 8 个生活与心性维度评估双方节律默契与长期相伴度（满分 36 分）。",
    bestFor: "适合与西方合盘互参，重点观察日常起居步调、情绪安稳与传统 Dosha 提示。",
  },
};

export const CORE_PLANET_WEIGHT: Record<string, number> = {
  Sun: 10,
  Moon: 10,
  Venus: 9,
  Mars: 8,
  Asc: 9,
  MC: 7,
  Mercury: 7,
  Jupiter: 6,
  Saturn: 6,
  Pluto: 5,
  Uranus: 4,
  Neptune: 4,
  "North Node": 5,
  Chiron: 3,
};

export const PAIR_PLAIN_MAP: Record<string, { harmonic: string; tension: string }> = {
  "Moon:Sun": {
    harmonic: "核心人格与情绪需求天然呼应，相处容易产生归属感与互相懂得的踏实氛围。",
    tension: "自我意志与情绪节奏偶有错拍，需要给彼此多留一些表达与缓冲空间。",
  },
  "Sun:Venus": {
    harmonic: "欣赏与喜爱直接明朗，相处轻松愉悦，彼此容易展现善意与大方。",
    tension: "表达好感与期待回应的方式略有温差，别把习惯差异误解成不在意。",
  },
  "Moon:Venus": {
    harmonic: "情感温度细腻温柔，容易互相照顾与体贴，是日常相处很舒服的默契配置。",
    tension: "对亲密浓度或安抚方式的期待略有不同，坦诚说出当下需要会更顺畅。",
  },
  "Mars:Venus": {
    harmonic: "吸引力与火花直观鲜明，互动富有热忱与行动力，容易点燃彼此兴致。",
    tension: "热情来得快、情绪拉扯也更直接，保持边界感与耐心能让火花化作动力。",
  },
  "Moon:Moon": {
    harmonic: "生活习性与情绪频率贴近，不必多说就能察觉对方的心境起伏。",
    tension: "情绪受触发时的处理习惯不同，遇事避免冷战或各说各话。",
  },
  "Sun:Sun": {
    harmonic: "目标方向与生活基调步调一致，容易结成志同道合的伙伴。",
    tension: "双方都较有主见，遇到分歧时宜分工协作而非争夺主导权。",
  },
  "Mercury:Mercury": {
    harmonic: "思维频道契合、聊得来，讨论问题和日常沟通都很高效顺畅。",
    tension: "思考路径与表达重点不同，重要约定建议复述确认，减少误会。",
  },
  "Mercury:Moon": {
    harmonic: "理性沟通与情绪倾听结合良好，容易把心里话讲透并获得回应。",
    tension: "一方偏重讲道理、一方偏重求共情，先照顾感受再谈方案会更融洽。",
  },
  "Mercury:Sun": {
    harmonic: "观念交流畅快，彼此的见解容易激发灵感与认同。",
    tension: "表达方式偶有锋芒，讨论观点时注意对事不对人。",
  },
  "Jupiter:Sun": {
    harmonic: "彼此带来乐观信心与视野拓展，相处容易越走越开阔。",
    tension: "容易过度乐观或步子迈太大，落地前一起核对现实细节更有保障。",
  },
  "Jupiter:Moon": {
    harmonic: "情绪上慷慨包容，在低谷时往往能给予对方温暖鼓励与支持。",
    tension: "期待值容易拉高，保持平实稳定的生活节律更长久。",
  },
  "Jupiter:Venus": {
    harmonic: "共享审美、趣味与享乐时光，关系气氛慷慨明快。",
    tension: "消费观或享乐节奏略有差异，提前对齐预期即可轻松化解。",
  },
  "Saturn:Sun": {
    harmonic: "赋予关系可靠承诺与责任感，适合一起承担长期目标。",
    tension: "容易感到被评判或有压力，多给肯定少苛责能让关系更稳固。",
  },
  "Moon:Saturn": {
    harmonic: "在情绪上彼此托底、重诺守信，随时间推移越显稳定可靠。",
    tension: "情感表达容易偏克制或显得严肃，需要主动传递温度打破距离感。",
  },
  "Saturn:Venus": {
    harmonic: "情感承诺感强、重现实与长久经营，经得起时间考验。",
    tension: "浪漫表达偏含蓄或受现实顾虑牵制，别忽视日常小仪式感。",
  },
  "Pluto:Venus": {
    harmonic: "情感投入深沉专一，彼此具有难以忽视的深刻吸引力。",
    tension: "占有欲与情绪执念较强，留出信任与独立呼吸空间尤为重要。",
  },
  "Moon:Pluto": {
    harmonic: "能触及彼此内心深处，建立高浓度的情感联结与洞察力。",
    tension: "情绪反应容易放大或暗中角力，用温和直白替代试探更健康。",
  },
  "Asc:Sun": {
    harmonic: "第一眼与日常气场契合度高，自然欣赏对方的外在风采。",
    tension: "外在处事风格与核心自我偶有碰撞，互相尊重各自出场方式。",
  },
  "Asc:Moon": {
    harmonic: "见面即有亲切自然之感，生活起居和直觉反应很合拍。",
    tension: "对外界环境的敏感度不同，一起出行或待客时多照顾彼此节奏。",
  },
  "Asc:Venus": {
    harmonic: "审美与第一印象极具好感，互动举止自带柔和愉悦氛围。",
    tension: "外在表现与内心偏好偶有落差，多沟通彼此真实喜好。",
  },
};

export const KOOTA_PLAIN_GUIDE: Record<string, { short: string; meaning: string }> = {
  Varna: { short: "价值志向", meaning: "衡量双方精神追求、处事层次与共同目标的步调一致度。" },
  Vashya: { short: "吸引引力", meaning: "反映彼此之间的天然吸引力、主动权配合与互相迁就程度。" },
  Tara: { short: "相处福气", meaning: "由双方月亮星宿顺逆数推演，主日常相处顺遂感与互助运势。" },
  Yoni: { short: "亲密默契", meaning: "对应本能气质与亲密节奏，看日常贴近时的自然舒适度。" },
  "Graha Maitri": { short: "心性共鸣", meaning: "对比双方月亮守护星的友敌关系，主思维共情与长久友谊感。" },
  Gana: { short: "脾气性情", meaning: "比较天/人/罗刹三类本性倾向，看遇事脾气与处事边界是否融洽。" },
  Bhakoot: { short: "家庭情绪", meaning: "看两轮月亮所落星座的相对距离，影响家庭氛围与情绪长线稳定。" },
  Nadi: { short: "长久节律", meaning: "八重合分值最高（8 分），主身心体质互补与长期生活的深层协调。" },
};

export const NAKSHATRA_ZH_27: readonly string[] = [
  "娄宿 · 马头", "胃宿 · 大陵", "昴宿 · 昴日", "毕宿 · 毕月", "觜宿 · 鹿首", "参宿 · 湿婆",
  "井宿 · 复明", "鬼宿 · 滋养", "柳宿 · 蛇首", "星宿 · 祖先", "张宿 · 前福", "翼宿 · 后福",
  "轸宿 · 手宿", "角宿 · 彩星", "亢宿 · 独明", "氐宿 · 双枝", "房宿 · 随顺", "心宿 · 长星",
  "尾宿 · 根宿", "箕宿 · 前胜", "斗宿 · 后胜", "女宿 · 听闻", "虚宿 · 富星", "危宿 · 百医",
  "室宿 · 前足", "壁宿 · 后足", "奎宿 · 富饶",
];
