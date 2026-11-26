# 星阙源码级对照：灵棋经完成移植 / 塔罗洗牌子算法已移植

基准项目：`Horosa-Web-App-comprehensively-improved-Windows`，源快照
`local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src/components`。

原则：真实计算结果才能标记原生完成。原文资料作为固定权威文献是允许的；**事盘/卦象结果不能从测试 fixture 加载，也不能通过替换出生日期来假装计算**。

**后续更新：**本文件的“塔罗仅洗牌”是上一阶段快照，不是最新状态。最新已完成四核心牌组/71 牌阵/2,560 组原版 buildReading 抽牌、元素尊位和结构化综合统计对照，见 `docs/parity/2026-10-10-tarot-reading-core-source-golden.md`；完整解读仍未实现。

## 一、灵棋经：真实 Rust 全套 125 卦起卦和显示

| 项目 | 源码与本地实现 | 对照 |
| --- | --- | --- |
| 原始卦辞全文 | 星阙 `lingqi/data/lingqiJing.js` → `web/src-tauri/src/lingqi_gua_source.json`，通过 `include_str!` 存为只读文献 | 125/125 独一有效键，上/中/下 0–4 全覆盖 |
| SHA-256 种子 + Mulberry32 | 星阙 `lingqi/core/lingqiCast.js` → `web/src-tauri/src/lingqi_engine.rs` | 126 组真实独立 JS 种子逐位对照，棋面、棋数全等 |
| 三才关系 | 原 `sanCaiOf` → Rust `san_cai_of` | 125/125 完整 JSON 字段对照 |
| 手动棋子 | Rust 接受 counts 或完整 3×4 bool faces；若不一致即报错 | 单独边界回归 |
| 卦象/文献 | Rust 依真实 counts 定位全 125 卦，返回完整 `gua`、注解、课断、原书小注、两首断诗 | 源 125 条逐条对照，`0,0,0` 为卦外第 125 |
| 繁简转换 | 原 `lingqi/data/lingqiT2S.js` → `web/src/renderers/lingqi/lingqiT2SOriginal.json` | 原文字符逐字转写，保留 乾/炁 |
| Native API | `metaphysics_engine::compute_traditional("lingqijing")`，`chart_rpc`，`calculate_chart` | 生产代码不再读取固定示例 |
| 前端 | `LingQiJingBoard` 由 Rust 返回真实卦辞，随机只产生单种子，手动棋面保位，误差不静默兜底 | `web/tests/lingqijing-board.test.tsx` 9/9 通过 |

源算法摘要：
- `lingqiJing.js` SHA-256: `738d8255a64805ea42964d4f5c28a357650fa0f8be9a126e43790e086c3d5e43`
- `lingqiCast.js` SHA-256: `25f50600433ebd32b1295262e85cdb0bfc07c062f0b463cbb915ba481b1fae6d`

复制真实源码并独立生成黄金 oracle：
```powershell
node scripts/import-lingqi-original.mjs "C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astrostudyui\src\components\lingqi"
```

对照数据：`web/src-tauri/test-data/lingqi-original-oracle.json`，同时留有原版脚本哈希和复现导入过程。生产端不使用 oracle；只 Rust 测试加载。

### 追加原始规则黄金样例

补充从星阙 `lingqiCast.js` 真正执行提取：
- 6 种占时（分钟精度）种子：本地 Rust `time_seed` 与星阙 `computeTimeSeed/resolveLingqiSeed` 一致。
- 6 种六戊日输入：Rust `is_wu_day` 与星阙 `isWuDay` 真值一致，结果只是提醒不阻断。
- 165 条 `shi/shiEx` 原文断诗：Rust `split_verse` 使用与 JavaScript 对齐的 UTF-16 分行规则，逐条与 `splitVerse` 对照。
- Rust 生产响应新增 `shiLines`、`shiExLines`、`wuDayWarning`，前端支持诗句换行和六戊日提示（仅在输入包含真实 nongli 时判定）。

该新增专项 `cargo test --lib lingqi_engine` **5/5 通过**。用户显示选项不构成源结果计算替代，且无农历输入时不伪造六戊日结论。

### 原版页面初始未起卦状态

复查星阙 `lingqi/LingQiMain.js` 可见首次进入 `counts:null, faces:null`，不会先替用户掷棋。
移动端的创建排盘接口现在接受尚未起卦的请求，返回 `{"available":false,"waitingForCast":true}`，不返回伪造卦名；用户手动起卦时才调用真实 Rust 实际计算。输入非法随机模式仍明确报错。新增前端“先空白、后点击起卦”回归测试通过，灵棋经前端专项已推进到 **9/9**。

## 二、塔罗：仅完成洗牌算法，**不等于完整塔罗技法**

从星阙 `tarot/engine/shuffle.js` 移植至 Rust `web/src-tauri/src/tarot_shuffle_engine.rs`。
- SHA256 UTF8 种子和 Mulberry32 确定性 RNG；
- Fisher–Yates 按牌组大小洗牌、逆位概率和禁用逆位仍消耗 RNG 的源规则；
- 78/22/36/54/97/1 张与多种逆位概率组合；
- 真实原脚本执行的 290 组多选项 + 29 组旧版默认 78 张源结果，Rust **319 例逐字段全等**，2/2 Rust 专项测试通过。
- 原脚本 SHA-256: `a93c4a8a856ceba059f883e2f7b502971dcfcc37fe49d948a6ebbbdc64bd587f`。
- 生成器：`scripts/import-tarot-shuffle-oracle.mjs`；源黄金样例 `web/src-tauri/test-data/tarot-shuffle-original-oracle.json`。

**重要：塔罗生产 `calculate_chart("tarot")` 保持明确不可用。牌组字典、多套牌系、牌阵选择、逆位诠释、解读组合、报表仍需逐个对照原 `tarot/decks/*` 和 `tarot/engine/*` 移植后才能开放，而不是把洗牌通过当成整个塔罗通过。**

## 三、测试与残留风险

- Rust 灵棋经：5/5 通过（含原版占时、戊日、165 句断诗）；生产 RPC 1/1 通过。
- 灵棋前端：9/9 通过；和此前印度占星专项合并测试 **39/39** 通过。
- TypeScript `tsc --noEmit`：后端与前端分批检查通过。
- Rust 塔罗洗牌：2/2，319 组原始源样例全等。
- 全量 Rust `cargo test --lib`：以**包括灵棋首次未起卦状态、占时、戊日、断诗、塔罗洗牌**的当前代码完整复跑，**143/143 通过（0 失败）**。
- `tsc --noEmit` 和 `vite build` 均通过，构建器仅给出既存的大分块/混用静态动态导入性能警告。
- 全量前端测试存在其他技法/档案/玄学史未消除的失败；Windows/Linux/Android 安装包和真机还需验收。

后续优先级：
1. 塔罗完整 78 张牌、多体系牌阵和诠释源程序，分包单测并在 Rust 生产入口成功后开放。
2. 六爻、奇门、六壬、太乙、金口诀、皇极、风水、七政等各自真实源算法。未完成项仍显式报错，不用 fixture。
3. 印度 Prashna 完整问时自动排盘和校时，以及西占、八字、紫微参数对照矩阵。
4. 全量前端回归和移动安装包实测，以独立原版 output 为最终标准。

保护约束：保留项目所有原有未提交修改；未经独立比对不得声明全量对齐。
