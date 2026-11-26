/**
 * 数术族 B（task-25）键台账 —— 键 → 面板 → 原版来源 → 状态。
 *
 * 原版源码根（相对）：astrostudyui/src/
 * sha256 为本机实测值（小写）。逐字移植件见本目录（canpingLocal.js / heluoLocal.js / zhengchuanSnapshot.js，
 * 文件头均带原版路径 + sha256）。
 *
 * 状态口径：
 *  - wired          面板拿到真实结果后 saveTechniqueSnapshot（本批已接线并通过测试）
 *  - ported-only    逐字移植/随包 builder 已就位，但本仓面板数据形状与原版引擎模型不同 → **不落键**（无半接线）
 *  - no-producer    原版全库无该键的模块快照生产者（grep 0 命中）→ 不落键
 */

export type ShusuanSnapshotStatus = "wired" | "ported-only" | "no-producer";

export interface ShusuanSnapshotKey {
  key: string;
  label: string;
  panel: string;
  sourceRelPath: string;
  sourceSha256: string;
  builder: string;
  status: ShusuanSnapshotStatus;
  /** 阻塞/口径说明（status !== wired 时必填） */
  note?: string;
}

export const SHUSUAN_B_KEYS: readonly ShusuanSnapshotKey[] = [
  {
    key: "suzhan",
    label: "宿占",
    panel: "renderers/SuZhanPanel.tsx",
    sourceRelPath: "components/suzhan/SuZhanMain.js",
    sourceSha256: "90e39d52a4a1ff2151746fef9529f45bac9fc21b3867753ac8e506c73f9030e7",
    builder: "buildSuzhanSnapshotText（platform/suzhan/suzhanCore.js 逐字随包）",
    status: "wired",
  },
  {
    key: "xianqin",
    label: "演禽",
    panel: "renderers/xianqin/XianQinPanel.tsx",
    sourceRelPath: "components/yanqin/yanqinSnapshot.js",
    sourceSha256: "9577d2a851872889c99a34163c0d4700b7eb0c59791d54fd15360be216802140",
    builder: "buildYanqinYanfaSnapshot（platform/yanqin/yanqinSnapshot.js 逐字随包）",
    status: "wired",
  },
  {
    key: "yizhangjing",
    label: "一掌经",
    panel: "renderers/yizhangjing/YiZhangJingPanel.tsx",
    sourceRelPath: "components/yizhangjing/YiZhangJingMain.js",
    sourceSha256: "（builder 取自 utils/yizhangjingReport.js，本仓已逐字随包于 platform/yizhangjing，金标 tests/yizhangjing-engine.golden.test.ts）",
    builder: "buildYizhangjingSnapshotText（platform/yizhangjing/index.ts 逐字随包）",
    status: "wired",
  },
  {
    key: "canping",
    label: "邵子参评数",
    panel: "renderers/shusuan/CanpingAnnualNativePanel.tsx（原生端点面板）",
    sourceRelPath: "utils/canpingLocal.js",
    sourceSha256: "39f08e23914fb0cf962fe33a5ca588e09fa38ec6bbf6d36eebf28342e33c1cf8",
    builder: "buildSnapshotText（本任务逐字移植 → ai/original/shusuan/canpingLocal.js）",
    status: "wired",
    note:
      "接线：ShuSuanBoard 的原生参评盘（chart.kind===canping 的 chart.result）本就是原版完整模型"
      + "（element/partName/benming.verses/dayun/qiyunAge/dayunRule/fourPillars）；"
      + "经 ai/original/shusuan/adapters-b.ts:canpingModelFromNative 只做四柱字段名归一后交原版 builder；"
      + "真实模型不齐（缺本命顺逆数/日宫支/命宫/大运数组/起运岁）→ 不写键。",
  },
  {
    key: "heluo",
    label: "河洛理数",
    panel: "renderers/shusuan/HeluoNativePeriodPanel.tsx（原生端点面板）",
    sourceRelPath: "utils/heluoLocal.js",
    sourceSha256: "a166b46033f89470dc6d5f001bf9dafe9a440ab0ddf83cd72d6564f740e2a7fb",
    builder: "buildSnapshotText(chart, jg, dy, extra)（本任务逐字移植 → ai/original/shusuan/heluoLocal.js）",
    status: "wired",
    note:
      "接线：HeluoNativePeriodPanel 的原生响应 Result.reading 与原版 chart 同字段（xian/hou/tian/di），"
      + "daYun.all 与原版 dy.all 同字段 → adapters-b.ts:heluoModelFromNative 只搬形状"
      + "（jg 原生未回传 → null，原版 builder 自动省略命运篇段；yangLing 缺则取请求里的真实 monthYangLing）；"
      + "缺先天/后天卦或天地数 → 不写键。",
  },
  {
    key: "zhengchuan",
    label: "神数正传",
    panel: "renderers/shusuan/**（铁板/邵子/大定/六亲/心意 各自原生面板）",
    sourceRelPath: "utils/zhengchuanSnapshot.js",
    sourceSha256: "c565efcf312637f20b4d6fca228a318efae93e4ea58cd85656aeb11bf170d792",
    builder: "buildZhengChuanSnapshotText / buildTieban/Shaozi/Dading/Liuqin/XinyiSnapshot（本任务逐字移植 → ai/original/shusuan/zhengchuanSnapshot.js）",
    status: "wired",
    note:
      "接线：各校面板把「本校真实原生结果」按原版包装登记到 renderers/shusuan/snapshotModels.ts"
      + "（邵子 ShaoziNativePanel、大定 DadingNativeYearPanel 已登记；六亲原生响应缺 lunarDay/gender，"
      + "除非调用方补真实 supplement 否则不登记）；ShuSuanBoard 的只读汇总出口 buildShuSuanSnapshotModels "
      + "按各校 builder 前置（tieban→benming / shaozi→xianTian / dading→year.items+steps / liuqin→shengxiao）"
      + "判定后交原版 buildZhengChuanSnapshotText；不齐 → 不写键。",
  },
  {
    key: "cetian",
    label: "策天飞星",
    panel: "renderers/CetianNatalPanel.tsx / CetianYiYuPanel.tsx",
    sourceRelPath: "（原版全库 grep saveModuleAISnapshot('cetian') = 0 命中）",
    sourceSha256: "—",
    builder: "（无原版模块快照生产者）",
    status: "no-producer",
    note: "事实：原版无 cetian 模块快照生产者；AI 挂载表虽有该键，但本批无逐字 builder 可移植，故不落键（不臆造段结构）。",
  },
  {
    key: "qizhengkin",
    label: "七政四余（七政）",
    panel: "renderers/qizheng/QiZhengMoiraPanel.tsx",
    sourceRelPath: "components/guolao/GuoLaoChartMain.js（saveModuleAISnapshot('guolao-qizhengkin', pan.snapshot)）",
    sourceSha256: "—",
    builder: "面板内已有真实 Moira 规则层快照（QiZhengMoiraPanel.tsx:93 已调 saveTechniqueSnapshot('qizhengkin', …)）",
    status: "wired",
    note: "本批复核：该键此前已接线（真实盘才写），本轮仅纳入台账，未改动其代码。",
  },
  {
    key: "guolao",
    label: "七政四余",
    panel: "renderers/qizheng/QiZhengGuolaoAncientPanel.tsx（古法原生端点面板）",
    sourceRelPath: "components/guolao/GuoLaoChartMain.js",
    sourceSha256: "—",
    builder: "（原版 pan.snapshot 由 GuoLaoChartMain 计算层装配，本仓无对应移植件）",
    status: "no-producer",
    note:
      "事实：原版 guolao 键的正文是 GuoLaoChartMain 内部 pan.snapshot（含庙旺/化曜/神煞等装配）；"
      + "本仓古法面板取原生端点数据、未移植该装配层。按任务口径「数据不足不写键」→ 本批不落 guolao 键并登记原因。",
  },
];

export const SHUSUAN_B_KEY_MAP: Readonly<Record<string, ShusuanSnapshotKey>> = Object.fromEntries(
  SHUSUAN_B_KEYS.map((item) => [item.key, item]),
);

/** 本批实际落库的五个键（其余见上表 note）。 */
export const SHUSUAN_B_WIRED_KEYS = ["suzhan", "xianqin", "yizhangjing", "qizhengkin"] as const;
