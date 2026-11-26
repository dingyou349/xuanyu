import type { ModuleDefinition } from "../../types";
import { withTruthfulCoverage } from "../../platform/nativeCapabilities";
import { LIUREN_QI_METHODS } from "../../platform/liureng/compute";
import { INDIA_CONTRACT_FIELDS } from "../../platform/india/contractOptions";
import { GEOMANCY_CONTRACT_FIELDS } from "../../platform/geomancy/options";
import { SPACE_CENTERS } from "../../platform/spaceCenters";

/**
 * 完整模块目录（46+ kind）。
 *
 * `coverage` 不是手写的「宣传口径」，而是由 `platform/nativeCapabilities.ts`（唯一真值表）
 * 收口：**不可达**的 kind 一律不得宣称 `complete-core`（见 `withTruthfulCoverage`）。
 * 历史上 `qizhengkin / germany / analysis / synastry / composite` 五个 kind 标了
 * `complete-core` 却既不进建盘白名单也没有面板自算通道，用户点进去必失败（gap-inventory D5）。
 * 现在这类虚标会被派生逻辑降级，并被 web/tests/native-capability-consistency.test.ts 拦截。
 */
const DECLARED_MODULES: ModuleDefinition[] = [
  // ── 基础排盘 (3) ──
  {
    kind: "astrology",
    label: "占星星盘",
    group: "基础排盘",
    description: "出生星盘与行星位置",
    coverage: "complete-core",
    optionFields: [],
  },
  {
    kind: "bazi",
    label: "四柱八字",
    group: "基础排盘",
    description: "四柱、运势与完整核心数据",
    coverage: "complete-core",
    optionFields: [],
  },
  {
    kind: "ziwei",
    label: "紫微斗数",
    group: "基础排盘",
    description: "十二宫与星曜数据",
    coverage: "complete-core",
    optionFields: [],
  },

  // ── 传统术数 (18) ──
  {
    kind: "qimen",
    label: "奇门遁甲",
    group: "传统术数",
    description: "局法、九宫与分栏数据",
    coverage: "complete-core",
    optionFields: [
      // 表单不再提供「起盘方式」(qimenMode)：它与结果面板左栏的「排盘」(盘家 paiPanType)
      // 是两个并存的选择器，取值空间还不同（后端模式名 vs 盘家 0..6），而**路由判定只读盘家**
      // （`resolveQimenRoute`），后端链路里表单值会被盘家推导值覆盖 —— 即「改了没用」。
      // 现收敛为盘家一处：起盘方式在结果页左栏「排盘」下拉里选（参考端同样只有一处）。
      {
        key: "qijuMethod",
        label: "定局法",
        type: "select",
        required: false,
        default: "zhirun",
        choices: [
          { value: "zhirun", label: "置闰" },
          { value: "chaibu", label: "拆补" },
          { value: "maoshan", label: "茅山" },
          { value: "wurun", label: "无闰" },
        ],
      },
      {
        key: "school",
        label: "盘式",
        type: "select",
        required: false,
        default: "转盘",
        choices: [
          { value: "转盘", label: "转盘" },
          { value: "飞盘", label: "飞盘" },
        ],
      },
    ],
  },
  {
    kind: "taiyi",
    label: "太乙",
    group: "传统术数",
    description: "十六宫 · 核心算法（六计类 × 四积年 + 命法）",
    coverage: "partial-core",
    optionFields: [
      {
        key: "style",
        label: "计类",
        type: "integer",
        required: false,
        default: 3,
        min: 0,
        max: 5,
        choices: [
          { value: 0, label: "年计" },
          { value: 1, label: "月计" },
          { value: 2, label: "日计" },
          { value: 3, label: "时计" },
          { value: 4, label: "分计" },
          { value: 5, label: "太乙命法" },
        ],
      },
      {
        key: "tn",
        label: "积年法（命法不适用）",
        type: "integer",
        required: false,
        default: 0,
        min: 0,
        max: 3,
        choices: [
          { value: 0, label: "太乙统宗" },
          { value: 1, label: "太乙金镜" },
          { value: 2, label: "太乙淘金歌" },
          { value: 3, label: "太乙局" },
        ],
      },
      {
        key: "sex",
        label: "命法性别",
        type: "integer",
        required: false,
        min: 0,
        max: 1,
        choices: [
          { value: 1, label: "男" },
          { value: 0, label: "女" },
        ],
      },
    ],
  },
  {
    kind: "jinkou",
    label: "金口诀",
    group: "传统术数",
    description: "四位、行表与盘面数据",
    coverage: "complete-core",
    coverageNote: "四位、天地神将盘与行表按真实结果呈现；结果页展示金口诀盘、四位表、天地神将盘与分段，缺段显式未取数。",

    optionFields: [
      {
        key: "difen",
        label: "地分",
        type: "select",
        required: false,
        default: "auto",
        choices: [{ value: "auto", label: "自动（按占时支）" }, ...["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"].map((v) => ({ value: v, label: v }))],
      },
      {
        key: "yuejiang",
        label: "月将（可选）",
        type: "select",
        required: false,
        choices: ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"].map((v) => ({ value: v, label: v })),
      },
      {
        key: "zhanshi",
        label: "占时（可选）",
        type: "select",
        required: false,
        choices: ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"].map((v) => ({ value: v, label: v })),
      },
    ],
  },
  {
    kind: "wangji",
    label: "皇极经世",
    group: "传统术数",
    description: "卦象、历史与经典分栏",
    coverage: "complete-core",
    coverageNote: "皇极经世卦象、历史序列、心易与经典全文按真实结果呈现；结果页按需展开经典书目与全文，缺段显式未取数。",

    optionFields: [],
  },
  {
    kind: "wuzhao",
    label: "五兆",
    group: "传统术数",
    description: "位置、卦象与分栏数据",
    coverage: "complete-core",
    coverageNote: "五兆位置、卦象流转与分仪细则按真实结果呈现；结果页展示五兆卦位盘、位置表与分段。",

    optionFields: [
      { key: "number", label: "起数", type: "integer", required: false, default: 0, min: 0, max: 9 },
    ],
  },
  {
    kind: "taixuan",
    label: "太玄",
    group: "传统术数",
    description: "太玄结构与分栏数据",
    coverage: "complete-core",
    coverageNote: "太玄结构、四重、星宿与八十一首全文按真实结果呈现；结果明细展示分段、首/表。",

    optionFields: [
      { key: "seed", label: "起筮种子", type: "castSeed", required: false, max: 999999999 },
    ],
  },
  {
    kind: "jingjue",
    label: "荆诀",
    group: "传统术数",
    description: "荆诀结构与分栏数据",
    coverage: "complete-core",
    coverageNote: "荆诀分组、余数、卦象与全部卦按真实结果呈现；结果明细展示分段、分组表。",

    optionFields: [
      { key: "seed", label: "起筮种子", type: "castSeed", required: false, max: 999999999 },
    ],
  },
  {
    kind: "shenyishu",
    label: "神易数",
    group: "传统术数",
    description: "季节、出生与分栏数据",
    coverage: "complete-core",
    coverageNote: "季节、四柱、十神角色、连山/归藏、五行神煞与吉凶按真实结果呈现；结果明细展示分段。",

    optionFields: [],
  },
  {
    kind: "shaozi",
    label: "邵子神数",
    group: "数算",
    description: "四柱、基础信息与分栏数据",
    coverage: "partial-core",
    optionFields: [],
  },
  {
    kind: "tieban",
    label: "铁板神数",
    group: "数算",
    description: "四柱、铁板数据与分栏数据",
    coverage: "partial-core",
    coverageNote:
      "可复原框架层由本地实算；秘传层（乾坤甲流度全表/斗宫十二刻/太玄起数调整数）与精确条文号由条文库提供，缺真实四柱时页内显式「未取数」，不推不造。",
    optionFields: [],
  },
  {
    kind: "fendjing",
    label: "鬼谷分定经",
    group: "数算",
    description: "分定经结构与分栏数据",
    coverage: "complete-core",
    coverageNote:
      "两头钳取干、命格、判断与六部古歌按真实结果呈现；结果明细展示四柱、分段与命格诗，缺段时显式未取数。",
    optionFields: [],
  },
  {
    kind: "beiji",
    label: "北极神数",
    group: "数算",
    description: "北极神数分栏数据",
    coverage: "complete-core",
    coverageNote:
      "年干支、时辰、刻法与九项条文、八步大运按真实结果呈现；结果明细展示分段、条文查询表与大运表。",
    optionFields: [],
  },
  {
    kind: "nanji",
    label: "南极神数",
    group: "数算",
    description: "南极神数分栏数据",
    coverage: "complete-core",
    coverageNote:
      "四柱、宫部、大运、条目与密码按真实结果呈现；结果明细展示宫部条目表、查询条目与密码/神数。",
    optionFields: [],
  },
  {
    kind: "chunzi",
    label: "蠢子数",
    group: "数算",
    description: "蠢子数结构与分栏数据",
    coverage: "complete-core",
    coverageNote:
      "宿度、七政、度数、地支代码与诗词检索按真实结果呈现；结果明细展示四柱、起数代码、匹配诗词与六亲分析。",
    optionFields: [],
  },
  {
    kind: "canping",
    label: "邵子参评数",
    group: "数算",
    description: "参评命数、部别日宫与行运数据",
    coverage: "complete-core",
    optionFields: [],
  },
  {
    kind: "heluo",
    label: "河洛理数",
    group: "数算",
    description: "先天后天、元会运世与天地数",
    coverage: "partial-core",
    optionFields: [],
  },
  {
    kind: "zhengchuan",
    label: "神数正传",
    group: "数算",
    description: "秘诀流派真经起数与推演数据",
    coverage: "partial-core",
    optionFields: [],
  },
  {
    kind: "shusuan",
    label: "数算",
    group: "数算",
    description: "九大门派条文推演 · 邵子/铁板/鬼谷等",
    coverage: "partial-core",
    coverageNote:
      "数算九派共用一块工作台：邵子神数/河洛理数/大定/六亲四派为真实实算；铁板神数提供可复原框架层；鬼谷分定经/北极神数/南极神数/蠢子数四派依赖「经计算服务」，暂不支持，页内会如实说明。",
    optionFields: [],
  },
  {
    kind: "xianqin",
    label: "万化仙禽",
    group: "传统术数",
    description: "宫位卡片、规则与分栏数据",
    coverage: "partial-core",
    coverageNote:
      "演禽盘与事盘存档由本地历法实算（无需联网）：起禽四法、翻禽倒将活曜、投胎度数、黄黑道建除、择日吉凶、拆字与宿曜；域外（BC/万年后）农历月桥未取数。",

    optionFields: [],
  },
  {
    kind: "dongya", label: "东亚诸术", group: "传统术数",
    description: "藏历藏占、蒙古、算命学、九星、洛书与易卦星盘",
    coverage: "complete-core", optionFields: [],
  },
  {
    kind: "zhufang", label: "诸方杂术", group: "传统术数",
    description: "玛雅历、十三月亮历、人类图与灵名字母",
    coverage: "complete-core", optionFields: [],
  },
  {
    kind: "qizhengkin",
    label: "七政四余",
    group: "传统术数",
    description: "星曜、宫位、大运、流时、择日、张果断语与神煞",
    coverage: "complete-core",
    coverageNote:
      "星曜、今古宿界、十二宫与立命、神煞、四柱、大运、流时、择日与张果断语均按真实排盘结果呈现；缺失项显示「未取数」。",
    optionFields: [
      {
        key: "transitMode",
        label: "流年模式",
        type: "select",
        required: false,
        default: "none",
        choices: [
          { value: "none", label: "关闭（默认）" },
          { value: "same", label: "同刻" },
          { value: "now", label: "此刻" },
          { value: "custom", label: "自定日期" },
        ],
      },
      {
        key: "transitDate",
        label: "流年日期",
        type: "date",
        required: false,
      },
    ],
  },
  {
    kind: "guice",
    label: "皇极轨策",
    group: "传统术数",
    description: "十二起例 · 策轨演数 · 大定 · 卦变与三要十应（真实 实算）",
    coverage: "partial-core",
    coverageNote:
      "起卦/演数/大定/卦变/断法与三要十应均按真实结果呈现；缺失项显示「未取数」，不出示例卦。",
    optionFields: [],
  },
  {
    kind: "xiaoliuren",
    label: "小六壬",
    group: "传统术数",
    description: "三传 · 六宫/道门九宫判读 · 值年卦（真实 实算）",
    coverage: "partial-core",
    coverageNote:
      "三传、六宫/九宫、生克阶段、特例拜解已支持，面板自调 cnyibu/interpretation-history；网页预览暂不支持时不会显示示例结果。",
    optionFields: [],
  },
  {
    kind: "feigong",
    label: "飞宫小奇门",
    group: "传统术数",
    description: "起局 · 十二神星 · 十天干八门 · 流年流月 · 应期（真实 实算）",
    coverage: "partial-core",
    coverageNote:
      "四种起局法、十天干八门、十二神星、宫断/星断、流年流月与应期已支持，面板自调 cnyibu/feigong-original-native；网页预览暂不支持时不会显示示例结果。",
    optionFields: [],
  },
  {
    kind: "geomancy",
    label: "地占",
    group: "传统术数",
    description: "占读与图形数据",
    coverage: "complete-core",
    coverageNote: "十六图形、占读与点阵按真实结果呈现；结果页绘制真实图形点阵并展示占读，缺段显式未取数。",

    optionFields: [
      { key: "seed", label: "固定种子", type: "castSeed", required: false, max: 2147483647 },
      { key: "question", label: "问题", type: "text", required: false, default: "", maxLength: 1000 },
      ...GEOMANCY_CONTRACT_FIELDS,
    ],
  },
  {
    kind: "liureng-gods",
    label: "大六壬",
    group: "传统术数",
    description: "天地盘 · 四课 · 三传（九宗门起课系统）",
    coverage: "partial-core",
    coverageNote:
      "月将（中气过宫/手动）、贵人五法、昼夜贵人、天地盘、四课与三传（九宗门）、QI_METHODS 26 项起课法与分昼夜/涉害口径已由本地系统真实计算；右栏 8 页签（格局/信息/毕法/参考/概览/占断/取象/七政）均接真实盘面数据，缺字段显式「未取数」。",
    optionFields: [
      {
        key: "castMethod",
        label: "起课法",
        type: "select",
        required: false,
        default: "zheng",
        choices: LIUREN_QI_METHODS.map((method) => ({ value: method.key, label: method.name })),
      },
      {
        key: "xuanShiZhi",
        label: "选时·时辰（仅选时法）",
        type: "select",
        required: false,
        default: "",
        choices: [
          { value: "", label: "用正时" },
          ...Array.from("子丑寅卯辰巳午未申酉戌亥").map((v) => ({ value: v, label: `${v}时` })),
        ],
      },
      {
        key: "yanShuNum",
        label: "演数/报数（仅对应起课法）",
        type: "integer",
        required: false,
        default: 0,
        min: 0,
      },
      {
        key: "benmingZhi",
        label: "本命支（本命法必填）",
        type: "select",
        required: false,
        default: "",
        choices: [
          { value: "", label: "未填写" },
          ...Array.from("子丑寅卯辰巳午未申酉戌亥").map((v) => ({ value: v, label: v })),
        ],
      },
      {
        key: "xingnianZhi",
        label: "行年支（行年法必填）",
        type: "select",
        required: false,
        default: "",
        choices: [
          { value: "", label: "未填写" },
          ...Array.from("子丑寅卯辰巳午未申酉戌亥").map((v) => ({ value: v, label: v })),
        ],
      },
      {
        key: "fenZhouYe",
        label: "分昼夜",
        type: "select",
        required: false,
        default: "chenhun",
        choices: [
          { value: "chenhun", label: "晨昏分昼夜（默认）" },
          { value: "maoyou", label: "卯酉分昼夜" },
          { value: "yinshen", label: "寅申分昼夜" },
        ],
      },
      {
        key: "seHaiMethod",
        label: "涉害取舍",
        type: "select",
        required: false,
        default: "app",
        choices: [
          { value: "app", label: "仅下贼上（默认）" },
          { value: "standard", label: "标准深浅两向" },
          { value: "mengzhongji", label: "直取孟仲季" },
        ],
      },
      {
        key: "seHaiBoundary",
        label: "涉害起讫",
        type: "select",
        required: false,
        default: "app",
        choices: [
          { value: "app", label: "计起点不计本家（默认）" },
          { value: "both", label: "两端皆计" },
          { value: "neither", label: "皆不计" },
        ],
      },
      {
        key: "shiRuKe",
        label: "时入课",
        type: "boolean",
        required: false,
        default: false,
      },
      {
        key: "guirengType", label: "贵人法", type: "integer", required: false, default: 2, min: 0, max: 4,
        choices: [
          { value: 0, label: "六壬法（昼夜贵人）" },
          { value: 1, label: "遁甲法" },
          { value: 2, label: "星占法（甲戊庚牛羊）" },
          { value: 3, label: "甲戊兼牛羊" },
          { value: 4, label: "干合阳阴贵" },
        ],
      },
      {
        key: "diurnal", label: "昼夜（贵人）", type: "select", required: false, default: "auto",
        choices: [
          { value: "auto", label: "自动（卯至申为昼）" },
          { value: "day", label: "昼占" },
          { value: "night", label: "夜占" },
        ],
      },
      {
        key: "yuejiangMethod", label: "月将取法", type: "select", required: false, default: "zhongqi",
        choices: [
          { value: "zhongqi", label: "中气过宫" },
          { value: "manual", label: "手动指定" },
        ],
      },
      {
        key: "yuejiang", label: "月将（手动）", type: "select", required: false, default: "子",
        choices: Array.from("子丑寅卯辰巳午未申酉戌亥").map((v) => ({ value: v, label: v })),
      },
      {
        key: "yinyangSystem", label: "阴阳归属", type: "select", required: false, default: "default",
        choices: [
          { value: "default", label: "旦暮系（默认）" },
          { value: "yinyang", label: "星历考原阴阳系" },
        ],
      },
    ],
  },

  // ── 占星技术 (6) ──
  {
    kind: "india",
    label: "印度占星",
    group: "占星技术",
    description: "星盘、印度占星分析与分盘",
    coverage: "complete-core",
    optionFields: INDIA_CONTRACT_FIELDS,
  },
  {
    kind: "germany",
    label: "德国占星",
    group: "占星技术",
    description: "中点、相位、虚星与宫位框架",
    coverage: "complete-core",
    optionFields: [],
  },
  {
    kind: "analysis",
    label: "占星综合分析",
    group: "占星技术",
    description: "格局、尊贵、分布与主题主星",
    coverage: "complete-core",
    optionFields: [],
  },
  {
    kind: "harmonic",
    label: "谐波盘",
    group: "占星技术",
    description: "谐波位置与星盘",
    coverage: "complete-core",
    optionFields: [
      { key: "harmonic", label: "谐波数", type: "integer", required: false, default: 9, min: 1, max: 360 },
    ],
  },
  {
    kind: "draconic",
    label: "龙首盘",
    group: "占星技术",
    description: "龙首盘位置与星盘",
    coverage: "complete-core",
    optionFields: [],
  },
  {
    kind: "relocation",
    label: "重定位盘",
    group: "占星技术",
    description: "目标坐标下的重定位星盘",
    coverage: "complete-core",
    optionFields: [
      { key: "relocationLatitude", label: "重定位纬度", type: "number", required: true, min: -90, max: 90 },
      { key: "relocationLongitude", label: "重定位经度", type: "number", required: true, min: -180, max: 180 },
    ],
  },

  // ── 推运合盘 (9) ──
  {
    kind: "secondary",
    label: "次限与进展",
    group: "推运合盘",
    description: "进展方法与年龄天数",
    coverage: "complete-core",
    optionFields: [
      { key: "targetDate", label: "目标日期", type: "date", required: true, maxLength: 12 },
      { key: "targetTime", label: "目标时间", type: "time", required: true, maxLength: 8 },
    ],
  },
  {
    kind: "synastry",
    label: "比较盘",
    group: "推运合盘",
    description: "双人星盘与相位",
    coverage: "complete-core",
    optionFields: [
      { key: "secondDate", label: "第二人出生日期", type: "date", required: true, maxLength: 12 },
      { key: "secondTime", label: "第二人出生时间", type: "time", required: true, maxLength: 8 },
      { key: "secondZone", label: "第二人时区", type: "zone", required: true, maxLength: 6 },
      { key: "secondLatitude", label: "第二人纬度", type: "number", required: true, min: -90, max: 90 },
      { key: "secondLongitude", label: "第二人经度", type: "number", required: true, min: -180, max: 180 },
      {
        key: "secondGender",
        label: "第二人性别",
        type: "select",
        required: true,
        choices: [
          { value: "male", label: "男" },
          { value: "female", label: "女" },
        ],
      },
    ],
  },
  {
    kind: "composite",
    label: "组合盘",
    group: "推运合盘",
    description: "双人组合星盘",
    coverage: "complete-core",
    optionFields: [
      { key: "secondDate", label: "第二人出生日期", type: "date", required: true, maxLength: 12 },
      { key: "secondTime", label: "第二人出生时间", type: "time", required: true, maxLength: 8 },
      { key: "secondZone", label: "第二人时区", type: "zone", required: true, maxLength: 6 },
      { key: "secondLatitude", label: "第二人纬度", type: "number", required: true, min: -90, max: 90 },
      { key: "secondLongitude", label: "第二人经度", type: "number", required: true, min: -180, max: 180 },
      {
        key: "secondGender",
        label: "第二人性别",
        type: "select",
        required: true,
        choices: [
          { value: "male", label: "男" },
          { value: "female", label: "女" },
        ],
      },
    ],
  },
  {
    kind: "profection",
    label: "小限",
    group: "推运合盘",
    description: "小限星盘与阿拉伯点",
    coverage: "complete-core",
    optionFields: [
      { key: "targetDate", label: "目标日期", type: "date", required: true, maxLength: 12 },
      { key: "targetTime", label: "目标时间", type: "time", required: true, maxLength: 8 },
      { key: "targetZone", label: "目标时区（默认出生时区）", type: "zone", required: false, maxLength: 6 },
      { key: "targetLatitude", label: "目标纬度（默认出生纬度）", type: "number", required: false, min: -90, max: 90 },
      { key: "targetLongitude", label: "目标经度（默认出生经度）", type: "number", required: false, min: -180, max: 180 },
    ],
  },
  {
    kind: "solararc",
    label: "太阳弧",
    group: "推运合盘",
    description: "本命与太阳弧星盘对照",
    coverage: "complete-core",
    optionFields: [
      { key: "targetDate", label: "目标日期", type: "date", required: true, maxLength: 12 },
      { key: "targetTime", label: "目标时间", type: "time", required: true, maxLength: 8 },
      { key: "targetZone", label: "目标时区（默认出生时区）", type: "zone", required: false, maxLength: 6 },
      { key: "targetLatitude", label: "目标纬度（默认出生纬度）", type: "number", required: false, min: -90, max: 90 },
      { key: "targetLongitude", label: "目标经度（默认出生经度）", type: "number", required: false, min: -180, max: 180 },
    ],
  },
  {
    kind: "solarreturn",
    label: "太阳返照",
    group: "推运合盘",
    description: "太阳返照盘与日期",
    coverage: "complete-core",
    optionFields: [
      { key: "targetDate", label: "目标日期", type: "date", required: true, maxLength: 12 },
      { key: "targetTime", label: "目标时间", type: "time", required: true, maxLength: 8 },
      { key: "targetZone", label: "目标时区（默认出生时区）", type: "zone", required: false, maxLength: 6 },
      { key: "targetLatitude", label: "目标纬度（默认出生纬度）", type: "number", required: false, min: -90, max: 90 },
      { key: "targetLongitude", label: "目标经度（默认出生经度）", type: "number", required: false, min: -180, max: 180 },
    ],
  },
  {
    kind: "lunarreturn",
    label: "月亮返照",
    group: "推运合盘",
    description: "月亮返照盘与日期",
    coverage: "complete-core",
    optionFields: [
      { key: "targetDate", label: "目标日期", type: "date", required: true, maxLength: 12 },
      { key: "targetTime", label: "目标时间", type: "time", required: true, maxLength: 8 },
      { key: "targetZone", label: "目标时区（默认出生时区）", type: "zone", required: false, maxLength: 6 },
      { key: "targetLatitude", label: "目标纬度（默认出生纬度）", type: "number", required: false, min: -90, max: 90 },
      { key: "targetLongitude", label: "目标经度（默认出生经度）", type: "number", required: false, min: -180, max: 180 },
    ],
  },
  {
    kind: "planetaryarc",
    label: "行星弧",
    group: "推运合盘",
    description: "指定行星弧与本命对照",
    coverage: "complete-core",
    optionFields: [
      { key: "targetDate", label: "目标日期", type: "date", required: true, maxLength: 12 },
      { key: "targetTime", label: "目标时间", type: "time", required: true, maxLength: 8 },
      { key: "targetZone", label: "目标时区（默认出生时区）", type: "zone", required: false, maxLength: 6 },
      { key: "targetLatitude", label: "目标纬度（默认出生纬度）", type: "number", required: false, min: -90, max: 90 },
      { key: "targetLongitude", label: "目标经度（默认出生经度）", type: "number", required: false, min: -180, max: 180 },
      {
        key: "arcSource",
        label: "弧来源",
        type: "select",
        required: false,
        default: "Moon",
        choices: [
          { value: "Sun", label: "太阳" },
          { value: "Moon", label: "月亮" },
          { value: "Mercury", label: "水星" },
          { value: "Venus", label: "金星" },
          { value: "Mars", label: "火星" },
          { value: "Jupiter", label: "木星" },
          { value: "Saturn", label: "土星" },
        ],
      },
    ],
  },
  {
    kind: "zodiacalrelease",
    label: "黄道释放",
    group: "推运合盘",
    description: "黄道释放时间层级",
    coverage: "complete-core",
    optionFields: [
      {
        key: "startSign",
        label: "起始星座",
        type: "select",
        required: false,
        default: "Aries",
        choices: [
          { value: "Aries", label: "白羊座" },
          { value: "Taurus", label: "金牛座" },
          { value: "Gemini", label: "双子座" },
          { value: "Cancer", label: "巨蟹座" },
          { value: "Leo", label: "狮子座" },
          { value: "Virgo", label: "处女座" },
          { value: "Libra", label: "天秤座" },
          { value: "Scorpio", label: "天蝎座" },
          { value: "Sagittarius", label: "射手座" },
          { value: "Capricorn", label: "摩羯座" },
          { value: "Aquarius", label: "水瓶座" },
          { value: "Pisces", label: "双鱼座" },
        ],
      },
      {
        key: "stopLevelIdx",
        label: "停止层级",
        type: "integer",
        required: false,
        default: 1,
        min: 0,
        max: 3,
      },
    ],
  },

  // ── 历法与空间 (3) ──
  {
    kind: "nongli",
    label: "农历与节气",
    group: "历法与空间",
    description: "农历、四柱、节气与太阳时",
    coverage: "complete-core",
    optionFields: [],
  },
  {
    kind: "calendar",
    label: "月历",
    group: "历法与空间",
    description: "指定日期所在年月的日历网格",
    coverage: "complete-core",
    optionFields: [],
  },
  {
    kind: "chart3d",
    label: "三维星图",
    group: "历法与空间",
    description: "天体与轨道的空间位置",
    coverage: "complete-core",
    optionFields: [
      {
        key: "center",
        label: "坐标中心",
        type: "select",
        required: false,
        default: "geo",
        choices: [...SPACE_CENTERS],
      },
      {
        key: "includeMoon",
        label: "包含月亮",
        type: "boolean",
        required: false,
        default: true,
      },
      {
        key: "orbitSamples",
        label: "轨道采样数",
        type: "integer",
        required: false,
        default: 96,
        min: 24,
        max: 360,
      },
    ],
  },

  // ── 辅助工具 (2) ──
  {
    kind: "auxiliary-gong12",
    label: "十二串宫",
    group: "辅助工具",
    description: "苏国圣 / 金镖门十二串宫查询与星表",
    coverage: "complete-core",
    coverageNote:
      "服务端 Gong12Helper 已在 真实 实现。",
    optionFields: [],
  },
  {
    kind: "auxiliary-pithy",
    label: "八字规则",
    group: "辅助工具",
    description: "八字断语速查表",
    coverage: "complete-core",
    coverageNote:
      "八字断语表与本机数据文件同源，按既有版式（两行合并口径）铺开；表中未收录的段落不显示。",
    optionFields: [],
  },
  {
    kind: "auxiliary-guasym",
    label: "八卦类象",
    group: "辅助工具",
    description: "上下卦与八种卦型的类象速查",
    coverage: "complete-core",
    coverageNote:
      "64 卦与 8 美易卦数据文件随包，爻变口径（本卦/互卦/上1/上2/下1/下2/旁通/覆卦及反卦）本地实现。",
    optionFields: [],
  },
];

/**
 * 最终导出：`coverage` 经单一真值表收口（不可达 ⇒ 至多 partial-core）。
 * 未标 `coverageNote` 的降级项会自动补上 `nativeCapabilities` 里的真实缺口原因。
 */
export const COMPLETE_MODULE_DIRECTORY: ModuleDefinition[] = DECLARED_MODULES.map(withTruthfulCoverage);
