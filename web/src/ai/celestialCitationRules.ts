export interface CitationRule {
  term: string;
  kind: string;
  menu: string;
  subtab?: string;
  group: string;
  techniqueKey: string;
  entityType?: string;
  entityKey?: string;
}

/**
 * 规范天文与术数词条路由表（按最长词优先排序，并彻底修正合盘/大六壬/六爻/印占 4 处路由映射）。
 */
export const CITATION_RULES: readonly CitationRule[] = [
  { term: "西洋占星", kind: "astrology", menu: "astrochart", group: "astro", techniqueKey: "natal", entityType: "technique", entityKey: "natal" },
  { term: "本命星盘", kind: "astrology", menu: "astrochart", group: "astro", techniqueKey: "natal", entityType: "technique", entityKey: "natal" },
  { term: "紫微斗数", kind: "ziwei", menu: "ziwei", group: "ziwei", techniqueKey: "ziwei", entityType: "technique", entityKey: "ziwei" },
  { term: "四柱八字", kind: "bazi", menu: "bazi", group: "bazi", techniqueKey: "bazi", entityType: "technique", entityKey: "bazi" },
  { term: "七政四余", kind: "qizhengkin", menu: "guolao", group: "qizheng", techniqueKey: "qizheng", entityType: "technique", entityKey: "qizheng" },
  { term: "奇门遁甲", kind: "qimen", menu: "dunjia", group: "qimen", techniqueKey: "qimen", entityType: "technique", entityKey: "qimen" },
  { term: "印度占星", kind: "india", menu: "indiachart", group: "vedic", techniqueKey: "vedic", entityType: "technique", entityKey: "vedic" },
  { term: "吠陀占星", kind: "india", menu: "indiachart", group: "vedic", techniqueKey: "vedic", entityType: "technique", entityKey: "vedic" },
  { term: "大六壬", kind: "liureng-gods", menu: "liureng", group: "liureng", techniqueKey: "liureng", entityType: "technique", entityKey: "liureng" },
  { term: "太乙神数", kind: "taiyi", menu: "taiyi", group: "taiyi", techniqueKey: "taiyi", entityType: "technique", entityKey: "taiyi" },
  { term: "太阳返照", kind: "astrology", menu: "direction", subtab: "solarreturn", group: "dir-solarreturn", techniqueKey: "solarreturn", entityType: "technique", entityKey: "solarreturn" },
  { term: "月亮返照", kind: "astrology", menu: "direction", subtab: "lunarreturn", group: "dir-lunarreturn", techniqueKey: "lunarreturn", entityType: "technique", entityKey: "lunarreturn" },
  { term: "法达星限", kind: "astrology", menu: "direction", subtab: "firdaria", group: "dir-firdaria", techniqueKey: "firdaria", entityType: "technique", entityKey: "firdaria" },
  { term: "小限年法", kind: "astrology", menu: "direction", subtab: "profection", group: "dir-profection", techniqueKey: "profection", entityType: "technique", entityKey: "profection" },
  { term: "小限法", kind: "astrology", menu: "direction", subtab: "profection", group: "dir-profection", techniqueKey: "profection", entityType: "technique", entityKey: "profection" },
  { term: "黄道释放", kind: "astrology", menu: "direction", subtab: "zodialrelease", group: "dir-zodialrelease", techniqueKey: "zodialrelease", entityType: "technique", entityKey: "zodialrelease" },
  { term: "黄道星释", kind: "astrology", menu: "direction", subtab: "zodialrelease", group: "dir-zodialrelease", techniqueKey: "zodialrelease", entityType: "technique", entityKey: "zodialrelease" },
  { term: "次限推运", kind: "astrology", menu: "direction", subtab: "progressions", group: "dir-progressions", techniqueKey: "progressions", entityType: "technique", entityKey: "progressions" },
  { term: "太阳弧", kind: "astrology", menu: "direction", subtab: "solararc", group: "dir-solararc", techniqueKey: "solararc", entityType: "technique", entityKey: "solararc" },
  { term: "主限法", kind: "astrology", menu: "direction", subtab: "primarydirect", group: "dir-primarydirect", techniqueKey: "primarydirect", entityType: "technique", entityKey: "primarydirect" },
  { term: "生年四化", kind: "ziwei", menu: "ziwei", group: "ziwei-sihua", techniqueKey: "sihua", entityType: "sihua", entityKey: "natal_sihua" },
  { term: "飞星四化", kind: "ziwei", menu: "ziwei", group: "ziwei-sihua", techniqueKey: "sihua", entityType: "sihua", entityKey: "flying_sihua" },
  { term: "时空中点盘", kind: "synastry", menu: "relativechart", subtab: "TimeSpace", group: "relative-timespace", techniqueKey: "relative", entityType: "technique", entityKey: "TimeSpace" },
  { term: "比较盘", kind: "synastry", menu: "relativechart", subtab: "Comp", group: "relative-comp", techniqueKey: "relative", entityType: "technique", entityKey: "Comp" },
  { term: "组合盘", kind: "synastry", menu: "relativechart", subtab: "Composite", group: "relative-composite", techniqueKey: "relative", entityType: "technique", entityKey: "Composite" },
  { term: "马克斯盘", kind: "synastry", menu: "relativechart", subtab: "Marks", group: "relative-marks", techniqueKey: "relative", entityType: "technique", entityKey: "Marks" },
  { term: "财帛宫", kind: "ziwei", menu: "ziwei", group: "palace-caibo", techniqueKey: "ziwei", entityType: "palace", entityKey: "palace_caibo" },
  { term: "官禄宫", kind: "ziwei", menu: "ziwei", group: "palace-guanlu", techniqueKey: "ziwei", entityType: "palace", entityKey: "palace_guanlu" },
  { term: "夫妻宫", kind: "ziwei", menu: "ziwei", group: "palace-fuqi", techniqueKey: "ziwei", entityType: "palace", entityKey: "palace_fuqi" },
  { term: "福德宫", kind: "ziwei", menu: "ziwei", group: "palace-fude", techniqueKey: "ziwei", entityType: "palace", entityKey: "palace_fude" },
  { term: "迁移宫", kind: "ziwei", menu: "ziwei", group: "palace-qianyi", techniqueKey: "ziwei", entityType: "palace", entityKey: "palace_qianyi" },
  { term: "田宅宫", kind: "ziwei", menu: "ziwei", group: "palace-tianzhai", techniqueKey: "ziwei", entityType: "palace", entityKey: "palace_tianzhai" },
  { term: "兄弟宫", kind: "ziwei", menu: "ziwei", group: "palace-xiongdi", techniqueKey: "ziwei", entityType: "palace", entityKey: "palace_xiongdi" },
  { term: "子女宫", kind: "ziwei", menu: "ziwei", group: "palace-zinv", techniqueKey: "ziwei", entityType: "palace", entityKey: "palace_zinv" },
  { term: "疾厄宫", kind: "ziwei", menu: "ziwei", group: "palace-jie", techniqueKey: "ziwei", entityType: "palace", entityKey: "palace_jie" },
  { term: "交友宫", kind: "ziwei", menu: "ziwei", group: "palace-jiaoyou", techniqueKey: "ziwei", entityType: "palace", entityKey: "palace_jiaoyou" },
  { term: "父母宫", kind: "ziwei", menu: "ziwei", group: "palace-fumu", techniqueKey: "ziwei", entityType: "palace", entityKey: "palace_fumu" },
  { term: "命宫", kind: "ziwei", menu: "ziwei", group: "palace-ming", techniqueKey: "ziwei", entityType: "palace", entityKey: "palace_ming" },
  { term: "身宫", kind: "ziwei", menu: "ziwei", group: "palace-shen", techniqueKey: "ziwei", entityType: "palace", entityKey: "palace_shen" },
  { term: "八字", kind: "bazi", menu: "bazi", group: "bazi", techniqueKey: "bazi", entityType: "technique", entityKey: "bazi" },
  { term: "四柱", kind: "bazi", menu: "bazi", group: "bazi", techniqueKey: "bazi", entityType: "technique", entityKey: "bazi" },
  { term: "年柱", kind: "bazi", menu: "bazi", group: "pillar-year", techniqueKey: "bazi", entityType: "pillar", entityKey: "year_pillar" },
  { term: "月柱", kind: "bazi", menu: "bazi", group: "pillar-month", techniqueKey: "bazi", entityType: "pillar", entityKey: "month_pillar" },
  { term: "日柱", kind: "bazi", menu: "bazi", group: "pillar-day", techniqueKey: "bazi", entityType: "pillar", entityKey: "day_pillar" },
  { term: "时柱", kind: "bazi", menu: "bazi", group: "pillar-hour", techniqueKey: "bazi", entityType: "pillar", entityKey: "hour_pillar" },
  { term: "大运", kind: "bazi", menu: "bazi", group: "bazi-dayun", techniqueKey: "dayun", entityType: "dayun", entityKey: "dayun" },
  { term: "流年", kind: "bazi", menu: "bazi", group: "bazi-liunian", techniqueKey: "dayun", entityType: "liunian", entityKey: "liunian" },
  { term: "紫微", kind: "ziwei", menu: "ziwei", group: "ziwei", techniqueKey: "ziwei", entityType: "technique", entityKey: "ziwei" },
  { term: "星盘", kind: "astrology", menu: "astrochart", group: "astro", techniqueKey: "natal", entityType: "technique", entityKey: "natal" },
  { term: "命盘", kind: "astrology", menu: "astrochart", group: "astro", techniqueKey: "natal", entityType: "technique", entityKey: "natal" },
  { term: "星象", kind: "astrology", menu: "astrochart", group: "astro", techniqueKey: "natal", entityType: "technique", entityKey: "natal" },
  { term: "老黄历", kind: "calendar", menu: "calendar", subtab: "huangli", group: "calendar-huangli", techniqueKey: "huangli", entityType: "technique", entityKey: "huangli" },
  { term: "黄历", kind: "calendar", menu: "calendar", subtab: "huangli", group: "calendar-huangli", techniqueKey: "huangli", entityType: "technique", entityKey: "huangli" },
  { term: "通书择日", kind: "calendar", menu: "calendar", subtab: "tongshu", group: "calendar-tongshu", techniqueKey: "tongshu", entityType: "technique", entityKey: "tongshu" },
  { term: "通书", kind: "calendar", menu: "calendar", subtab: "tongshu", group: "calendar-tongshu", techniqueKey: "tongshu", entityType: "technique", entityKey: "tongshu" },
  { term: "择日盘", kind: "germany", menu: "auxchart", subtab: "election", group: "aux-election", techniqueKey: "election", entityType: "technique", entityKey: "election" },
  { term: "卜卦盘", kind: "germany", menu: "auxchart", subtab: "horary", group: "aux-horary", techniqueKey: "horary", entityType: "technique", entityKey: "horary" },
  { term: "合盘", kind: "synastry", menu: "relativechart", group: "relative", techniqueKey: "relative", entityType: "technique", entityKey: "relative" },
  { term: "周易六爻", kind: "guazhan", menu: "guazhan", group: "liuyao", techniqueKey: "liuyao", entityType: "technique", entityKey: "liuyao" },
  { term: "六爻", kind: "guazhan", menu: "guazhan", group: "liuyao", techniqueKey: "liuyao", entityType: "technique", entityKey: "liuyao" },
  { term: "奇门", kind: "qimen", menu: "dunjia", group: "qimen", techniqueKey: "qimen", entityType: "technique", entityKey: "qimen" },
  { term: "金口诀", kind: "jinkou", menu: "cnyibu", subtab: "jinkou", group: "jinkou", techniqueKey: "jinkou", entityType: "technique", entityKey: "jinkou" },
  { term: "太乙", kind: "taiyi", menu: "taiyi", group: "taiyi", techniqueKey: "taiyi", entityType: "technique", entityKey: "taiyi" },
  { term: "印占", kind: "india", menu: "indiachart", group: "vedic", techniqueKey: "vedic", entityType: "technique", entityKey: "vedic" },
  { term: "上升星座", kind: "astrology", menu: "astrochart", group: "planet-asc", techniqueKey: "natal", entityType: "planet", entityKey: "Asc" },
  { term: "太阳星座", kind: "astrology", menu: "astrochart", group: "planet-sun", techniqueKey: "natal", entityType: "planet", entityKey: "Sun" },
  { term: "月亮星座", kind: "astrology", menu: "astrochart", group: "planet-moon", techniqueKey: "natal", entityType: "planet", entityKey: "Moon" },
  { term: "上升点", kind: "astrology", menu: "astrochart", group: "planet-asc", techniqueKey: "natal", entityType: "planet", entityKey: "Asc" },
  { term: "下降点", kind: "astrology", menu: "astrochart", group: "planet-dsc", techniqueKey: "natal", entityType: "planet", entityKey: "Desc" },
  { term: "天顶", kind: "astrology", menu: "astrochart", group: "planet-mc", techniqueKey: "natal", entityType: "planet", entityKey: "MC" },
  { term: "中天", kind: "astrology", menu: "astrochart", group: "planet-mc", techniqueKey: "natal", entityType: "planet", entityKey: "MC" },
  { term: "北交点", kind: "astrology", menu: "astrochart", group: "planet-nn", techniqueKey: "natal", entityType: "planet", entityKey: "North Node" },
  { term: "福点", kind: "astrology", menu: "astrochart", group: "planet-fortune", techniqueKey: "natal", entityType: "planet", entityKey: "Pars Fortuna" },
  { term: "土星", kind: "astrology", menu: "astrochart", group: "planet-saturn", techniqueKey: "natal", entityType: "planet", entityKey: "Saturn" },
  { term: "木星", kind: "astrology", menu: "astrochart", group: "planet-jupiter", techniqueKey: "natal", entityType: "planet", entityKey: "Jupiter" },
  { term: "金星", kind: "astrology", menu: "astrochart", group: "planet-venus", techniqueKey: "natal", entityType: "planet", entityKey: "Venus" },
  { term: "火星", kind: "astrology", menu: "astrochart", group: "planet-mars", techniqueKey: "natal", entityType: "planet", entityKey: "Mars" },
  { term: "水星", kind: "astrology", menu: "astrochart", group: "planet-mercury", techniqueKey: "natal", entityType: "planet", entityKey: "Mercury" },
  { term: "天王星", kind: "astrology", menu: "astrochart", group: "planet-uranus", techniqueKey: "natal", entityType: "planet", entityKey: "Uranus" },
  { term: "海王星", kind: "astrology", menu: "astrochart", group: "planet-neptune", techniqueKey: "natal", entityType: "planet", entityKey: "Neptune" },
  { term: "冥王星", kind: "astrology", menu: "astrochart", group: "planet-pluto", techniqueKey: "natal", entityType: "planet", entityKey: "Pluto" },
];

const PLANET_KEY_MAP: Record<string, string> = {
  太阳: "Sun",
  月亮: "Moon",
  水星: "Mercury",
  金星: "Venus",
  火星: "Mars",
  木星: "Jupiter",
  土星: "Saturn",
  天王星: "Uranus",
  海王星: "Neptune",
  冥王星: "Pluto",
  北交点: "North Node",
  南交点: "South Node",
  福点: "Pars Fortuna",
  上升点: "Asc",
  上升: "Asc",
  下降点: "Desc",
  下降: "Desc",
  天顶: "MC",
  中天: "MC",
  天底: "IC",
  ASC: "Asc",
  DSC: "Desc",
  MC: "MC",
  IC: "IC",
};

const PILLAR_KEY_MAP: Record<string, { key: string; type: string; tech: string }> = {
  年柱: { key: "year_pillar", type: "pillar", tech: "bazi" },
  月柱: { key: "month_pillar", type: "pillar", tech: "bazi" },
  日柱: { key: "day_pillar", type: "pillar", tech: "bazi" },
  时柱: { key: "hour_pillar", type: "pillar", tech: "bazi" },
  大运: { key: "dayun", type: "dayun", tech: "dayun" },
  流年: { key: "liunian", type: "liunian", tech: "dayun" },
};

const PALACE_KEY_MAP: Record<string, string> = {
  命宫: "palace_ming",
  身宫: "palace_shen",
  兄弟宫: "palace_xiongdi",
  夫妻宫: "palace_fuqi",
  子女宫: "palace_zinv",
  财帛宫: "palace_caibo",
  疾厄宫: "palace_jie",
  迁移宫: "palace_qianyi",
  交友宫: "palace_jiaoyou",
  奴仆宫: "palace_jiaoyou",
  官禄宫: "palace_guanlu",
  事业宫: "palace_guanlu",
  田宅宫: "palace_tianzhai",
  福德宫: "palace_fude",
  父母宫: "palace_fumu",
};

const STEMS = "甲乙丙丁戊己庚辛壬癸";
const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const ZIWEI_PALACES = "命宫|身宫|兄弟宫|夫妻宫|子女宫|财帛宫|疾厄宫|迁移宫|交友宫|奴仆宫|官禄宫|事业宫|田宅宫|福德宫|父母宫";
const ZIWEI_STARS = "紫微|天机|太阳|武曲|天同|廉贞|天府|太阴|贪狼|巨门|天相|天梁|七杀|破军|左辅|右弼|文昌|文曲|天魁|天钺|禄存|天马|火星|铃星|擎羊|陀罗|地空|地劫";
const SIHUA_TAGS = "化禄|化权|化科|化忌";
const ASTRO_BODIES = "太阳|月亮|水星|金星|火星|木星|土星|天王星|海王星|冥王星|北交点|南交点|福点|上升点|下降点|天顶|中天|天底";
const ASTRO_TARGETS = `${ASTRO_BODIES}|上升|下降|MC|ASC|DSC|IC`;
const ASTRO_ASPECTS = "合相|相合|合|刑|相刑|冲|相冲|对冲|拱|三合|六合|四分相";
const ZODIAC_SIGNS = "白羊|金牛|双子|巨蟹|狮子|处女|天秤|天蝎|射手|摩羯|水瓶|双鱼";
const QIMEN_DOORS = "休门|生门|伤门|杜门|景门|死门|惊门|开门";
const QIMEN_STARS = "天蓬|天任|天冲|天辅|天英|天芮|天柱|天心|天禽";
const QIMEN_PALACES = "坎一宫|坤二宫|震三宫|巽四宫|中五宫|乾六宫|兑七宫|艮八宫|离九宫";
const QIMEN_STRUCTS = "值符|值使|三奇六仪|三奇|伏吟|反吟";
const LIUYAO_YAO = "初九|初六|九二|六二|九三|六三|九四|六四|九五|六五|上九|上六|用九|用六|世爻|应爻|动爻|变爻";
const LIUREN_TERMS = "四课三传|四课|三传|初传|中传|末传";
const BAZI_STEM_ELEM = "(?:甲木|乙木|丙火|丁火|戊土|己土|庚金|辛金|壬水|癸水)(?:日主|日元)?";
const BAZI_SHISHEN = "正官格|七杀格|偏官格|伤官格|食神格|正印格|偏印格|正财格|偏财格|正官|七杀|偏官|伤官|食神|正财|偏财|正印|偏印|比肩|劫财";
const ZIWEI_STANDALONE_STARS = "紫微星|天机|武曲|天同|廉贞|天府|太阴|贪狼|巨门|天相|天梁|破军|文昌|文曲|禄存|擎羊|陀罗";

const COMPOUND_PATTERNS: readonly string[] = [
  `(?:${ZIWEI_PALACES})[：:\\s]?(?:${ZIWEI_STARS})(?:${SIHUA_TAGS})?`,
  `(?:${ZIWEI_STARS})(?:${SIHUA_TAGS})`,
  `(?:年柱|月柱|日柱|时柱|大运|流年)[：:\\s]?[${STEMS}][${BRANCHES}]`,
  BAZI_STEM_ELEM,
  BAZI_SHISHEN,
  `(?:${ASTRO_BODIES})(?:${ASTRO_ASPECTS})(?:${ASTRO_TARGETS})`,
  `(?:${ASTRO_BODIES}|上升|天顶|中天)(?:落|在)?(?:(?:${ZODIAC_SIGNS})座?|第?(?:1[0-2]|[1-9])宫)`,
  ZIWEI_STANDALONE_STARS,
  SIHUA_TAGS,
  QIMEN_DOORS,
  QIMEN_STARS,
  QIMEN_PALACES,
  QIMEN_STRUCTS,
  LIUYAO_YAO,
  LIUREN_TERMS,
];

const RULE_MAP = new Map<string, CitationRule>(CITATION_RULES.map((rule) => [rule.term, rule]));
const ESCAPED_STATIC_TERMS = CITATION_RULES.map((rule) => rule.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
export const COMBINED_REGEX = new RegExp(`(${[...COMPOUND_PATTERNS, ...ESCAPED_STATIC_TERMS].join("|")})`, "g");

export function resolveMatchedEntity(match: string): CitationRule | null {
  const exact = RULE_MAP.get(match);
  if (exact) return exact;

  const baziMatch = new RegExp(`^(年柱|月柱|日柱|时柱|大运|流年)[：:\\s]?([${STEMS}][${BRANCHES}])$`).exec(match);
  if (baziMatch) {
    const meta = PILLAR_KEY_MAP[baziMatch[1]!]!;
    return {
      term: match,
      kind: "bazi",
      menu: "bazi",
      group: `${meta.key}:${baziMatch[2]}`,
      techniqueKey: meta.tech,
      entityType: meta.type,
      entityKey: `${meta.key}:${baziMatch[2]}`,
    };
  }

  const zwPalaceMatch = new RegExp(`^(${ZIWEI_PALACES})[：:\\s]?(${ZIWEI_STARS})(${SIHUA_TAGS})?$`).exec(match);
  if (zwPalaceMatch) {
    const palaceKey = PALACE_KEY_MAP[zwPalaceMatch[1]!] || "palace";
    return {
      term: match,
      kind: "ziwei",
      menu: "ziwei",
      group: `${palaceKey}:${zwPalaceMatch[2]}`,
      techniqueKey: zwPalaceMatch[3] ? "sihua" : "ziwei",
      entityType: "palace",
      entityKey: `${palaceKey}:${zwPalaceMatch[2]}${zwPalaceMatch[3] || ""}`,
    };
  }

  const zwSihuaMatch = new RegExp(`^(${ZIWEI_STARS})(${SIHUA_TAGS})$`).exec(match);
  if (zwSihuaMatch) {
    return {
      term: match,
      kind: "ziwei",
      menu: "ziwei",
      group: `sihua:${match}`,
      techniqueKey: "sihua",
      entityType: "sihua",
      entityKey: match,
    };
  }

  const aspectMatch = new RegExp(`^(${ASTRO_BODIES})(${ASTRO_ASPECTS})(${ASTRO_TARGETS})$`).exec(match);
  if (aspectMatch) {
    const left = PLANET_KEY_MAP[aspectMatch[1]!] || aspectMatch[1]!;
    const right = PLANET_KEY_MAP[aspectMatch[3]!] || aspectMatch[3]!;
    return {
      term: match,
      kind: "astrology",
      menu: "astrochart",
      group: `aspect:${left}-${right}`,
      techniqueKey: "aspects",
      entityType: "aspect",
      entityKey: `${left}-${right}`,
    };
  }

  const placementMatch = new RegExp(`^(${ASTRO_BODIES}|上升|天顶|中天)(?:落|在)?(?:(${ZODIAC_SIGNS})座?|第?(1[0-2]|[1-9])宫)$`).exec(match);
  if (placementMatch) {
    const body = PLANET_KEY_MAP[placementMatch[1]!] || placementMatch[1]!;
    return {
      term: match,
      kind: "astrology",
      menu: "astrochart",
      group: `planet-${body.toLowerCase()}-${placementMatch[2] || placementMatch[3] || "pos"}`,
      techniqueKey: "natal",
      entityType: "planet",
      entityKey: body,
    };
  }

  if (new RegExp(`^${BAZI_STEM_ELEM}$`).test(match)) {
    return { term: match, kind: "bazi", menu: "bazi", group: `bazi-stem:${match.slice(0, 2)}`, techniqueKey: "bazi", entityType: "daymaster", entityKey: match };
  }
  if (new RegExp(`^(?:${BAZI_SHISHEN})$`).test(match)) {
    return { term: match, kind: "bazi", menu: "bazi", group: `bazi-shishen:${match}`, techniqueKey: "bazi", entityType: "shishen", entityKey: match };
  }
  if (new RegExp(`^(?:${ZIWEI_STANDALONE_STARS})$`).test(match)) {
    return { term: match, kind: "ziwei", menu: "ziwei", group: `ziwei-star:${match}`, techniqueKey: "ziwei", entityType: "star", entityKey: match };
  }
  if (new RegExp(`^(?:${SIHUA_TAGS})$`).test(match)) {
    return { term: match, kind: "ziwei", menu: "ziwei", group: `ziwei-sihua:${match}`, techniqueKey: "sihua", entityType: "sihua", entityKey: match };
  }
  if (new RegExp(`^(?:${QIMEN_DOORS})$`).test(match)) {
    return { term: match, kind: "qimen", menu: "dunjia", group: `qimen-door:${match}`, techniqueKey: "qimen", entityType: "qimen-door", entityKey: match };
  }
  if (new RegExp(`^(?:${QIMEN_STARS})$`).test(match)) {
    return { term: match, kind: "qimen", menu: "dunjia", group: `qimen-star:${match}`, techniqueKey: "qimen", entityType: "qimen-star", entityKey: match };
  }
  if (new RegExp(`^(?:${QIMEN_PALACES}|${QIMEN_STRUCTS})$`).test(match)) {
    return { term: match, kind: "qimen", menu: "dunjia", group: `qimen-struct:${match}`, techniqueKey: "qimen", entityType: "qimen-palace", entityKey: match };
  }
  if (new RegExp(`^(?:${LIUYAO_YAO})$`).test(match)) {
    return { term: match, kind: "guazhan", menu: "guazhan", group: `liuyao-yao:${match}`, techniqueKey: "liuyao", entityType: "yao", entityKey: match };
  }
  if (new RegExp(`^(?:${LIUREN_TERMS})$`).test(match)) {
    return { term: match, kind: "liureng-gods", menu: "liureng", group: `liuren:${match}`, techniqueKey: "liureng", entityType: "liuren", entityKey: match };
  }

  return null;
}
