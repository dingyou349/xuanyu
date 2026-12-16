import type { UserProfile } from "./profileManager";

export interface SageCase {
  id: string;
  nameZh: string;
  nameEn: string;
  title: string; // 尊号/称号，如 "明太祖"、"心学宗师"、"相对论创立者"、"东坡居士"
  era: string; // 时代朝代，如 "明代"、"北宋"、"清代"、"春秋"、"文艺复兴"、"近现代"
  school: "eastern" | "western"; // 东方命典 vs 西方星占
  category: "emperor" | "sage" | "scholar" | "science" | "art" | "legend";
  categoryLabel: string; // 显示标签
  rodden?: "典籍" | "史志" | "示例"; // 来源标注：自撰演示命例必须标为"示例"，禁止 AA/A 级权威断言
  classicSource: string; // 典籍考据出处
  bazi?: string; // 四柱八字
  solarSign: string; // 太阳星座
  date: string; // "YYYY-MM-DD"
  time: string; // "HH:MM:SS"
  zone: string; // "+08:00"
  longitude: number;
  latitude: number;
  cityName: string;
  gender: "male" | "female";
  desc: string; // 格局与生平考据
  recommendedTechniques: string[]; // 推荐排盘技法
}

export const SAGE_CASES: SageCase[] = [
  {
    id: "zhu-yuanzhang",
    nameZh: "朱元璋",
    nameEn: "Emperor Hongwu",
    title: "明太祖 · 洪武大帝",
    era: "明代 · 洪武",
    school: "eastern",
    category: "emperor",
    categoryLabel: "帝王名相",
    rodden: "典籍",
    classicSource: "《三命通会》卷四 · 《滴天髓》",
    bazi: "戊辰 壬戌 丁丑 丁未",
    solarSign: "天蝎座 ♏",
    date: "1328-10-21",
    time: "21:00:00",
    zone: "+08:00",
    longitude: 117.53,
    latitude: 32.88,
    cityName: "濠州钟离 (安徽凤阳)",
    gender: "male",
    desc: "辰戌丑未四库全备，极贵帝王格局。丁火日主生于深秋九月，四库归元，威制四海，开创大明三百年基业。",
    recommendedTechniques: ["bazi", "ziwei", "qizheng"],
  },
  {
    id: "wang-yangming",
    nameZh: "王阳明",
    nameEn: "Wang Yangming",
    title: "心学宗师 · 新建伯",
    era: "明代 · 成化",
    school: "eastern",
    category: "sage",
    categoryLabel: "先贤大儒",
    rodden: "典籍",
    classicSource: "《王阳明年谱》 · 《明儒学案》",
    bazi: "壬辰 辛亥 癸亥 癸亥",
    solarSign: "天蝎座 ♏",
    date: "1472-10-31",
    time: "22:00:00",
    zone: "+08:00",
    longitude: 121.15,
    latitude: 30.04,
    cityName: "浙江余姚",
    gender: "male",
    desc: "昆仑之水汪洋浩荡，天干一气流贯。天生慧根，格物致知，龙场悟道创立心学，立德、立功、立言三不朽圣人。",
    recommendedTechniques: ["bazi", "ziwei", "astrology"],
  },
  {
    id: "su-shi",
    nameZh: "苏轼",
    nameEn: "Su Shi",
    title: "东坡居士 · 文忠公",
    era: "北宋 · 景祐",
    school: "eastern",
    category: "scholar",
    categoryLabel: "文哲巨匠",
    rodden: "典籍",
    classicSource: "《东坡志林》自叙星宿 · 《宋史》",
    bazi: "丙子 辛丑 癸亥 乙卯",
    solarSign: "摩羯座 ♑",
    date: "1037-01-08",
    time: "06:30:00",
    zone: "+08:00",
    longitude: 103.83,
    latitude: 30.05,
    cityName: "四川眉山",
    gender: "male",
    desc: "东坡尝云“我生之辰，月宿直斗”。水木清华才气绝世，诗词文画冠绝两宋，一生通达豁达，超然物外。",
    recommendedTechniques: ["bazi", "ziwei", "qizheng"],
  },
  {
    id: "qianlong",
    nameZh: "爱新觉罗·弘历",
    nameEn: "Emperor Qianlong",
    title: "清高宗 · 乾隆皇帝",
    era: "清代 · 康熙",
    school: "eastern",
    category: "emperor",
    categoryLabel: "帝王名相",
    rodden: "史志",
    classicSource: "《清高宗实录》 · 《子平真诠》御制命卷",
    bazi: "辛卯 丁酉 庚午 丙子",
    solarSign: "天秤座 ♎",
    date: "1711-09-25",
    time: "00:30:00",
    zone: "+08:00",
    longitude: 116.40,
    latitude: 39.90,
    cityName: "北京紫禁城",
    gender: "male",
    desc: "子午卯酉四正全备，文武经纬纯粹不杂。坐镇天下六十年，十全武功，文治鼎盛，享年八十九岁高寿。",
    recommendedTechniques: ["bazi", "ziwei", "qizheng"],
  },
  {
    id: "zeng-guofan",
    nameZh: "曾国藩",
    nameEn: "Zeng Guofan",
    title: "晚清中兴名臣 · 文正公",
    era: "清代 · 嘉庆",
    school: "eastern",
    category: "emperor",
    categoryLabel: "帝王名臣",
    rodden: "典籍",
    classicSource: "《曾国藩日记》 · 《湘乡曾氏族谱》",
    bazi: "辛未 己亥 丙辰 己亥",
    solarSign: "射手座 ♐",
    date: "1811-11-26",
    time: "22:30:00",
    zone: "+08:00",
    longitude: 112.52,
    latitude: 27.75,
    cityName: "湖南娄底湘乡",
    gender: "male",
    desc: "丙火生于初冬孟冬，双亥临门，深沉坚毅。修身律己，格物致知，平定祸乱，被誉为立德立功立言完人。",
    recommendedTechniques: ["bazi", "ziwei"],
  },
  {
    id: "kongzi",
    nameZh: "孔子",
    nameEn: "Confucius",
    title: "至圣先师 · 文宣王",
    era: "春秋 · 鲁国",
    school: "eastern",
    category: "sage",
    categoryLabel: "先贤大儒",
    rodden: "史志",
    classicSource: "《史记·孔子世家》 · 鲁襄公二十二年",
    bazi: "庚戌 乙酉 庚子 己卯",
    solarSign: "天秤座 ♎",
    date: "0551-09-28",
    time: "06:00:00",
    zone: "+08:00",
    longitude: 116.98,
    latitude: 35.59,
    cityName: "山东曲阜尼山",
    gender: "male",
    desc: "春秋鲁襄公二十二年，至圣降诞。金白水清，仁者爱人，克己复礼，杏坛讲学，垂范中华两千五百年精神源泉。",
    recommendedTechniques: ["bazi", "ziwei", "astrology"],
  },
  {
    id: "einstein",
    nameZh: "阿尔伯特·爱因斯坦",
    nameEn: "Albert Einstein",
    title: "相对论之父 · 科学泰斗",
    era: "近现代 · 物理革命",
    school: "western",
    category: "science",
    categoryLabel: "科学泰斗",
    rodden: "示例",
    classicSource: "示例命例 · 非权威档案，出生时间与出处未经核验，仅供演示",
    solarSign: "双鱼座 ♓",
    date: "1879-03-14",
    time: "11:30:00",
    zone: "+00:40",
    longitude: 9.9872,
    latitude: 48.4005,
    cityName: "德国乌尔姆 (Ulm)",
    gender: "male",
    desc: "太阳双鱼座，群星白羊座过顶天顶第十宫。突破绝对时空观，重塑现代宇宙学与量子力学基石。",
    recommendedTechniques: ["astrology", "vedic"],
  },
  {
    id: "davinci",
    nameZh: "列奥纳多·达·芬奇",
    nameEn: "Leonardo da Vinci",
    title: "文艺复兴跨界巨匠",
    era: "文艺复兴 · 意大利",
    school: "western",
    category: "art",
    categoryLabel: "艺术通才",
    rodden: "示例",
    classicSource: "示例命例 · 非权威档案，出生时间与出处未经核验，仅供演示",
    solarSign: "金牛座 ♉",
    date: "1452-04-15",
    time: "21:40:00",
    zone: "+00:45",
    longitude: 10.9256,
    latitude: 43.7844,
    cityName: "意大利芬奇镇 (Vinci)",
    gender: "male",
    desc: "太阳金牛座，上升射手座，木星巨蟹耀升。横跨绘画、力学、解剖学与水力天文学的全知全能人类典范。",
    recommendedTechniques: ["astrology"],
  },
  {
    id: "jung",
    nameZh: "卡尔·古斯塔夫·荣格",
    nameEn: "Carl Gustav Jung",
    title: "分析心理学宗师",
    era: "近现代 · 心理学",
    school: "western",
    category: "sage",
    categoryLabel: "哲思宗师",
    rodden: "示例",
    classicSource: "示例命例 · 非权威档案，出生时间与出处未经核验，仅供演示",
    solarSign: "狮子座 ♌",
    date: "1875-07-26",
    time: "19:32:00",
    zone: "+00:38",
    longitude: 9.3333,
    latitude: 47.5596,
    cityName: "瑞士凯斯维尔 (Kesswil)",
    gender: "male",
    desc: "太阳狮子座，上升水瓶座合土星。提出集体潜意识、原型理论与共时性原理，现代占星心理学奠基宗师。",
    recommendedTechniques: ["astrology", "vedic"],
  },
  {
    id: "newton",
    nameZh: "艾萨克·牛顿",
    nameEn: "Isaac Newton",
    title: "经典力学与微积分创立者",
    era: "近代 · 科学革命",
    school: "western",
    category: "science",
    categoryLabel: "科学泰斗",
    rodden: "示例",
    classicSource: "示例命例 · 非权威档案，出生时间与出处未经核验，仅供演示",
    solarSign: "摩羯座 ♑",
    date: "1643-01-04",
    time: "01:38:00",
    zone: "+00:00",
    longitude: -0.6289,
    latitude: 52.8094,
    cityName: "英国伍尔索普 (Woolsthorpe)",
    gender: "male",
    desc: "太阳摩羯座，上升天秤座，水星木星冥王星强相位。创立万有引力定律与微积分学，深刻沉醉炼金术与古天文学。",
    recommendedTechniques: ["astrology"],
  },
  {
    id: "napoleon",
    nameZh: "拿破仑·波拿巴",
    nameEn: "Napoleon Bonaparte",
    title: "法兰西第一帝国皇帝",
    era: "近代 · 欧洲争霸",
    school: "western",
    category: "emperor",
    categoryLabel: "帝王名相",
    rodden: "示例",
    classicSource: "示例命例 · 非权威档案，出生时间与出处未经核验，仅供演示",
    solarSign: "狮子座 ♌",
    date: "1769-08-15",
    time: "11:30:00",
    zone: "+00:35",
    longitude: 8.7386,
    latitude: 41.9192,
    cityName: "法国科西嘉岛阿雅克肖 (Ajaccio)",
    gender: "male",
    desc: "太阳狮子座高挂第十宫天顶，上升天蝎座。军事统帅天才，制定《法国民法典》，改写近现代欧洲政治版图。",
    recommendedTechniques: ["astrology"],
  },
  {
    id: "jobs",
    nameZh: "史蒂夫·乔布斯",
    nameEn: "Steve Jobs",
    title: "数字美学与科技先驱",
    era: "当代 · 个人电脑革命",
    school: "western",
    category: "legend",
    categoryLabel: "传奇先知",
    rodden: "示例",
    classicSource: "示例命例 · 非权威档案，出生时间与出处未经核验，仅供演示",
    solarSign: "双鱼座 ♓",
    date: "1955-02-24",
    time: "19:15:00",
    zone: "-08:00",
    longitude: -122.4194,
    latitude: 37.7749,
    cityName: "美国旧金山 (San Francisco)",
    gender: "male",
    desc: "太阳双鱼座，上升处女座，火星白羊入庙。融合东方禅修美学与极致工程技术，颠覆个人计算与移动交互体验。",
    recommendedTechniques: ["astrology"],
  },
  {
    id: "curie",
    nameZh: "玛丽·居里",
    nameEn: "Marie Curie",
    title: "居里夫人 · 放射性物理先驱",
    era: "近代 · 物理化学",
    school: "western",
    category: "science",
    categoryLabel: "科学泰斗",
    rodden: "示例",
    classicSource: "示例命例 · 非权威档案，出生时间与出处未经核验，仅供演示",
    solarSign: "天蝎座 ♏",
    date: "1867-11-07",
    time: "12:00:00",
    zone: "+01:24",
    longitude: 21.0122,
    latitude: 52.2297,
    cityName: "波兰华沙 (Warsaw)",
    gender: "female",
    desc: "太阳天蝎座，水星土星群星天蝎汇聚。两届诺贝尔奖得主，发现钋与镭元素，坚毅执着的现代科研巨擘先驱。",
    recommendedTechniques: ["astrology"],
  },
];

/**
 * 将先贤案例转化为标准的 UserProfile 对象
 */
export function sageToUserProfile(sage: SageCase): UserProfile {
  return {
    id: `sage-${sage.id}`,
    name: `${sage.nameZh} (${sage.title})`,
    gender: sage.gender,
    category: "先贤案例",
    date: sage.date,
    time: sage.time,
    zone: sage.zone,
    longitude: sage.longitude,
    latitude: sage.latitude,
    cityName: sage.cityName,
    isDst: false,
    notes: `【${sage.title}】${sage.bazi ? `八字：${sage.bazi}。` : ""}${sage.classicSource ? `出处：${sage.classicSource}。` : ""}${sage.desc}`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/**
 * 获取所有先贤案例
 */
export function getAllSageCases(): SageCase[] {
  return SAGE_CASES;
}

const SAGE_FILTER_ALIAS: Record<string, string> = {
  全部: "all", 东方: "eastern", 西方: "western", 帝王: "emperor", 大儒: "sage", 科学: "science",
};

/** Filter classic sage cases by category key (or modal Chinese label) and search query. */
export function filterSageCases(category: string, query: string): SageCase[] {
  const norm = SAGE_FILTER_ALIAS[category] ?? category;
  const q = query.trim().toLowerCase();
  return SAGE_CASES.filter((c) => {
    if (norm === "eastern" && c.school !== "eastern") return false;
    if (norm === "western" && c.school !== "western") return false;
    if (norm === "emperor" && c.category !== "emperor") return false;
    if (norm === "sage" && c.category !== "sage") return false;
    if (norm === "science" && c.category !== "science") return false;
    if (norm === "art" && c.category !== "art" && c.category !== "scholar") return false;
    if (!q) return true;
    return [c.nameZh, c.nameEn, c.title, c.era, c.bazi || "", c.classicSource, c.cityName, c.solarSign, c.categoryLabel, c.desc]
      .join(" ").toLowerCase().includes(q);
  });
}
