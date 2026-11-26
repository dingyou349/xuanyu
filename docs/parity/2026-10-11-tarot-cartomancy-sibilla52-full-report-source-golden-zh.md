# 星阙 Sibilla／Cartomancy 52 张牌：原生 Rust 完整排盘与报告验收

日期：2026-10-11；仓库：horosa-mobile；分支：master。

## 本阶段中文变更说明

本次针对星阙原版两套 52 张牌的**完整报告链路**，不是只模拟抽牌或仅给出单张牌义。

- 新增 `web/src-tauri/src/tarot_oracle52_report.rs`：调用原版 52 张牌库的真实 Rust 洗牌与抽牌，补齐 18 字段统一排盘结构（牌组／牌阵／有效设置／所问／牌位与逐张完整卡对象／原生综合摘要／底牌／切牌／余牌序），原版未启用的指示牌、雷诺曼、开钥、马赛对读字段保持空值。
- 完整生成星阙原始 `reportText.js` 报告：牌阵综览、逐牌详解、综合断语、定局 Yes/No、相邻／镜像／首尾桥接、按需澄清牌、计数链、计时、可选出生人格／灵魂／流年牌及单张尾句。
- 牌组**能力严格分开**：Cartomancy 可以使用凯尔特十字；Sibilla 不支持凯尔特十字。两者均支持单张、三张、三张情境及九宫盒，不强行启用雷诺曼「组合读法」或塔罗专属「对读」。
- 尊位、三指定逆位、全逆位及横置牌，根据原版用户显式设置执行；异构扑克牌的占星栏按源码显示「—」，不套用塔罗“元素之根”文案。
- 两套牌的原版 `decks/cartomancy.js` / `decks/sibilla.js` 真实结构均为 52 张。Sibilla 在星阙源码中沿用扑克牌点数与牌义，**没有完整的独立历史场景牌义**，本阶段不杜撰。
- 新增原生 RPC：`tarot/oracle52-full-report`，返回 `Result.reading`、`Result.reportPreview` 与限定范围能力 `completeOracle52ReportAvailable=true`。全局 `completeReportAvailable=false`、`fullReadingAvailable=false`，并保留 `pendingRustTechniques: tarot`：表示完整移动端 UI／导出／其余历史牌组报告尚未完成。

## 星阙原始 JavaScript 真实执行对照

生成器：`scripts/import-tarot-oracle52-full-report-oracle.mjs`。使用 esbuild + VM **真实执行**原版 `engine/reading.js` 与 `engine/reportText.js`，仅通过 Node crypto 为 node-forge SHA256 提供等价桥接；与本阶段 Rust 代码相互独立。

原始源码 SHA256：
- `engine/reading.js`：e2df0c8c5cb90f4140178e832950e873527b881ba54fd72d4e39d0d3407c78cb
- `engine/reportText.js`：dac199134a0ec7d5363aedf674c5046939faf3e3d20f327f824415c40ed8d7c8
- `engine/verdict.js`：bad794fa36e95d4ce2077ba580c3b1509808e600be2936a0106ecbc7d295900c
- `decks/cartomancy.js`：168e81ac9d6291a93c601f0340fdb977c7c8eb8d145e86d0e67cf15992f05e0d
- `decks/sibilla.js`：c1d07b5e4b9eaaf4e23bfe752367895c0d60a6e6e41acb3be9eb6d15a3e7854b

可重复生成：
`node scripts/import-tarot-oracle52-full-report-oracle.mjs "<原版项目>/astrostudyui/src/components/tarot"`

测试专用原版输出：`web/src-tauri/test-data/tarot-oracle52-full-report-original-oracle.json`（通过 Git LFS 跟踪；**生产端不读取黄金输出**）。

**720/720** 组原始排盘对象逐字段一致、完整报告全文逐字一致：
Cartomancy 5 种牌阵 × Sibilla 4 种牌阵，共 9 种牌组／牌阵组合；每组 5 种种子 × 8 组有效设置 × 澄清牌两种状态。样例覆盖源原版性别指示牌关闭、强逆／三指定逆位、凯尔特交叉、尊位、问事、切牌和底牌、出生年月日、不同牌义档、非塔罗占星栏和完整定局文案。

## 测试结果

- Rust 52 张牌专项：**2/2 通过**（720 组原版排盘及报告、错误输入守卫）。
- Rust 原生 RPC：**1/1 通过**（Cartomancy 凯尔特十字、Sibilla 限制、原版报告段落、跨调用确定性及错误输入）。
- **Rust 全库**：`cargo test --lib` **206/206 通过，0 失败、0 ignored**。
- **TypeScript**：`tsc --noEmit` **通过**。
- **前端定向**：六个原有 Vitest 定向测试文件 **39/39 通过**（未执行全量前端套件）。

## 未完成范围

本阶段没有开展整个前端测试套件、Windows/Android 安装包构建、真机验收或移动端页面操作联动，也没有完成 Etteilla、Wirth、BOTA、Egyptian、Visconti、Minchiate 等其余牌系的完整报告整合；本阶段只声明上述两套 52 张牌的原生确定性报告完成。

本阶段所有功能、验收数据、脚本及本**中文版说明**独立暂存并提交至 `master`；原工作区的玄时测试、Android 构建产物与规划文档保持原样。
