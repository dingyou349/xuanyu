# Etteilla 78 张完整 Rust 报告源真值对齐验收

日期：2026-10-11；代码仓库：horosa-mobile；分支：master。

## 本阶段实现

- 新增 `web/src-tauri/src/tarot_etteilla_report.rs`：根据原版 Etteilla 静态牌表、牌阵表与经过验证的 Rust 排盘算法，输出星阙 `buildReading` 的 18 个字段，再合成完整 `reportText.js` 报告。
- 复用 Rust 原生的牌阵综览、逐牌详解、综合断语、Yes/No 定局、计数链、组合关系、计时、出生人格牌和单张结语。牌系标识保留 `etteilla`，名称和占星对应依照原版 `nameKey=rws` 查询，不把 Etteilla 当成 RWS 牌组。
- 修正 `includeBlank=true` 时 Etteilla 仍只有 78 张牌导致的计时重新洗牌问题：计时应使用真实 Etteilla `restIds` 和原始牌表，绝不回退到带第 79 张空白牌的 RWS 重算。
- 开放原生 `tarot/etteilla-full-report` RPC；返回 `reading`、`reportPreview` 与 `completeEtteillaReportAvailable=true`。同时保持 `completeReportAvailable=false`、`fullReadingAvailable=false`，因为其他未移植牌系、前端完整用户旅程仍未全局完成。
- 新增后端 `tarot_etteilla_complete_native_report` 能力标签，添加 RPC 确定性、错误输入及双性别指示牌守护测试。

## 原始星阙 JavaScript 对照

两份测试数据由真实执行原版 `engine/reading.js`、`engine/reportText.js` 生成，生产 Rust 不会读取预期答案。

- 既有基准：`scripts/import-tarot-etteilla-full-report-oracle.mjs` → 168 份原始报告，对照每个完整 reading 字段和完整报告全字符串。
- 本阶段扩展：`scripts/import-tarot-etteilla-report-settings-oracle.mjs` → 364 份额外报告，测试原版男女指示牌、出生牌、五种计时方式、逆位三指定牌与全逆、空白牌关闭、底牌/切牌、核心判定模式、尊位及组合说明。
- 总计 532 份真实报告的完整 reading 和 reportPreview 逐字相同；既有 462 组独立 Etteilla 原版排盘回归保持不变。

脚本调用形式：

`node scripts/import-tarot-etteilla-full-report-oracle.mjs "<原版星阙项目>/astrostudyui/src/components/tarot"`

`node scripts/import-tarot-etteilla-report-settings-oracle.mjs "<原版星阙项目>/astrostudyui/src/components/tarot"`

## 功能边界

已接通原生 Rust RPC，但没有宣称整套手机前端 UI、导出、Android 真机构建验收完成，也没有声称其他历史牌系完整报告全部齐备。本阶段不修改原先工作区内的 Android 构建产物、前端测试临时改动或其他技法规划文件。
