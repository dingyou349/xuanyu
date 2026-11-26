# 玄语自动对齐阶段：神数正传·六亲生肖旬遁／玄机动爻原版 Rust 对验（2026-10-11）

## 目标、任务范围与排他机制

依据用户当前指令，本轮只做 **玄语与星阙原版本地算法及参数／原页面交互对齐**，不做 AI 挂载、跨模块报告、移动端真机测试。本轮开始前读取 Git master 与 origin/master，均为 de1f6ee6df69d434ff99f0cd52e07c16233a7d60，工作区存在并行开发者未提交变更。使用 .git/horosa-local-parity-exclusive.lock 基于 FileMode.CreateNew 原子方式取得唯一排他锁，owner wc_sess_7QjUk5HVksafCwHE；仅持锁时执行写文件、提交与推送，完成后释放。不自动清理他人的 dirty 文件。

## 真正原版源码和已完成内容

参考未修改的星阙 `.data/pc-build-spike/src/utils/zhengchuanLiuqinLocal.js`，其常量表直接取自 `.data/pc-build-spike/src/utils/data/zhengchuanLiuqinTables.json`，另调用原 `zhengchuanShaoziLocal.js::najiaOf`。本轮新增独立真实 Rust `web/src-tauri/src/shusuan_zhengchuan_liuqin.rs`，已完成以下 **可证明全字段等值的子链**：

- **旬首** `xunOf`：合法六十甲子求所属旬首及本旬第1至10位。
- **五虎遁十二宫** `twelvePalaces`：按实际年干推建寅到丑十二宫干支。
- **命宫** `mingGong`：阴历月、时支上起正月与子时逆数。
- **六亲宫** `liuqinGong`：按乾坤命宫求夫妻宫、父母宫。
- **旬遁** `xunDun`：甲不上地盘按旬取六仪，计算 P0 与九宫步数、遁干、落干支、生肖、全过程字段。
- **生肖旬遁** `shengxiao`：原始四柱、性别、农历月 → 十二宫、命宫、夫妻／父母逐项九宫旬遁及原版四项步骤文字。
- **玄机宫位与动爻** `xuanji`：闰月初一至十五归前月／十六日及后归后月、顺逆（月、日、时）、演算时辰昼夜表、环境四象、对应宫位动爻和原版 5 个步骤。
- **铁算心法小时序列** `xinFaSeq`：从星阙原始 `xinFaSeq` 静态表完整取数，不虚构原版未载秘咒。
- **真实出生自动六亲生肖** `shengxiaoFromBirth`：使用现有已源验证 Rust `bazi_lunar::compute_ui_calendar` 重新推算四柱、农历月与闰月，再调用上述原生生肖旬遁；不使用前端手填假四柱。

所有入口由正式 `chart_rpc("shusuan/zhengchuan-liuqin", {params})` 提供，`completeLiuqinAvailable:false` 和 `completeShusuanReportAvailable:false` 仍明确 **整个六亲流派并未完整**。非法干支、无出生资料及未实现的妻姓氏算法请求均失败关闭。

## 独立真实源码金标

`scripts/import-shusuan-zhengchuan-liuqin-source.cjs` 使用 esbuild 执行真实的 **未修改星阙六亲 JS + 原版邵子纳甲模块**。原版邵子模块还依赖浏览器专用展示 `liuyaoFacade`，Node 中此部分与六亲纯计算无关且会触发浏览器 window/print-js 加载错误；为让原始六亲与真正的 Shaozi najiaOf 能直接执行，生成脚本只对**没有被本轮任何源码函数调用的纯展示 facade**提供抛错占位，使若误调用该未验收 UI 依赖就立即失败。没有替换、重写或 mock 原版六亲或纳甲计算函数。

- `web/src-tauri/test-data/shusuan-zhengchuan-liuqin-original-oracle.json`：真实源 **2,614 组完整结构**，旬首60、旬遁60、十二宫10、命宫144、六亲宫24、生肖旬遁1,440、玄机864、心法小时序列12，来自实际 JavaScript 的每一个字段、步骤和中间算值。
- `web/src-tauri/test-data/shusuan-zhengchuan-liuqin-birth-source-oracle.json`：从原版 `baziLunarLocal.js::buildLocalBaziResult` 和未修改六亲 `calcShengxiao` 计算12组真实出生组合，涵盖晚子时、立春界、非整小时区等。
- `web/src-tauri/test-data/shusuan-zhengchuan-liuqin-original-static.json`：直接拷贝真正星阙六亲 4 种四象／动爻及 `xinFaSeq` 表，不以内置生造规则替代。
- 原版金标可由单一生成器再次执行并由 SHA-256 检查文件哈希，生成输出不能使用 Rust 计算结果反推金标。

## 原有页面对齐

仅在已有 `ShuSuanBoard.tsx` 的「神数正传 → 六亲考刻正传」分支接入自包含 `LiuqinNativePanel`。沿用数算当前出生日期、时间、性别、真太阳时／晚子时／经纬度等 Bazi 参数，允许核对 UTC 时区；点击后真正请求 Rust 算出四柱、命宫与夫妻／父母生肖、旬首、宫位及四步说明。没连接本地 Rust、输入不完整或返回不真实就拒绝展示结果；生产界面不加载测试 goldens。玄机算法本轮为**Rust RPC 的原版完全计算子链**，尚未将玄机全部昼夜、环境参数交互接进原数算页面，此为下一 UI 子阶段缺口。

## 明确未完成

- **范围秘音断妻姓氏** 的原版连山卦、动爻纳甲、姓氏表和偏旁取五行逻辑尚未完成真正 Rust 迁移，禁止宣称六亲已全部完工。
- 六亲玄机环境、问事时辰的完整页面交互尚待接线，虽然核心原生 Rust 计算和六亲本命生肖原页面已经工作。
- 独立邵子神数、铁板神数、鬼谷分定经、北极／南极／蠢子数、紫微斗数、八字、西洋占星、七政四余的**全部**参数与分支仍需要逐项审计和原版验收，不能从本次通过的单一六亲子链推断这些项目已全量完成。
- 所有传统术数的输出是对原版计算规则的复刻，不构成医学、统计或实证预测结论。

## 本阶段实测及 Git 信息

写入完成之前，不预先宣称 Rust 全库、前端联合、TS/Vite、Git 推送成功；以本轮实际测试日志为准。选择性暂存自己独立新增文件与两个共享文件的增量，保留其他开发者本来未提交的修改；阶段通过后中文提交并推送 origin/master。

## 本轮最终真实验收结果

- 独立 JS 源可重复运行金标 `shusuan-zhengchuan-liuqin-original-oracle.json`：**2614/2614 组**原版完整 JSON 与 Rust 逐字段一致（含原版文字步骤与中间九宫、旬首、阴阳顺逆及动爻）。源重复生成 SHA-256 **A565D7D2D2EF4AE4C87480201C793B1B29E529E11348288E92FC2782F4E56FB1**，2,531,042 字节，存于 Git LFS。
- 原版原生八字 `buildLocalBaziResult` → 六亲 `calcShengxiao` **12/12 个真实出生案例**逐字段对拍 Rust Bazi、农历月／闰月、夫妻／父母宫及旬遁结果；独立源金标 SHA-256 **6D2916C88895BAD8C1F6C798A449C4BBF3387DF0F456B89C3805017EEF099F71**。
- Rust 六亲专项 `cargo test --lib shusuan_zhengchuan_liuqin` **4/4 通过**，包含2614真实源码分支样本、12出生联动样本、非法输入失败关闭、正式 chart_rpc 路由。
- Rust **全库** `cargo test --lib -- --test-threads=4`：**257/257 通过、零失败**，运行约302.08秒，含八字、紫微、印度占星、塔罗、西洋占星等已有模块回归。
- 前端联合 `vitest` 4个文件 **32/32 通过**（六亲、正传大定、河洛相关）；TypeScript `tsc --noEmit` **通过**；Vite 生产构建 **通过**（1557 modules，约59.53秒），但保留原有的混合导入和大 chunk 告警。
- Git 本轮只选择性暂存11个相关文件；`lib.rs` 只增加独立六亲 Rust 模块与 route，`ShuSuanBoard.tsx` 仅增加六亲 import 和现有正传 school 选择分支，**原工作区其他人的未提交修改未混入本阶段暂存内容**。
- 本次未执行 AI 挂载、跨模块报告或手机真机测试；其余六亲妻姓秘音和玄机完整界面仍未完成，保持 `completeLiuqinAvailable:false`，不能把本阶段当作所有技法全功能完成。
