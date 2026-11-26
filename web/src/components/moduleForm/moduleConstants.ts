import { numericTimeBasisOptions } from "../time/civilTimeOptions";
import type { ModuleDefinition } from "../../types";
import { withTruthfulCoverage } from "../../platform/nativeCapabilities";
import { COMPLETE_MODULE_DIRECTORY } from "./completeModuleDirectory";

/**
 * 与完整模块目录共享的模块条目只在 `completeModuleDirectory.ts` 声明一次。
 *
 * 历史上 xianqin / liureng-gods / taiyi / auxiliary-gong12 / auxiliary-pithy /
 * auxiliary-guasym 六个 kind 在这里各写了一份`ModuleDefinition`，条目文案与
 * `optionFields` 已经开始漂移（taiyi 的「命法性别」只存在于本文件，目录里缺）；
 * 派发时两表又被「目录优先」去重，用户实际只看到目录那半份。现在改为按 kind
 * 引用目录条目，本文件不再重复声明这些 kind（漂移不可能再发生）。
 */
const DIRECTORY_BY_KIND = new Map(COMPLETE_MODULE_DIRECTORY.map((m) => [m.kind, m] as const));

function sharedEntry(kind: string): ModuleDefinition {
  const entry = DIRECTORY_BY_KIND.get(kind);
  if (!entry) throw new Error(`[moduleConstants] 共享模块 ${kind} 不在 COMPLETE_MODULE_DIRECTORY`);
  return entry;
}

/**
 * 基础排盘三件套（选择器的快捷入口）。
 *
 * 只声明「哪三个 kind 出现在快捷区」，条目本身（label/description/optionFields）
 * 复用 `COMPLETE_MODULE_DIRECTORY`，不再各写一份文案 —— P1-3 之后前端只有
 * 「模块条目声明在目录、kind 能力在 nativeCapabilities」两处，本文件与注册表都
 * 只做视图/派生。
 */
export const baseModules: ModuleDefinition[] = ["astrology", "bazi", "ziwei"].map(sharedEntry);

/**
 * 客户端独立模块（两端都由 TS 引擎/面板接管）。
 *
 * `coverage` 经 `platform/nativeCapabilities.ts`（唯一真值表）收口：
 * 不可达的 kind 不得宣称 `complete-core`。
 */
const DECLARED_STANDALONE_MODULES: ModuleDefinition[] = [
  {
    kind: "suzhan",
    label: "宿占",
    group: "传统术数",
    description: "宿盘 · 二十八宿宿界/入宿度 · 宫宿与果老神煞（本地 d3 盘面）",
    coverage: "partial-core",
    coverageNote:
      "九档宿度制及入宿度由引擎计算；圆盘和星座外盘需要完整的十二星座分区，数据缺失时会说明；果老神煞表未随附时显示未取数。",
    optionFields: [],
  },
  {
    kind: "zeri",
    label: "择日",
    group: "传统术数",
    description: "十家择日工作台（天星/奇门/黄历/八字/太乙/紫微/六壬/三式/七政/印占）",
    coverage: "partial-core",
    coverageNote:
      "择日系统（条件构造/十家条件注册表/扫描/快照/方案库）已内置；十分册面板全部接线（天星/奇门/黄历/八字/太乙 + 紫微/六壬/三式本地起盘实值；七政判定/扫描与印度显示盘按需取数）；天星与七政/印度远端扫描需联网，缺则显式未取数。",
    optionFields: [],
  },
  {
    kind: "sanshi",
    label: "三式合一",
    group: "传统术数",
    description: "奇门·太乙·六壬三式联参",
    coverage: "partial-core",
    coverageNote:
      "三式起局与合参由本地联参计算（含六壬层/太乙覆盖/旬虚实神煞/合参 35 段）；外圈星曜与紫微四化段需宿主盘，缺则显式未取数。",
    optionFields: [],
  },
  {
    kind: "tongshefa",
    label: "统摄法",
    group: "传统术数",
    description: "统摄盘 · 起局与推演内核（节爻/世应/五行/五友/大局）",
    coverage: "partial-core",
    coverageNote:
      "起局与推演（八卦取用/爻位/世应/五行关系/五友/大局变爻/占观三十二法等）与 AI 快照由本地真实计算；事盘存档控件、占问时刻地点草稿与导出式 AI 分段策略本版未提供。",
    optionFields: [
      {
        key: "taiyin",
        label: "太阴", type: "select",
        required: false,
        choices: [
          { value: "乾", label: "乾" }, { value: "兑", label: "兑" }, { value: "离", label: "离" },
          { value: "震", label: "震" }, { value: "巽", label: "巽" }, { value: "坎", label: "坎" },
          { value: "艮", label: "艮" }, { value: "坤", label: "坤" },
        ], default: "巽",
      },
      {
        key: "taiyang",
        label: "太阳", type: "select",
        required: false,
        choices: [
          { value: "乾", label: "乾" }, { value: "兑", label: "兑" }, { value: "离", label: "离" },
          { value: "震", label: "震" }, { value: "巽", label: "巽" }, { value: "坎", label: "坎" },
          { value: "艮", label: "艮" }, { value: "坤", label: "坤" },
        ], default: "坤",
      },
      {
        key: "shaoyang",
        label: "少阳", type: "select",
        required: false,
        choices: [
          { value: "乾", label: "乾" }, { value: "兑", label: "兑" }, { value: "离", label: "离" },
          { value: "震", label: "震" }, { value: "巽", label: "巽" }, { value: "坎", label: "坎" },
          { value: "艮", label: "艮" }, { value: "坤", label: "坤" },
        ], default: "震",
      },
      {
        key: "shaoyin",
        label: "少阴", type: "select",
        required: false,
        choices: [
          { value: "乾", label: "乾" }, { value: "兑", label: "兑" }, { value: "离", label: "离" },
          { value: "震", label: "震" }, { value: "巽", label: "巽" }, { value: "坎", label: "坎" },
          { value: "艮", label: "艮" }, { value: "坤", label: "坤" },
        ], default: "震",
      },
    ],
  },
  sharedEntry("xianqin"),
  sharedEntry("dongya"),
  sharedEntry("zhufang"),
  {
    kind: "yizhangjing",
    label: "一掌经",
    group: "传统术数",
    description: "十二宫星 · 小限流年 · 六道品级与诗文断语（本机系统）",
    coverage: "partial-core",
    coverageNote:
      "十二宫星、小限逐岁、流年十二神、六道/品级、神煞命中与诗文断语均为本地实算，无需联网；事盘存档已接入；占问时地草稿本版未提供，缺出生输入时显式未取数。",
    optionFields: [],
  },
  {
    kind: "xiaochengtu",
    label: "小成图",
    group: "传统术数",
    description: "洛书九宫布局 · 正推/旁推 · 四象阖辟往来 · 数占应期与 K 线用宫",
    coverage: "partial-core",
    coverageNote:
      "起卦五法（手动/大衍/摇钱/两数/股价）、九宫布局、正推旁推推道、四象双口径、幅度三分、应期推演链、日候选、K 线八分支与荐宫均为本地实算，AI 快照已接入；事盘存档控件、占问时刻地名草稿与设置持久化本版未提供，缺数据处显式未取数。",
    optionFields: [],
  },
  {
    kind: "cetian-yiyu",
    label: "策天飞星·移语本",
    group: "传统术数",
    description: "策天飞星 11 项规则核对的原生计算；未完成整套命盘",
    coverage: "partial-core",
    optionFields: [],
  },
  {
    kind: "tarot",
    label: "神秘学塔罗",
    group: "传统术数",
    description: "Tarot Spread · 14 牌组 / 71 牌阵原生抽牌与解牌透镜",
    coverage: "partial-core",
    coverageNote:
      "14 牌组与 71 牌阵已全量注册；韦特/马赛/托特/黄金黎明与埃特拉/雷诺曼/基普/西比拉/扑克/黄金黎明 BOTA 共 10 套牌组有完整报告；维斯孔蒂/明基阿泰走历史系、维尔特/埃及走大陆系，均产出结构化摘要/判定/精华/计时/组合提示，仅缺完整报告长文。",
    optionFields: [],
  },
  {
    kind: "fengshui",
    label: "二十四山风水",
    group: "传统术数",
    description: "综合罗盘 · 天池指南后天八卦分金与两极标记",
    coverage: "partial-core",
    coverageNote:
      "纳气盘法与八卦阳宅法（上传底图 / 坐标标注 / 真实评分 / 龙虎灶台 / 破局危害）、理气十八派（八宅·大游年、玄空飞星、三合·十二长生水法、金锁玉关、乾坤国宝、紫白飞星、玄空六法·谈养吾、大玄空·单盘挨星、综合罗经·三针分层、命理派·以命配宅、水龙·平洋水法、辅星水法·翻卦九星、净阴净阳·纳甲水法、改造化煞·形煞气煞、阳宅判断·三方合参、玄空大卦·六十四卦、形势·龙穴砂水向、择日·年神造命）与罗盘工具（绘制盘 / 纳气罗盘 / 二十四山阳宅图）均已接入；「罗盘标注（简化几何）」分区按设计只标注方位几何事实、不输出吉凶评级，真实评分请用纳气盘法引擎工作台。",
    optionFields: [],
  },
  {
    kind: "guazhan",
    label: "六爻易经",
    group: "传统术数",
    description: "纳甲装卦 · 本地计算（时间/摇卦/蓍草/数字/自定义/手动）",
    coverage: "partial-core",
    coverageNote:
      "起卦、装卦（纳甲/六亲/六神/世应/卦身/飞伏）、动变、神煞、断诀、应期已由本地真实计算；《断易天机》断语库（40 门 2374 条）已随包，占类对照卡与歌赋断语库在盘面内可达；三栏像素布局未逐一复刻。",
    optionFields: [
      {
        key: "castMode",
        label: "起卦方式",
        type: "select",
        required: false,
        default: "time",
        choices: [
          { value: "time", label: "时间卦" },
          { value: "coins", label: "摇卦（三钱）" },
          { value: "yarrow", label: "蓍草" },
          { value: "number", label: "数字卦" },
          { value: "custom", label: "自定义经卦" },
          { value: "manual", label: "直接输入六爻" },
        ],
      },
      {
        key: "timeAlg", label: "六爻时间算法", type: "select", required: false, default: 0,
        choices: numericTimeBasisOptions({legacy:false}),
      },
      {
        key: "after23NewDay", label: "六爻日柱换日（默认跟随全局）", type: "select", required: false,
        choices: [{ value: 1, label: "23 点算第二天" }, { value: 0, label: "24 点算第二天" }],
      },
      {
        key: "lateZiHourUseNextDay", label: "六爻晚子时时干（默认跟随全局）", type: "select", required: false,
        choices: [{ value: 1, label: "按次日日干" }, { value: 0, label: "按当日日干" }],
      },
      { key: "numberValue", label: "报数（数字卦）", type: "text", required: false, default: "" },
      { key: "upTrigram", label: "上卦（自定义 0-7）", type: "integer", required: false, default: 0, min: 0, max: 7 },
      { key: "downTrigram", label: "下卦（自定义 0-7）", type: "integer", required: false, default: 7, min: 0, max: 7 },
      { key: "movingLine", label: "动爻（0=无）", type: "integer", required: false, default: 0, min: 0, max: 6 },
    ],
  },
  sharedEntry("liureng-gods"),
  sharedEntry("taiyi"),
  {
    kind: "fenzhi",
    label: "分至与节气",
    group: "历法与空间",
    description: "四季分至 · 真实瑞士星历的二十四节气与分至星盘",
    coverage: "partial-core",
    coverageNote:
      "24 节气与四季盘已使用真实星历；完整历法链、节气四柱/纳音、经纬度地点选择、BC 历史与宿盘视图尚未齐全。",
    optionFields: [],
  },
  {
    kind: "lingqijing",
    label: "灵棋经",
    group: "传统术数",
    description: "十二棋式 · 上中下三爻十二式盘与卦辞注疏",
    coverage: "complete-core",
    optionFields: [],
  },
  {
    kind: "planetarium",
    label: "3D真实天文馆",
    group: "历法与空间",
    description: "Planetarium · 投影与星座数据源对齐的三维天球",
    coverage: "partial-core",
    coverageNote:
      "投影 22 函数与星座/星官/贴图已对齐原始数据源，恒星层已随包 BSC5 全表（8404 颗，含自行与色指数）；但日月行星仍为本地服务而非瑞士星历，完整场景与动态档案尚未齐备。",
    optionFields: [],
  },
  sharedEntry("auxiliary-gong12"),
  sharedEntry("auxiliary-pithy"),
  sharedEntry("auxiliary-guasym"),
];

export const CLIENT_STANDALONE_MODULES: ModuleDefinition[] = DECLARED_STANDALONE_MODULES.map(withTruthfulCoverage);

export const DEFAULT_SHORTCUT_KINDS = [
  "astrology",
  "bazi",
  "ziwei",
  "shusuan",
  "qimen",
  "guazhan",
  "tarot",
  "fengshui",
  "fenzhi",
  "planetarium",
];
