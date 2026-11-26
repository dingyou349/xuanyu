/**
 * 「合盘/卜卦/择日/世俗/黄历/风水族」AI 模块快照 —— 键 → 面板 → 原版来源 台账（task-18）。
 *
 * 原版源码根（相对）：astrostudyui/src/
 * 本仓落库：web/src/ai/techniqueSnapshots.ts 的 saveTechniqueSnapshot(module, text, meta)
 *   → 持久化 localStorage，AI 挂载按 originalTechniqueRegistry.getTechniqueAliasList 解析。
 *
 * 两种来源（都要求「逐字」）：
 *  1) `vendored`：该 build*SnapshotText 已随本仓既有 vendored 移植落地（文件头带原版路径 + sha256，
 *     并有 tests/<family>-original-source-parity.test.ts 的 sha256/逐例金标守护）；
 *  2) `ported`：本任务在 web/src/ai/original/misc/ 下逐字移植（文件头带来源 + sha256）。
 *
 * sha256 均为本机对原版源文件实测值（Get-FileHash -Algorithm SHA256，小写）。
 * 严禁造假：所有键只在面板拿到**真实结果**后保存；无结果不写（空内容不覆盖旧快照由
 * saveTechniqueSnapshot 自身保证）；快照正文只能来自真实结果字段。
 */

export interface MiscSnapshotKeySource {
  /** saveTechniqueSnapshot 的 module 键（= 原版 saveModuleAISnapshot 的键） */
  key: string;
  /** 原版中文名（originalTechniqueRegistry.ANALYSIS_TECHNIQUE_LABELS 同源） */
  label: string;
  /** 本仓落库面板（相对 web/src） */
  panel: string;
  /** 原版 builder 出处（相对 astrostudyui/src；**纯路径**，不含注释） */
  sourceRelPath: string;
  /** 出处补充说明（如同文件内的具体导出符号；不参与路径校验） */
  sourceNote?: string;
  /** 原版文件 sha256（移植/核验依据；未落地时记对应原因） */
  sourceSha256: string;
  /** 实现形态 */
  form: "vendored" | "ported" | "not-in-scope";
  /** 逐字实现所在文件（相对 web/src） */
  impl: string;
}

/**
 * 键台账。
 * 注：`calendar` 子 tab 在本仓按原版别名口径落库（calendar-huangli / calendar-tongshu / calendar-rizi），
 * 与 huangli / tongshu / rizi 三个独立标签键同时写入——AI 挂载 `calendar` 时按别名列表命中，
 * 同文快照在 AI 上下文按正文去重，不会重复注入。
 */
export const MISC_SNAPSHOT_KEYS: readonly MiscSnapshotKeySource[] = [
  {
    key: "relative", label: "合盘", panel: "renderers/relative/RelativeScorePanel.tsx",
    sourceRelPath: "components/astro/AstroRelative.js",
    sourceSha256: "01aadc9815391e784941ddeb9e34f91919e78c586963d3e86097e04597487775",
    form: "ported", impl: "ai/original/misc/relativeSnapshot.ts",
  },
  {
    key: "horary", label: "卜卦盘", panel: "renderers/horary/HoraryPanel.tsx",
    sourceRelPath: "divination/horary/horarySnapshot.js",
    sourceSha256: "ae02e614a675fab55f2763a6b2474110816cf768ae99d39b302248b6c93feb70",
    form: "vendored", impl: "platform/horary/horarySnapshot.js",
  },
  {
    key: "election", label: "择日盘", panel: "renderers/election/ElectionPanel.tsx",
    sourceRelPath: "divination/election/electionSnapshot.js",
    sourceSha256: "0cc680a92034a74f8877d78518f3a618fbfbf6609dce096ad5f16b952c479c40",
    form: "vendored", impl: "platform/election/electionSnapshot.js",
  },
  {
    key: "mundane", label: "世俗盘", panel: "renderers/mundane/MundanePanel.tsx",
    sourceRelPath: "components/mundane/MundaneMain.js",
    sourceSha256: "18794dccbe4cec9602e1021d332893dfb66ab42273ec5b675df2851ecca700d2",
    // 事实：原版全库 grep saveModuleAISnapshot('mundane') = 0 命中（该键在 AI 挂载表内但无模块快照生产者）。
    // 本仓以 MundanePanel 已产出的真实世俗快照文本（mundane.pan 同文本）落库，不新增字段、不补造。
    form: "ported", impl: "renderers/mundane/MundanePanel.tsx（mundane.pan 真实文本落库）",
  },
  {
    key: "babylon", label: "巴比伦占星", panel: "renderers/babylon/BabylonPanel.tsx",
    sourceRelPath: "components/babylon/BabylonMain.js",
    sourceSha256: "55fbc154a212478fe0f70ba2b0b94512ce350058064f837737d1cae157937527",
    form: "vendored", impl: "platform/babylon/babylonSnapshot.js",
  },
  {
    key: "otherbu", label: "骰子", panel: "renderers/dice/DicePanel.tsx",
    sourceRelPath: "components/dice/DiceMain.js",
    sourceSha256: "ceda7b7a2035d34748f374161bb2fcaaf9f2c3a9731282bed7403dc9765f59b3",
    form: "vendored", impl: "platform/dice/diceCore.js",
  },
  {
    key: "tianxing", label: "天星择日", panel: "renderers/zeri/TianxingZeriPanel.tsx",
    sourceRelPath: "divination/zeri/tianxingSnapshot.js",
    sourceSha256: "e3a6612699543dca9808ad5b851bc5e6b6f8df37e63cf2e66a75ac18bdd660ad",
    form: "vendored", impl: "platform/zeri/tianxingSnapshot.js",
  },
  {
    key: "qimenzeri", label: "奇门择日", panel: "renderers/zeri/QimenZeriPanel.tsx",
    sourceRelPath: "divination/zeri/qimenZeriSnapshot.js",
    sourceSha256: "1eb703e34961acae9257d16de9a3841ea660e416e307eb3ca376ba2ce6dfa8f9",
    form: "vendored", impl: "platform/zeri/qimenZeriSnapshot.js",
  },
  {
    key: "huanglizeri", label: "黄历择日", panel: "renderers/zeri/HuangliZeriPanel.tsx",
    sourceRelPath: "divination/zeri/huangliZeriSnapshot.js",
    sourceSha256: "15ef4777a3dd1f05ce3c5ec91306786762fdca0cad8e7b6aac056301887079aa",
    form: "vendored", impl: "platform/zeri/huangliZeriSnapshot.js",
  },
  {
    key: "bazizeri", label: "八字择日", panel: "renderers/zeri/BaziZeriPanel.tsx",
    sourceRelPath: "divination/zeri/baziZeriSnapshot.js",
    sourceSha256: "c9f9b2825c4f25174b62026fde860386c1cc89986574d20e4a8d27dec57ae1aa",
    form: "vendored", impl: "platform/zeri/baziZeriSnapshot.js",
  },
  {
    key: "taiyizeri", label: "太乙择日", panel: "renderers/zeri/TaiyiZeriPanel.tsx",
    sourceRelPath: "divination/zeri/taiyiZeriSnapshot.js",
    sourceSha256: "8793a41bdb279d20d52ad90a35d3dc6bf6355cdee60bb27fc1b137ccb5ce9f53",
    form: "vendored", impl: "platform/zeri/taiyiZeriSnapshot.js",
  },
  {
    key: "ziweizeri", label: "紫微择日", panel: "renderers/zeri/ZiweiZeriPanel.tsx",
    sourceRelPath: "divination/zeri/ziweiZeriSnapshot.js",
    sourceSha256: "c341f19bfc47665c8639164a0f6f5bdd383ac8007a5d4780ef8e7c2bdf642eba",
    form: "vendored", impl: "platform/zeri/ziweiZeriSnapshot.js",
  },
  {
    key: "liurengzeri", label: "六壬择日", panel: "renderers/zeri/LiurengZeriPanel.tsx",
    sourceRelPath: "divination/zeri/liurengZeriSnapshot.js",
    sourceSha256: "1522dba029c1bf65da64af48803eb7e14b0c23e340ce1e66476c9970a38139d6",
    form: "vendored", impl: "platform/zeri/liurengZeriSnapshot.js",
  },
  {
    key: "sanshizeri", label: "三式择日", panel: "renderers/zeri/SanshiZeriPanel.tsx",
    sourceRelPath: "divination/zeri/sanshiZeriSnapshot.js",
    sourceSha256: "12e3c7dffe5f77fdd77547dc376fbfc7c32dab6f7269d524a933ac8c182d4196",
    form: "vendored", impl: "platform/zeri/sanshiZeriSnapshot.js",
  },
  {
    key: "qizhengzeri", label: "七政择日", panel: "renderers/zeri/QizhengZeriPanel.tsx",
    sourceRelPath: "divination/zeri/qizhengZeriSnapshot.js",
    sourceSha256: "8eccc577f803cbb1ad878d1a91695b4c5d1d04e7a8d1a2e1b860491f234eb08d",
    form: "vendored", impl: "platform/zeri/qizhengZeriSnapshot.js",
  },
  {
    key: "indiazeri", label: "印度择日", panel: "renderers/zeri/IndiaZeriPanel.tsx",
    sourceRelPath: "divination/zeri/indiaZeriSnapshot.js",
    sourceSha256: "b995df69e19b66764bb28b514362e809d9819af686991b12417feed69eb30c2f",
    form: "vendored", impl: "platform/zeri/indiaZeriSnapshot.js",
  },
  {
    key: "fengshui", label: "风水", panel: "renderers/FengshuiEngineWorkspacePanel.tsx（理气工作台桥接）",
    sourceRelPath: "components/fengshui/FengShuiMain.js",
    sourceNote: "快照正文 builder 在同目录 LiqiWorkspace.js:buildSnapshot（本仓逐字随包于 platform/fengshui/LiqiWorkspace.jsx:1286）",
    sourceSha256: "93c92e5c431664e00ef703c77e8b8654d4208f4b5c3fa34c525ce3a7c75bcd3f",
    // 正文 builder 已随包逐字：platform/fengshui/LiqiWorkspace.jsx:1286 buildSnapshot（fengshui parity 测试守护）。
    form: "vendored", impl: "platform/fengshui/LiqiWorkspace.jsx buildSnapshot → moduleAiSnapshot shim → 本仓桥接落库",
  },
  {
    key: "calendar", label: "农历（月历）", panel: "renderers/calendar/CalendarAlmanacBoard.tsx（农历视图）",
    sourceRelPath: "components/calendar/NongLiMain.js",
    sourceSha256: "df7902483840496e3f4badc23334b735c55104a45e435aa98e9e0172c2b8ceb1",
    form: "ported", impl: "ai/original/misc/nongliSnapshot.ts",
  },
  {
    key: "huangli", label: "老黄历日课", panel: "renderers/calendar/CalendarAlmanacBoard.tsx（老黄历视图）",
    sourceRelPath: "components/calendar/HuangLiMain.js",
    sourceSha256: "babfcdbdccfced7a1db26933117bb8a0281172bbdb332bb3a3877b9893a9d73d",
    form: "vendored", impl: "platform/calendar/huangliSnapshot.js",
  },
  {
    key: "tongshu", label: "通书择日", panel: "renderers/calendar/CalendarAlmanacBoard.tsx（通书择日视图）",
    sourceRelPath: "components/calendar/tongshuSnapshot.js",
    sourceSha256: "e7c93e50b5c1637778d304b59d22377fcec438dd28a038977941f43c457c6456",
    form: "ported", impl: "ai/original/misc/tongshuSnapshot.ts",
  },
  {
    key: "rizi", label: "日子馆择日", panel: "renderers/calendar/RiziDayPanel.tsx",
    sourceRelPath: "components/calendar/RiziMain.js",
    sourceSha256: "379ac6494a56d03b227aeb0e3c823f01031443766da08d5b0055f41fb13fa826",
    form: "vendored", impl: "platform/calendar/riziSnapshot.js",
  },
  {
    key: "jieqi", label: "节气盘", panel: "renderers/FenZhiJieQiBoard.tsx",
    sourceRelPath: "components/jieqi/JieQiChartsMain.js",
    sourceSha256: "6ddf58e0b133e12132d181ed1061181ac13255f57ecbcea7fb8e35482b196ee3",
    // 依赖事实（逐条核查，2026-10-18）：
    //  ① buildAstroSnapshotContent —— 已就绪：ai/original/astro/astroAiSnapshot.ts:1713（逐字移植）→ 直接复用。
    //  ② getJieqiFourColumns —— 本仓无同名本地函数（仅 native 端点 trad/source-multi{family:jieqi}）→ 参数注入，缺省 {};
    //     [二十四节气] 表四柱列留空并输出「四柱：未取数（原版 getJieqiFourColumns 本仓无本地实现…）」。
    //  ③ buildJieQiSuSection（依赖 Su28Helper 二十八宿表）—— 本仓 grep 0 命中 → 参数注入，缺省 ""，
    //     原版既有兜底「|| 无数据」生效 → [分至宿盘] 段如实「无数据」。
    //  ④ paramsToFields —— 省略该层（星盘/宿盘段改用 chartWrap.params 回退），避免未核对的字段映射。
    form: "ported", impl: "ai/original/misc/jieqiSnapshot.ts",
  },
];

export const MISC_SNAPSHOT_KEY_MAP: Readonly<Record<string, MiscSnapshotKeySource>> = Object.fromEntries(
  MISC_SNAPSHOT_KEYS.map((item) => [item.key, item]),
);

/** 原版 calendar 子 tab 的独立快照键（AI 挂载 `calendar` 时按别名列表命中）。 */
export const CALENDAR_SUBTAB_SNAPSHOT_KEYS = ["calendar-huangli", "calendar-tongshu", "calendar-rizi"] as const;

/** 原版节气盘「当前页签」子键（AI 挂载 `jieqi` 时按别名列表命中）。 */
export const JIEQI_CURRENT_SUBKEY = "jieqi_current";

/** 分至标题 → 原版子键（JieQiChartsMain.state.jieqis 默认四项）。 */
export const JIEQI_TITLE_TO_SUBKEY: Record<string, string> = {
  春分: "jieqi_chunfen",
  夏至: "jieqi_xiazhi",
  秋分: "jieqi_qiufen",
  冬至: "jieqi_dongzhi",
};

/** 节气盘四个分至标题（原版 JieQiChartsMain 构造函数 state.jieqis）。 */
export const JIEQI_TITLES = ["春分", "夏至", "秋分", "冬至"] as const;
