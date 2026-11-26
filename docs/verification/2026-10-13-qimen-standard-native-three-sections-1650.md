# 2026-10-13 奇门遁甲一级模块 Rust 原文三段集中对齐（本地，不加入 Git）

## 实施

- 新增 web/src-tauri/src/qimen_standard_snapshot.rs：按未修改星阙 DunJiaCalc.js 中 buildDunJiaSnapshotText 计算动态 Rust 起盘信息/盘型、盘面要素（地天人神、五合、刑墓迫空、日马、神煞概览及全量）、九宫方盘 Markdown 表；禁止查 Golden 返回用户盘。
- 通过 flate2 在 Rust **测试时**读取已冻结源文件 web/src-tauri/test-data/qimen-all-families-original-module-oracle.json.gz，不生成新 JSON、不改已有独立源真值。
- 年(330)、月(495)、日(330)、时(165)、刻(330)：共 **1,650份独立源 pan/全文样本**，三大区块各自逐字完全一致，覆盖转盘/飞盘/混合、局法、寄宫、飞门中宫、暗干、阴阳、空亡、十二分钟刻。
- 正式 Rust web/src-tauri/src/qimen_native_pan.rs 的非金函五家返回 snapshotNativeSections + snapshotSectionsEngine；生产 web/src/renderers/QiMenNinePalaceBoard.tsx 从原生区块拼到原版完整文档，剩余法奇门、演卦、八宫、旺衰、概览仍依照现有表现层基于真实 Rust pan 生成。
- Rust 根 pan 53个源字段和 fullQimenModuleAvailable=false 未改变；古籍金函纯 Rust 全文依旧独立。
- 前端追加 source snapshot 使用原生区块拼接并完整保留现有格局段落的测试。

## 真实测试

- 新 Rust 源专项 qimen_standard_snapshot::tests：4/4通过；真实 Windows source 三个区块每段1650/1650通过，未做新增测试 JSON。
- Cargo Rust 全库：**369/369** 全绿、0失败（227.84秒）。
- TypeScript tsc --noEmit：通过。
- Vitest 四个奇门相关文件：**22/22**通过，覆盖 Windows 全盘源对照及新增原生段 UI 出口。
- Vite生产构建：**1583模块完成**（大分包历史警告非阻断）。
- python scripts/audit-technique-parity-coverage.py --check、git diff --cached --check、node scripts/check-staged-generated-files.cjs：均通过。
- 仅暂存7个 Rust/React/测试/依赖文件，**没有 docs 或新测试 JSON 入 Git**；其他 Android/数算脏文件保留；不做跨端实机测试。

## 尚未称全功能完成

- 非金函快照剩余区块：全局速览、奇门演卦、八宫详解/克应、旺相休囚死、六害/化解/用神/财富/事业/姻缘等纯 Rust 断盘和逐字原版源对齐。
- 完整 Windows 历史论堂/存档格式双向兼容、全部右栏事件组合与恢复/导出自动验收。
- 这批的“1650/1650”表示相同1650例的**三段原文分别逐字**匹配，不是新增4950条独立排盘案例。
