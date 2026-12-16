import { DIRECTION_TECHNIQUES } from "../direction/directionConstants";
import { TECHNIQUE_MENU } from "../design/techniqueMenu";
import type { TechniqueRouteEntry } from "./provenanceContracts";

const CORE_TECHNIQUE_OVERRIDES: readonly TechniqueRouteEntry[] = [
  // 西洋占星核心
  {
    key: "natal",
    kind: "astrology",
    menu: "astrochart",
    label: "西洋占星",
    category: "western",
    aliases: ["astrochart", "astrology", "astro", "本命星盘", "本命盘", "星盘", "占星", "本命星曜与宫位", "西洋占星（本命）"],
  },
  {
    key: "aspects",
    kind: "astrology",
    menu: "astrochart",
    label: "相位格局",
    category: "western",
    aliases: ["相位格局与出入相", "星盘（相位格局与出入相）", "相位"],
  },
  {
    key: "dignities",
    kind: "astrology",
    menu: "astrochart",
    label: "古典尊贵力量",
    category: "western",
    aliases: ["古典尊贵力量 (Dignities)", "星盘（古典尊贵力量 (Dignities)）", "尊贵度", "庙旺落陷"],
  },
  {
    key: "astrochart3D",
    kind: "chart3d",
    menu: "astrochart3D",
    label: "3D星盘",
    category: "western",
    aliases: ["chart3d", "三维星盘", "立体星盘"],
  },
  // 东方命理核心
  {
    key: "bazi",
    kind: "bazi",
    menu: "bazi",
    label: "四柱八字",
    category: "eastern",
    aliases: ["八字", "四柱", "四柱八字与十神", "八字命盘", "子平八字", "八字原局"],
  },
  {
    key: "dayun",
    kind: "bazi",
    menu: "bazi",
    label: "大运流年",
    category: "eastern",
    aliases: ["大运交运与流年", "八字（大运交运与流年）", "八字大运", "八字流年", "大运", "流年"],
  },
  {
    key: "ziwei",
    kind: "ziwei",
    menu: "ziwei",
    label: "紫微斗数",
    category: "eastern",
    aliases: ["紫微", "紫微斗数十二宫全景", "紫微命盘"],
  },
  {
    key: "sihua",
    kind: "ziwei",
    menu: "ziwei",
    label: "生年四化",
    category: "eastern",
    aliases: ["生年四化与流年运化", "紫微斗数（生年四化与流年运化）", "飞星四化", "紫微四化", "四化"],
  },
  {
    key: "qizheng",
    kind: "qizhengkin",
    menu: "guolao",
    label: "七政四余",
    category: "eastern",
    aliases: ["guolao", "qizhengkin", "七政", "七政四余（七政）", "果老星宗", "果老"],
  },
  // 印度占星（修正：menu 必须是 "indiachart"，不是 "india"）
  {
    key: "vedic",
    kind: "india",
    menu: "indiachart",
    label: "印度占星",
    category: "vedic",
    aliases: ["india", "indiachart", "indiachart_current", "jyotish", "印度吠陀占星", "印度吠陀占星 (Jyotish)", "吠陀占星", "印占"],
  },
  {
    key: "nakshatra",
    kind: "india",
    menu: "indiachart",
    label: "吠陀二十七月宿",
    category: "vedic",
    aliases: ["印度占星（吠陀二十七月宿 (Nakshatras)）", "二十七宿", "月宿", "nakshatras"],
  },
  {
    key: "dasha",
    kind: "india",
    menu: "indiachart",
    label: "达夏大运",
    category: "vedic",
    aliases: ["维姆绍塔里达夏限运 (Vimshottari Dasha)", "印度占星（维姆绍塔里达夏限运 (Vimshottari Dasha)）", "vimshottari", "达夏"],
  },
  // 合盘（修正：menu 必须是 "relativechart"，不是 "relative"）
  {
    key: "relative",
    kind: "synastry",
    menu: "relativechart",
    label: "合盘",
    category: "western",
    aliases: ["relativechart", "synastry", "关系盘", "双人合盘"],
  },
  // 大六壬（修正：kind 必须是 "liureng-gods"）
  {
    key: "liureng",
    kind: "liureng-gods",
    menu: "liureng",
    label: "大六壬",
    category: "divination",
    aliases: ["liuren", "liureng-gods", "六壬", "六壬神课"],
  },
  // 周易六爻（修正：kind 与 menu 均必须是 "guazhan"）
  {
    key: "liuyao",
    kind: "guazhan",
    menu: "guazhan",
    label: "六爻",
    category: "divination",
    aliases: ["guazhan", "sixyao", "周易六爻", "周易六爻纳甲", "纳甲六爻", "卦占"],
  },
  // 奇门遁甲
  {
    key: "qimen",
    kind: "qimen",
    menu: "dunjia",
    label: "奇门遁甲",
    category: "divination",
    aliases: ["dunjia", "奇门", "奇门遁甲九宫格局", "遁甲"],
  },
  // 太乙、三式、分至、风水、塔罗
  {
    key: "taiyi",
    kind: "taiyi",
    menu: "taiyi",
    label: "太乙",
    category: "divination",
    aliases: ["太乙神数", "太乙神数十六宫"],
  },
  {
    key: "sanshiunited",
    kind: "sanshi",
    menu: "sanshiunited",
    label: "三式合一",
    category: "divination",
    aliases: ["sanshi", "三式"],
  },
  {
    key: "jieqi",
    kind: "fenzhi",
    menu: "jieqichart",
    label: "节气盘",
    category: "divination",
    aliases: ["jieqichart", "jieqipan", "fenzhi", "分至", "节气", "jieqi_meta", "jieqi_chunfen", "jieqi_xiazhi", "jieqi_qiufen", "jieqi_dongzhi"],
  },
  {
    key: "fengshui",
    kind: "fengshui",
    menu: "fengshui",
    label: "风水",
    category: "divination",
    aliases: ["堪舆", "玄空飞星", "八宅"],
  },
  {
    key: "tarot",
    kind: "tarot",
    menu: "tarot",
    label: "塔罗",
    category: "divination",
    aliases: ["塔罗牌阵", "雷诺曼"],
  },
  // 派生产物聚合键与别名补齐
  {
    key: "astrochart_like",
    kind: "germany",
    menu: "auxchart",
    subtab: "hellenastro",
    label: "十三分盘 / 派生盘",
    category: "western",
    aliases: ["chart13", "派生盘"],
  },
  {
    key: "germany",
    kind: "germany",
    menu: "auxchart",
    subtab: "germanytech",
    label: "量化盘",
    category: "western",
    aliases: ["germanytech", "汉堡盘", "汉堡学派", "90°中点盘"],
  },
  {
    key: "jinkou",
    kind: "jinkou",
    menu: "cnyibu",
    subtab: "jinkou",
    label: "金口诀",
    category: "divination",
    aliases: ["大六壬金口诀"],
  },
];

const DIRECTION_ALIASES: Record<string, readonly string[]> = {
  progressions: ["prog", "二次推运", "次限推运", "星运-二次推运", "推运"],
  zodialrelease: ["zodiacalrelease", "zodiacrelease", "黄道释放", "黄道星释", "星运-黄道星释"],
  decennials: ["decennial", "星运-十年大运", "十年大运"],
  solarreturn: ["太阳回归日返照", "太阳回归日返照 (Solar Return)", "星运-太阳返照", "太阳返照"],
  lunarreturn: ["星运-月亮返照", "月亮返照"],
  firdaria: ["法达星限推运", "法达星限推运 (Firdaria)", "星运-法达星限", "法达星限"],
  profection: ["年限法", "年限法 (Profection)", "小限年法", "星运-小限法", "小限法"],
  primarydirect: ["星运-主限法", "主限法"],
  primarydirchart: ["星运-主限法盘", "主限法盘"],
  primarydirsphere: ["主限天球"],
  distributions: ["星运-界推运", "界推运"],
  agepoint: ["星运-年龄推进点", "年龄推进点"],
  solararc: ["星运-太阳弧", "太阳弧"],
  givenyear: ["星运-流年法", "流年法", "流年行运"],
  ephemeris: ["星运-星历", "星历"],
  returntimeline: ["星运-回归轴", "回归轴"],
  prenatalsyzygy: ["星运-产前朔望", "产前朔望"],
  vedicprog: ["星运-恒星推运", "恒星推运"],
  balbillus: ["星运-Balbillus", "Balbillus"],
  triplicityrulers: ["星运-三分主星", "三分主星"],
  keypoints: ["星运-数字相位", "数字相位"],
  lunationphase: ["星运-月相推运", "月相推运"],
  extrareturns: ["星运-多重回归", "多重回归"],
  yearsystem129: ["星运-129年系统", "129年系统"],
  planetaryages: ["星运-行星年龄", "行星年龄"],
  planetaryarc: ["星运-行星弧", "行星弧"],
  persiandirected: ["星运-波斯向运", "波斯向运"],
  jaynesprog: ["星运-赤纬推运", "赤纬推运"],
  neroman: ["星运-演进推运", "演进推运"],
  bezzafigure: ["星运-推运图", "推运图"],
  jayprofection: ["星运-周日小限", "周日小限"],
  michon: ["星运-双黄道", "双黄道"],
  timelords: ["星运-时主轮转", "时主轮转"],
};

function buildDirectionEntries(): TechniqueRouteEntry[] {
  const entries: TechniqueRouteEntry[] = [
    {
      key: "direction",
      kind: "astrology",
      menu: "direction",
      label: "星运",
      category: "western",
      aliases: ["星运推运", "推运台"],
    },
  ];
  for (const tech of DIRECTION_TECHNIQUES) {
    const aliases = new Set<string>([
      tech.name,
      `星运-${tech.name}`,
      ...(tech.altName ? tech.altName.split("/").map((item) => item.trim()).filter(Boolean) : []),
      ...(DIRECTION_ALIASES[tech.key] ?? []),
    ]);
    entries.push({
      key: tech.key,
      kind: "astrology",
      menu: "direction",
      subtab: tech.key,
      label: tech.name,
      category: "western",
      aliases: Array.from(aliases),
    });
  }
  return entries;
}

function buildMenuDerivedEntries(): TechniqueRouteEntry[] {
  const entries: TechniqueRouteEntry[] = [];
  for (const menu of TECHNIQUE_MENU) {
    if (menu.page && !menu.kind) continue;
    const category: TechniqueRouteEntry["category"] =
      menu.id === "indiachart"
        ? "vedic"
        : menu.group === "卜" || menu.id === "calendar" || menu.id === "zeri" || menu.id === "cntradition"
          ? "divination"
          : menu.id === "bazi" || menu.id === "ziwei" || menu.id === "guolao" || menu.id === "shusuan" || menu.id === "mingother"
            ? "eastern"
            : "western";

    if (menu.kind) {
      entries.push({
        key: menu.id,
        kind: menu.kind,
        menu: menu.id,
        label: menu.label,
        category,
      });
    }

    for (const subtab of menu.subtabs ?? []) {
      const subKind = subtab.kind || menu.kind;
      if (!subKind) continue;
      const aliases: string[] = [];
      if (menu.id === "calendar") {
        aliases.push(`calendar-${subtab.id}`);
        if (subtab.id === "huangli") aliases.push("老黄历日课", "黄历", "老黄历");
        if (subtab.id === "tongshu") aliases.push("通书", "通书择日");
        if (subtab.id === "rizi") aliases.push("日子馆择日", "日子馆");
      }
      if (subtab.id === "lingqi") aliases.push("lingqijing", "灵棋经");
      if (subtab.id === "huangji") aliases.push("wangji", "皇极经世");
      if (subtab.id === "cetian") aliases.push("cetian-yiyu", "策天飞星");
      if (subtab.id === "babylon") aliases.push("巴比伦占星");
      if (subtab.id === "dongya") aliases.push("东亚诸术");
      if (subtab.id === "zhufang") aliases.push("诸方杂术");
      if (subtab.id === "otherbu") aliases.push("骰子");
      if (subtab.id === "Comp") aliases.push("比较盘");
      if (subtab.id === "Composite") aliases.push("组合盘");
      if (subtab.id === "Synastry") aliases.push("影响盘");
      if (subtab.id === "TimeSpace") aliases.push("时空中点盘");
      if (subtab.id === "Marks") aliases.push("马克斯盘");
      if (subtab.id === "Score") aliases.push("关系量化");
      if (subtab.id === "Ashtakoota") aliases.push("八重合");

      entries.push({
        key: subtab.id,
        kind: subKind,
        menu: menu.id,
        subtab: subtab.id,
        label: subtab.label,
        category,
        aliases: aliases.length ? aliases : undefined,
      });
    }
  }
  return entries;
}

export function mergeRouteTable(): TechniqueRouteEntry[] {
  const ordered: TechniqueRouteEntry[] = [];
  const seenKeys = new Set<string>();
  const pushAll = (items: readonly TechniqueRouteEntry[]) => {
    for (const item of items) {
      const normKey = item.key.trim().toLowerCase();
      if (!normKey || seenKeys.has(normKey)) continue;
      seenKeys.add(normKey);
      ordered.push(item);
    }
  };
  pushAll(CORE_TECHNIQUE_OVERRIDES);
  pushAll(buildDirectionEntries());
  pushAll(buildMenuDerivedEntries());
  return ordered;
}
