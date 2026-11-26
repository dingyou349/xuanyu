# 玄语批量对齐验收：六项西洋派生盘／向运技法

日期：2026-10-12。工作基线最新 `master/origin/master`：`41f9d6a`。按用户要求，**一次集中移植 6 项原版技法，所有实现完成后统一执行一次完整 Rust 全库测试**。本轮未修改其它会话 Android 星历、gradlew 或神数正传资源。

## 原版权威实现、范围与独立 golden

实际读取并执行星阙 Windows 源码：
- `astropy/astrostudy/thirteenthchart.py`：`ThirteenthChart.fractal` 十三分形盘、`DodecatemoriaChart.apply` 十二分盘、`HarmonicChart.apply` 谐波盘、`DraconicChart.apply` 龙盘（四套独立盘法）
- `astropy/astrostudy/symbolicdir.py::compute` 象征向运／波斯向运（独立时限）
- `astropy/astrostudy/agepoint.py::compute` Huber 年龄点（独立 Koch 宫位向运，原版内部实际调用 Swiss）

原始源已由 `scripts/generate-rust-western-six-techniques-oracle.py` **直接运行**，不是从 Rust 结果或人工公式生成 golden。为提供原版函数所需的盘对象，生成器使用最小可变输入适配对象（id、黄经、宫位、四轴、行星速度）；**所有变换、房宫处理、向运、相位、Koch Swiss 调用、连续年龄交叉均由原始 Python 源码执行**。源文件 SHA-256 在 golden 中保存。输出：
`web/src-tauri/test-data/western-six-techniques-source-oracle.json`。

| 技法 | 原版实算样例 | 本轮 Rust 核心 |
|---|---:|---|
| 十三分形盘（Thirteenth） | 8 | 原版月／日黄经速度比，单座分割与末段 clamp，四轴重新映射 |
| 十二分盘（Dodecatemoria） | 8 | 每座 12 段、2.5° 步长，保留与十二次谐波**不同**的座序口径 |
| 谐波盘（Harmonic） | 8 | 原版参数范围夹取 1–360，多谐波黄经与 ASC 整宫重排 |
| 龙盘（Draconic） | 8 | 北交点为 0° 白羊，全部对象、四轴和十二宫变换 |
| 象征向运（Symbolic Direction） | 25 | Persian、Profected、Naibod 三种速率、正逆向、交点逆行、固定本命宫头、五组原版相位判定，负容许度回退 1° |
| Huber 年龄点（Age Point） | 4 | Swiss Koch（异常时 Porphyry）、每宫六年、整数岁数表、连续求本命合相精确年龄、调整恒星黄道 ASC 偏差 |
| **合计** | **61** | 真实源输出逐字段对照 |

本批单独新建 `web/src-tauri/src/western_six_techniques.rs`，六个 method：`thirteenth` / `dodecatemoria` / `harmonic` / `draconic` / `symbolic` / `agepoint`。新公共 RPC `western/derived/compute` 返回 `ResultCode/Result/completeWesternDerivedAvailable`；由于派生盘仍未完全替换原版 `PerChart.reinit` 的全部后续对象元数据，明确 `completeWesternDerivedAvailable:false`，**不得用六种核心字段对齐宣称原版完整所有页面与数据后处理都完成**。

### 精确输出验收

- Rust 测试 `six_source_techniques_61_real_python_chart_and_swiss_goldens` 将所有 61 组原版结果完整递归比较。四类派生盘包括对象、阿拉伯点、四轴、十二宫和 `hsysDerived=wholeFromAsc`；象征向运包括逐星原本命宫、固定原四轴、全部筛选相位的次序、目标与容许差；年龄点包括真实 Swiss Koch 宫头、每岁点、精确年龄合相和字段标记。
- Rust 测试 `six_techniques_public_native_rpc_real_original_goldens` 从每一类抽取原版样例，走**正式原生 RPC**，再次检查返回 JSON，拒绝无法识别的方法。
- Rust 测试 `rpc_input_validation_and_no_fabricated_full_compatibility` 确认未知技法和缺失几何参数不生成假表。
- 浮点数允许 `1e-7` 容差，其他类型、顺序、对象字段数与源 golden 严格对齐。

### 现有移动端 UI 入口

西洋工作台 `AstroResultStudio` 新增「六种派生与向运」已有同级技法切换项，挂载 `WesternSixTechniquesPanel`。依赖真实出生盘对象、四轴和十二宫输入；十三分形还必须有原版实测太阳／月亮黄经速度；年龄点必须提供实际 JD、经纬度以及本命上升（由原生瑞士星历计算黄道偏移）；符号向运提供三种速度、年龄、方向、相位容许及交点逆行选择；谐波盘提供谐波参数。无 Rust 运行环境、无所需几何、缺少原版响应结构均拒绝显示模拟结果。

配套 `web/tests/western-six-techniques-native.test.tsx` 共 **6 项 UI 测试**覆盖六种切换、参数、缺失数据失败关闭、结果展示与响应字段拒绝；`tests/results.test.tsx` 为相关结果页回归。

## 统一批次验收、剩余范围

先执行源 `python -B scripts/generate-rust-western-six-techniques-oracle.py`，本轮先以脚本 `scripts/verify-technique-batch.ps1 -Stage fast/batch` 快速校验三项新增 Rust 专项测试、61 组原版和相关 UI；**所有六项实现完成才运行一次** `-Stage final`（一次 Rust 全库、一次相关 Vitest、一次包含 TypeScript 的生产构建）。保留同一 Cargo debug target 的 fingerprint 缓存，不反复 `cargo clean`。

本轮已确认的限制：四种派生盘原始 `PerChart.reinit()` 会产生更多相位、行星速度与原有盘对象元数据，本批验收的是源的核心变换后对象/轴/整宫，未宣称重算整套二次派生盘服务；Huber 属完整年龄点计算，但目前 golden 仅涵盖选定 4 个纬度时间场景，未自然触发 Koch 极区的 Porphyry 后备。六项源验收不足以替代整个项目所有技法全参数对齐。

变更文件仅选本批六技法 Rust 源/RPC、独立原版生成器与 oracle、工作台入口、面板、测试、本文档。其它会话 dirty 文件保持不变。
