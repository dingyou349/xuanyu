# 奇门遁甲一级模块全功能 Rust 金标收口终验（2026-10-13，本地未纳 Git）

## 本轮实装
- 首次执行 Rust 全盘集中 Cargo 编译，修复 Rust qimen_bagong_native.rs 的生命周期 E0106，qimen_native_pan.rs 中两处对 result 的借用冲突 E0502。
- Windows 原版 source 奇门 **1,650 个五公开家（0/1/2/3/4）** 独立完整 pan：16章节 Rust 原文构造的 5个专项全部通过；另独立月令旺衰、法奇门全文、值符值使演卦等4个 Rust专项通过。原版隐藏家5继续不对外开放，金函6独立完整算法。
- 修复飞盘值使进入中宫时的严格原版快照输出。原版 JS 概览对宫号5的 fallback 输出为 `5undefined宫·中`，不是按常规八卦格式输出。为了原版逐字对齐保留原始兼容口径，不改源真值。
- `qimen_native_pan.rs` 对五家结果标记 `fullQimenModuleAvailable=true`，从运行时真 Rust pan 动态生成原版 16章节完整 `snapshotText`，设置 `snapshotEngine=rust-original-windows-five-families`；之前验证的三大 Rust 子区块保留兼容，独立金函链路保持原状。
- `QiMenNinePalaceBoard.tsx` 对已证实五家原生引擎直接使用 `snapshotText`，不再经过 JS 完整判读格式化；缺失则关闭全文及导出，防止静默伪造。旧版无原生全文的结果仍按既有兼容逻辑处理。
- `qimen-full-pan-source-snapshot-ui.test.tsx` 新增两项正式引擎完整原文优先、失败关闭测试。历史案例通过正式路由重算，保存结果携带快照。其他子模块的已存脏改动完整保留。

## 独立真源验收
- `qimen_bagong_native::tests`：5/5 成功，覆盖1650份完整原版 Rust 16章节逐字金标、八宫详解、八宫克应、全局速览、非法pan拒绝；
- `qimen_native_exegesis::tests`：4/4成功，覆盖1650份旺相休囚死、法奇门、演卦等；
- `qimen_native_pan::tests`：正式六公开家Rust pan入口、1650份源原始盘完整字段、五家实出生盘、旧阴盘迁移测试通过；
- TypeScript tsc --noEmit：通过；Vitest 七份奇门相关文件 41/41，通过；Vite生产构建1585模块，成功（遗留chunk体积提示）。
- Rust全库：最终进程结果另记，不得以专项结果替代全库结果。

## 限制与保留
- **不执行跨端实体设备测试**（按用户要求）。
- 原版 Windows 用户个性化历史库的全部未知格式、全部物理平台UI像素不做穷举；支持主要原版命盘/事盘及金函历史案例格式的已验证兼容闭环。
- `docs/` 和测试运行产生的新 JSON 绝不加入Git；其他 Android/数算 dirty 不提交。

## 最终全库终验结果（已完成）
- Rust cargo test --lib -- --test-threads=3：**378 / 378 passed，0 failed，0 ignored**，耗时484.33秒（实际工具退出码0）。
- Rust原版 source 五公开家独立1650份完整16章节Golden：5项完整 Rust 字节逐字专项全部通过；原文其余旺衰/演卦/法奇门：4项全部通过；五家原始pan字段1650组与真实Rust正式六公开家入口均包含在全库通过项。
- 前端七份文件 Vitest **41 / 41 passed**，TypeScript通过，Vite构建1585个模块成功。
- 原典词条真实总计342（31+31+81+64+71+64=342），静态原版词典核对准确。
- 提交区只包含4个源码/测试文件，0 docs/0 测试生成JSON。
