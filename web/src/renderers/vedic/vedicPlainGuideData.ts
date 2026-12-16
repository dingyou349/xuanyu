import {
  INDIA_PLANET_CN_NAMES,
  SIGN_EN_NAMES,
} from './vedicConstants';
import { normalizeDegree } from './vedicDashaHelper';
import {
  asChartObject,
  asRecord,
  asRecordArray,
  asString,
  extractVedicChartObjects,
  isVedicRecord,
  type VedicCharaKarakaRow,
  type VedicChartPoint,
  type VedicPlanetaryState,
  type VedicRecord,
  type VedicShadbalaRow,
} from './vedicTypes';

export interface VedicGrahaGuideEntry {
  sanskrit: string;
  nature: '自然吉星' | '自然凶星' | '中性可变' | '命主起点';
  natureTone: 'good' | 'warn' | 'neutral' | 'accent';
  keyword: string;
  plain: string;
  proNote: string;
}

export const VEDIC_GRAHA_GUIDE: Record<string, VedicGrahaGuideEntry> = {
  Sun: {
    sanskrit: 'Sūrya 太阳',
    nature: '自然凶星',
    natureTone: 'warn',
    keyword: '灵魂权威 · 父亲 · 自我光芒',
    plain: '代表你的核心志向、尊严感、领导力与生命活力，在印占中象征灵魂（Ātman）与父辈缘分。',
    proNote: '重点核对庙旺（白羊旺/天秤陷）、是否焦伤邻星、第 10 宫得方向力（Dig Bala）与 Shadbala 强度。',
  },
  Moon: {
    sanskrit: 'Candra 月亮',
    nature: '自然吉星',
    natureTone: 'good',
    keyword: '心性情绪 · 母亲 · 二十七宿起点',
    plain: '印占最核心的星曜之一，主宰潜意识情绪、安全感与人际滋养，并决定你一生的 Vimshottari 大运起点。',
    proNote: '需辨盈亏月（Paksha Bala 强弱）、所落本命星宿与 Pada、以及第 4 宫方向力与 Kemadruma 格局。',
  },
  Mars: {
    sanskrit: 'Maṅgala 火星',
    nature: '自然凶星',
    natureTone: 'warn',
    keyword: '行动力 · 勇气 · 土地与竞争',
    plain: '掌管执行力、魄力、胜负欲、手足与不动产，落位佳时敢闯敢拼，受克时容易急躁或起冲突。',
    proNote: '拥有第 4、7、8 宫特殊照见（Viśeṣa Drishti）；重点核查摩羯旺/巨蟹陷、第 10 宫方向力及火煞（Kuja Dosha）。',
  },
  Mercury: {
    sanskrit: 'Budha 水星',
    nature: '中性可变',
    natureTone: 'neutral',
    keyword: '逻辑表达 · 商业 · 学习适配',
    plain: '主理思维、沟通、商业运算与学习能力；水星具“变色龙”特质，与吉星同宫偏吉，与凶星同宫则显锋芒。',
    proNote: '第 1 宫得方向力；处女座同时庙旺本宫三角，需注意与太阳合相形成 Budhaditya 格局及焦伤度。',
  },
  Jupiter: {
    sanskrit: 'Guru 木星',
    nature: '自然吉星',
    natureTone: 'good',
    keyword: '智慧贵人 · 财富扩张 · 道德福泽',
    plain: '印占第一大吉星，代表智慧、贵人提携、学识、财富与庇佑，所照见的宫位往往获得化解与保护。',
    proNote: '拥有第 5、7、9 宫特殊照见，第 1 宫得方向力；巨蟹旺/摩羯陷，重点看与月亮构成的 Gaja Kesari 格局。',
  },
  Venus: {
    sanskrit: 'Śukra 金星',
    nature: '自然吉星',
    natureTone: 'good',
    keyword: '爱与审美 · 享受 · 伴侣与享乐财',
    plain: '掌管亲密关系、审美艺术、生活品质与舒适享受，在印占中也与婚姻幸福（搭配 D9 盘）息息相关。',
    proNote: '第 4 宫得方向力；双鱼旺/处女陷，重点核对与第 7 宫主及 D9 婚姻福德盘（Navāṁśa）的尊贵落位。',
  },
  Saturn: {
    sanskrit: 'Śani 土星',
    nature: '自然凶星',
    natureTone: 'warn',
    keyword: '业力试炼 · 耐心沉淀 · 长远成就',
    plain: '代表纪律、责任、延迟兑现与抗压耐力；土星考验虽慢但最稳重，磨炼到位后会带来深厚持久的成果。',
    proNote: '拥有第 3、7、10 宫特殊照见，第 7 宫得方向力；天秤旺/白羊陷，并需留意行运七年半土星（Sade Sati）。',
  },
  'North Node': {
    sanskrit: 'Rāhu 罗睺',
    nature: '自然凶星',
    natureTone: 'warn',
    keyword: '执念野心 · 破界创新 · 世俗爆发',
    plain: '主掌今生强烈渴望突破的领域、前沿趋势、海外机缘与非常规野心，放大所落宫位的欲望与变数。',
    proNote: '常逆行，按所落星座定位星（Dispositor）及同宫/照见星曜代理发力；多采用第 5、7、9 宫照见口径。',
  },
  'South Node': {
    sanskrit: 'Ketu 计都',
    nature: '自然凶星',
    natureTone: 'warn',
    keyword: '宿世直觉 · 抽离沉淀 · 灵性洞察',
    plain: '代表天生自带的直觉天赋、淡泊抽离与精神内省，在世俗层面倾向“少即是多”，越执着越易感空落。',
    proNote: '常与罗睺成 180° 业力轴线，结合定位星强弱与 D9/D20 分盘考察解脱与专精技艺象义。',
  },
  Asc: {
    sanskrit: 'Lagna 上升命宫',
    nature: '命主起点',
    natureTone: 'accent',
    keyword: '人生底盘 · 外在气质 · 十二宫原点',
    plain: '出生时刻东方地平线升起的恒星星座，是整个印占命盘的“第 1 宫起点”，决定十二宫的排布与核心命主星。',
    proNote: '上升精度直接影响 D9/D10/D60 等高频分盘落座；需优先评估命主星（Lagna Lord）的强弱与落宫。',
  },
  Ascendant: {
    sanskrit: 'Lagna 上升命宫',
    nature: '命主起点',
    natureTone: 'accent',
    keyword: '人生底盘 · 外在气质 · 十二宫原点',
    plain: '出生时刻东方地平线升起的恒星星座，是整个印占命盘的“第 1 宫起点”，决定十二宫的排布与核心命主星。',
    proNote: '上升精度直接影响 D9/D10/D60 等高频分盘落座；需优先评估命主星（Lagna Lord）的强弱与落宫。',
  },
};

export interface VedicHouseGuideEntry {
  title: string;
  sanskrit: string;
  category: string;
  karaka: string;
  plain: string;
  proNote: string;
}

export const VEDIC_HOUSE_GUIDE: Record<number, VedicHouseGuideEntry> = {
  1: { title: '命宫', sanskrit: 'Tanu Bhāva', category: '角宫 · 三方宫', karaka: '太阳', plain: '自我形象、体质活力、人生总基调与个人出发点。', proNote: '兼具 Kendra 与 Trikona 双重吉性，命主星落位是全盘总纲。' },
  2: { title: '财帛宫', sanskrit: 'Dhana Bhāva', category: '原生家业 · 杀宫', karaka: '木星', plain: '存款积蓄、原生家庭、饮食习惯与言语表达力。', proNote: '与第 11 宫共论 Dhana Yoga（财富格），传统寿命体系中属 Mārakasthāna。' },
  3: { title: '勇气宫', sanskrit: 'Sahaja Bhāva', category: '增益宫 Upachaya', karaka: '火星', plain: '行动力、短途出行、自媒体/技艺表达与弟弟妹妹。', proNote: '增益宫随岁月愈发强劲，天然凶星入驻反而利于拼搏突破。' },
  4: { title: '田宅宫', sanskrit: 'Sukha Bhāva', category: '角宫 Kendra', karaka: '月亮', plain: '内心安宁、母亲、房产车辆、故乡与基础教育。', proNote: '第 4 宫强弱决定“心安”与置业福分，月、金在此得方向力。' },
  5: { title: '子女创造宫', sanskrit: 'Putra Bhāva', category: '三方宫 Trikona', karaka: '木星', plain: '才华灵感、恋情浪漫、子嗣缘分、投资直觉与往世福报。', proNote: '与第 9 宫同为大吉三方宫，与角宫主联结易成 Rāja Yoga（王侯格局）。' },
  6: { title: '疾厄服务宫', sanskrit: 'Ari Bhāva', category: '凶宫 · 增益宫', karaka: '火星 / 土星', plain: '日常工作、竞争对手、债务压力与健康养护习惯。', proNote: '虽为 Dusthana，但同属 Upachaya，天然凶星强旺可化竞争为胜势。' },
  7: { title: '伴侣合作宫', sanskrit: 'Yuvati Bhāva', category: '角宫 · 杀宫', karaka: '金星', plain: '婚姻伴侣、长期合伙人、客户缘分与对外签约关系。', proNote: '须结合 D9 婚姻福德盘及金星/木星状态综合参断。' },
  8: { title: '蜕变隐秘宫', sanskrit: 'Randhra Bhāva', category: '凶宫 Dusthana', karaka: '土星', plain: '深度转型、遗产/配偶资源、玄学研究与突发变局。', proNote: '主寿命根基与深层业力，8 主落 6/8/12 且受护时可看 Viparīta Rāja Yoga。' },
  9: { title: '迁移福德宫', sanskrit: 'Dharma Bhāva', category: '三方宫 Trikona', karaka: '木星 / 太阳', plain: '人生信念、贵人师长、高等教育、远行与大格局好运。', proNote: '印占第一福德宫（Bhāgya），第 9 宫主强旺则逢凶化吉、贵人不断。' },
  10: { title: '官禄事业宫', sanskrit: 'Karma Bhāva', category: '角宫 · 增益宫', karaka: '太阳 / 水星 / 木星 / 土星', plain: '社会地位、职业成就、公众口碑与人生实干舞台。', proNote: '全盘最高角宫，须联动 D10 事业分盘（Daśāṁśa）判断职场高峰期。' },
  11: { title: '福德收益宫', sanskrit: 'Lābha Bhāva', category: '增益宫 Upachaya', karaka: '木星', plain: '收入回报、人脉圈层、愿望兑现与大额收益通道。', proNote: '印占公认的“收获之宫”，几乎所有星曜落入均倾向带来世俗回报。' },
  12: { title: '玄秘远方宫', sanskrit: 'Vyaya Bhāva', category: '凶宫 Dusthana', karaka: '土星 / 计都', plain: '潜意识睡眠、海外旅居、隐秘开销与灵性沉淀。', proNote: '也代表跨国发展与解脱（Mokṣa），重点核对开支节制与海外缘分。' },
};

export const VEDIC_SIGN_RULERS: Record<number, string> = {
  1: 'Mars', 2: 'Venus', 3: 'Mercury', 4: 'Moon', 5: 'Sun', 6: 'Mercury',
  7: 'Venus', 8: 'Mars', 9: 'Jupiter', 10: 'Saturn', 11: 'Saturn', 12: 'Jupiter',
};

export const VEDIC_NAKSHATRA_TRAITS: Record<string, { zh: string; symbol: string; trait: string }> = {
  Ashwini: { zh: '马头宿', symbol: '骏马双星', trait: '反应敏捷、启动快，天生具备疗愈与先锋开创力' },
  Bharani: { zh: '大陵宿', symbol: '孕育之器', trait: '生命韧性强、爱憎分明，擅长在蜕变中承载重任' },
  Krittika: { zh: '昴宿', symbol: '利刃烈火', trait: '直率果决、眼光锐利，自带净化虚假与突破魄力' },
  Rohini: { zh: '毕宿', symbol: '丰饶战车', trait: '审美细腻、富有亲和力与丰盛感，擅长滋养与创造' },
  Mrigashira: { zh: '觜宿', symbol: '灵鹿首', trait: '好奇敏锐、善于探索，内心总在追寻更美的可能' },
  Ardra: { zh: '参宿', symbol: '暴雨泪珠', trait: '思维深刻、敢破敢立，经历风浪后往往愈发通透' },
  Punarvasu: { zh: '井宿', symbol: '弓与箭袋', trait: '温和豁达、复原力极强，常能在转折处柳暗花明' },
  Pushya: { zh: '鬼宿', symbol: '莲花甘露', trait: '敦厚稳重、富责任感，自带滋养他人与长远贵气' },
  Ashlesha: { zh: '柳宿', symbol: '盘蛇慧眼', trait: '洞察入微、策略感强，擅于看穿表象背后的逻辑' },
  Magha: { zh: '星宿', symbol: '王座宝冠', trait: '尊严感强、重视传承与格局，有天然的统御气场' },
  'Purva Phalguni': { zh: '张宿', symbol: '休憩吊床', trait: '热爱美好与社交表达，重视创意愉悦与生活情调' },
  'Uttara Phalguni': { zh: '翼宿', symbol: '稳固床榻', trait: '重承诺、讲秩序，善于在合作与互助中成就大业' },
  Hasta: { zh: '轸宿', symbol: '巧手掌印', trait: '心灵手巧、务实机敏，擅长把想法精工落地' },
  Chitra: { zh: '角宿', symbol: '璀璨明珠', trait: '结构感与美感兼备，对作品与自我形象有高要求' },
  Swati: { zh: '亢宿', symbol: '迎风幼苗', trait: '独立自由、圆融善变，擅长在变化中保持平衡' },
  Vishakha: { zh: '氐宿', symbol: '凯旋门拱', trait: '目标感极强、意志坚定，锁定方向便能厚积薄发' },
  Anuradha: { zh: '房宿', symbol: '泥中莲华', trait: '重情重义、组织力佳，擅长在团队与远方建立深厚羁绊' },
  Jyeshtha: { zh: '心宿', symbol: '护符华盖', trait: '警觉早熟、保护欲强，危机时刻常能挺身掌局' },
  Mula: { zh: '尾宿', symbol: '深根束草', trait: '刨根问底、不惧重塑，天生追求真相与底层规律' },
  'Purva Ashadha': { zh: '箕宿', symbol: '象牙羽扇', trait: '自信昂扬、富说服力，相信信念能够开辟胜局' },
  'Uttara Ashadha': { zh: '斗宿', symbol: '双象牙', trait: '沉稳耐久、格局长远，越到后期越显不可撼动之势' },
  Shravana: { zh: '牛宿', symbol: '聆听三步', trait: '善倾听、吸收快，通过学习与联结积累声望智慧' },
  Dhanishta: { zh: '女宿', symbol: '节拍腰鼓', trait: '节奏感强、行动明快，擅长把握趋势与资源聚合' },
  Shatabhisha: { zh: '虚宿', symbol: '百医圆环', trait: '独立理性、思维前卫，擅长解决复杂难题与自我疗愈' },
  'Purva Bhadrapada': { zh: '危宿', symbol: '双面火剑', trait: '理想炽热、视角独特，能在现实与精神之间开辟新路' },
  'Uttara Bhadrapada': { zh: '室宿', symbol: '深海双生', trait: '深沉克制、底蕴厚重，具备大智若愚的定力与远见' },
  Revati: { zh: '壁宿', symbol: '双鱼航灯', trait: '慈悲细腻、富有想象力，擅长包容圆满与照亮他人' },
};

export const VEDIC_DIGNITY_META: Record<string, { label: string; tone: 'strong' | 'good' | 'neutral' | 'weak'; plain: string }> = {
  deep_exaltation: { label: '极旺', tone: 'strong', plain: '星曜处于最巅峰状态，正面能量充沛显赫。' },
  exaltation: { label: '耀升旺', tone: 'strong', plain: '如得高位舞台，力量饱满、容易脱颖而出。' },
  moolatrikona: { label: '本宫三角', tone: 'strong', plain: '如在主场办公，能量纯正且极利于施展。' },
  own_sign: { label: '入庙', tone: 'good', plain: '回到自家宫位，自在稳固、掌控力强。' },
  adhimitra: { label: '大友', tone: 'good', plain: '落在极友好星座，外缘助力顺畅。' },
  friend: { label: '友好', tone: 'good', plain: '环境契合，星曜发挥自然顺遂。' },
  neutral: { label: '平和', tone: 'neutral', plain: '状态中庸平稳，随所落宫位与照见综合表现。' },
  enemy: { label: '敌座', tone: 'weak', plain: '环境略显拘束，需要多费心力磨合转化。' },
  adhisatru: { label: '大敌', tone: 'weak', plain: '外境阻力偏大，宜借大运与好格局逐步化解。' },
  debilitation: { label: '落陷', tone: 'weak', plain: '能量容易受压或走偏，但若得落陷反转（Nīcabhaṅga）反而大器晚成。' },
};

export const VEDIC_GLOSSARY_ITEMS: Array<{ term: string; en: string; brief: string }> = [
  { term: '恒星黄道（Sidereal）', en: 'Ayanāṁśa 岁差', brief: '印度占星以真实恒星背景为准，相比西方回归黄道约偏移 24°，所以你的印占星座常会往回退一格，这完全正常。' },
  { term: '上升命宫（Lagna）', en: 'Ascendant', brief: '出生时东方地平线升起的星座，决定十二宫起点、外在气质与整盘格局根基，是印占最核心坐标。' },
  { term: '月亮星座与二十七宿', en: 'Rāśi & Nakshatra', brief: '印占极看重月亮所在的星座（情绪底色）及更精细的 27 宿（每宿 13°20′，细分 4 个 Pada），直接揭示细腻性格与大运起点。' },
  { term: '灵魂星（Atmakaraka）', en: 'AK · Jaimini', brief: '在七曜（或八曜）中座内度数最高的那颗星，象征今生灵魂最想修炼与成就的终极课题。' },
  { term: '120 年维姆肖塔里大运', en: 'Vimshottari Dasha', brief: '按出生月亮落宿展开的人生时序表：大运（Mahā，6–20 年）定时代主题，小运（Antar，数月至数年）管阶段起伏。' },
  { term: 'D9 婚姻福德盘', en: 'Navāṁśa 九分盘', brief: '印占最重要的副盘，既看婚姻伴侣与合作深度，也检验本命星曜在“后半程人生”的真实底气。' },
  { term: '相映照见（Drishti）', en: 'Planetary Aspect', brief: '印占星曜不仅影响自己所在的宫位，还会向特定对宫/特殊宫位“投射目光”（火星 4/7/8、木星 5/7/9、土星 3/7/10）。' },
  { term: 'Yoga 格局与八分点数', en: 'Yoga & SAV', brief: 'Yoga 是特定星曜组合形成的吉凶格局（如王侯格、财富格）；八分总分（SAV）以 28 分为基准，越高代表该宫先天资源越厚。' },
];

export const PLANET_DISPLAY_ORDER = [
  'Asc', 'Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'North Node', 'South Node',
];

export function canonicalPlanetId(id: string): string {
  if (id === 'Ascendant' || id === 'ASC') return 'Asc';
  return id;
}

export function resolveSignNumberFromObject(obj: VedicRecord | VedicChartPoint | null | undefined): number | null {
  if (!obj) return null;
  const signMatch = Object.entries(SIGN_EN_NAMES).find(([, name]) => name === obj.sign);
  if (signMatch) return Number(signMatch[0]);
  if (obj.lon !== undefined && obj.lon !== null && Number.isFinite(Number(obj.lon))) {
    return Math.floor(normalizeDegree(Number(obj.lon)) / 30) + 1;
  }
  return null;
}

export function findObjectById(objects: VedicChartPoint[], planetId: string): VedicChartPoint | null {
  const canon = canonicalPlanetId(planetId);
  return (
    objects.find((item) => {
      const id = String(item.id ?? '');
      if (canon === 'Asc') return ['Asc', 'Ascendant', 'ASC'].includes(id);
      return id === planetId || id === canon;
    }) || null
  );
}

export function dashaKeyToPlanetId(key: string): string {
  if (key === 'Rahu') return 'North Node';
  if (key === 'Ketu') return 'South Node';
  return key;
}

export function vedicChartContext(chartObj: unknown) {
  const root = asChartObject(chartObj);
  const objects = extractVedicChartObjects(root);
  const jyotish = asRecord(root.jyotish) ?? {};
  const strengths = asRecord(jyotish.strengths);
  const stateById: Record<string, VedicPlanetaryState> = {};
  for (const row of asRecordArray(strengths?.planetaryStates) as VedicPlanetaryState[]) {
    if (row.id) stateById[String(row.id)] = row;
  }
  const jaimini = asRecord(jyotish.jaimini);
  const karakaById: Record<string, VedicCharaKarakaRow> = {};
  for (const row of asRecordArray(jaimini?.charaKarakas) as VedicCharaKarakaRow[]) {
    if (row.planet) karakaById[String(row.planet)] = row;
  }
  const nakshatras = asRecord(jyotish.nakshatras) ?? {};
  const shadbala = (asRecord(jyotish.shadbalaBphs) ?? {}) as Record<string, VedicShadbalaRow | undefined>;
  return { objects, jyotish, stateById, karakaById, nakshatras, shadbala };
}

export function resolveVedicHouse(
  state: VedicPlanetaryState | undefined,
  signNumber: number | null,
  ascSignNumber: number | null,
): number | null {
  if (typeof state?.house === 'number') return state.house;
  if (signNumber && ascSignNumber && ascSignNumber >= 1) return ((signNumber - ascSignNumber + 12) % 12) + 1;
  return null;
}

export function findNativeDashaBlock(rawDasha: unknown): VedicRecord | null {
  const dasha = asRecord(rawDasha);
  if (!dasha) return null;
  const vim = asRecord(dasha.vimshottari);
  if (vim && Array.isArray(vim.mahadashas)) return vim;
  if (Array.isArray(dasha.mahadashas)) return dasha;
  for (const value of Object.values(dasha)) {
    if (isVedicRecord(value) && Array.isArray(value.mahadashas)) return value;
  }
  return null;
}

export function readDashaLordKey(lord: unknown): string {
  if (typeof lord === 'string') return lord;
  const rec = asRecord(lord);
  return String(rec?.key || rec?.en || '');
}

export function readDashaLordLabel(lord: unknown, fallbackKey: string): string {
  const pid = dashaKeyToPlanetId(fallbackKey);
  const rec = asRecord(lord);
  return asString(rec?.label) || INDIA_PLANET_CN_NAMES[pid] || fallbackKey;
}
