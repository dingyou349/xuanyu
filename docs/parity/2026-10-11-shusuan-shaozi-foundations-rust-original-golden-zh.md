# 九项数算下一阶段：邵子神数五基础链 Rust 原版逐字段对齐

日期：2026-10-11。基于上一阶段 `docs/parity/2026-10-11-shusuan-nine-original-source-parity-matrix-zh.md`。
本阶段成果属于 **邵子神数的真正原生算法部分移植**，不是宣称邵子全盘、九项数算全盘完成。

## 原始真值、生成和可审计性

原始星阙代码（仓内原始快照）：
- `.data/pc-build-spike/src/utils/zhengchuanShaoziLocal.js`
- `.data/pc-build-spike/src/utils/data/zhengchuanShaoziTables.json`
- `.data/pc-build-spike/src/components/gua/GuaConst.js`
- `.data/pc-build-spike/src/components/gua/liuyaoFacade.js::guaFromLines`
- `.data/pc-build-spike/src/utils/helper.js::littleEndian`

`scripts/import-shusuan-shaozi-foundations-source.cjs` 用 esbuild **直接执行原版纯算法**，生成两份结果：
- `web/src-tauri/test-data/shusuan-shaozi-foundations-source-data.json`：原版天地支配数、余数卦表、连山卦表、64 卦、96 气数、生辰数表、64 卦符号键、六爻纳甲等直接来自原项目代码。
- `web/src-tauri/test-data/shusuan-shaozi-foundations-original-oracle.json`：**1,201 组真实 JS 计算黄金结果**。其中 1 组是原版古籍样例「癸巳 戊午 乙巳 辛巳／男／父27母26／农历五月十三日」，另 1,200 组覆盖大量性别、三元、四柱、整除特例、各月日及闰月，另外自动断言阴阳男女的两种配卦方向均被覆盖。

注意：原版模块 `liuyaoFacade` 带入整个 Web UI 与 print-js，不能在无 DOM 的 Node 直接载入。生成脚本仅对它的 `guaFromLines` 和 `helper::littleEndian` 使用**与原版同一函数体语义**的隔离替身，卦表依旧取实际源 `GuaConst.js`；未用到的 `analyzeLiuyao` 明确抛错而不是制造假结果。因本阶段**没有移植装卦六亲算法**，不会为它生成模拟结果。

## Rust 实际算法实现

新增 `web/src-tauri/src/shusuan_shaozi_foundations.rs`：
1. 四柱按真干支校验，逐干支查原版奇偶数表，得天数/地数、余数与先天命卦，包含 `5` 寄宫时的上中下元与阴阳男女规则；
2. 父龄天命数与母龄地命数，包含十二整除特别公式；
3. 农历月份与闰月卦表、农历日音表、卦数＋气数得人命数；保留源 JSON 对未命中字段 `undefined` 的省略语义；
4. 连山表配后天命卦、六爻动爻、变卦，并以原版六十四卦与六爻纳甲原表给出真值；
5. 无效参数明确拒绝、无命中表保留 `null` 不硬填；`completeReportAvailable` **必须为 false**。

正式原生专属 RPC：`chart_rpc("shusuan/shaozi-foundations",{params:{pillars:[...],gender:"男",fatherAge:27,motherAge:26,lunarMonth:5,lunarDay:13,isLeapMonth:false,yuan:"zhong"}})`。

返回 `ResultCode:0` 与以上全部真实结果，同时 `completeShusuanReportAvailable:false`。**未改变 `calculate_chart(kind="shaozi")` 的失败关闭行为**，因为当前没有完整排盘与条文真值链；不能让 UI 假装九项数算中这一项全盘完成。

## 验收与保护边界

- Rust 原版逐字段测试 `shusuan_shaozi_foundations::tests::source_exact_1201_real_js_cases`：检查 1,201 组参数下的全部字段，与原版 JS 生成结果逐字段相等（不是人工固定几个期望值）。
- 额外测试参数非法、父龄越界、闰月变化、原生 RPC 返回、未完成能力旗标；古籍例锚点：天数 29、先天「天风姤」、人命数 3534、后天三爻动。
- 源代码脚本多次生成重复一致，来源受 `.data/pc-build-spike` 的原版文件实际可访问约束，无源文件会报错，绝不回退到虚构数据。
- `lib.rs` 工作区有另一个开发会话正在推进参评数（`canping`）；本阶段提交 **只能选择性暂存我们自己的新增 module 声明和专属 RPC 分支**。原来的未提交参评数改动及其他用户文件保持不变，不抢先替它宣布验收。

## 下一阶段明确缺口

仍须逐项完成邵子神数的 **装卦、六亲、世应、性情、祖业、财运、职业、条文全文以及完整后端 `calculate_chart` 入口和 UI 参数闭环**；其余数算（铁板、鬼谷、北极、南极、蠢子、参评、河洛、神数正传其它流派）也要各自原版源黄金对齐。这不是对九项完成的声明。真机操作及完整九项参数功能尚未验收。
## 实际执行记录
- Rust 全库 `cargo test --lib`：**218/218 通过**（源样本性别覆盖增强前的同构数据集）；增强版重新执行 `shusuan_shaozi_foundations` 定向回归。
- TypeScript `tsc --noEmit`：通过；本阶段未更动前端数算显示组件。
- 黄金数据由原版 JS 实时生成，不把 Rust 输出回填金标。
