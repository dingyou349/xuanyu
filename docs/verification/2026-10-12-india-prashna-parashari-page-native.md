# 玄语印度占星 Parāśarī 问事原生服务与本命月亮联动对齐验收

日期：2026-10-12。基线：从最新 `master/origin/master` 提交 `a47257f` 开始。沿用之前 KP、Tajika 真值对齐已验收成果，避免把现有 Python 仍完整可用的结果直接冒充 Rust 自己实现。

## 本轮实际源码与边界

星阙 Windows 原版权威代码：`astropy/websrv/webindiasrv.py::_prashna_page_kernel` 和 `::_prashna_parashari_block`，相关原版 `astropy/astrostudy/india/jyotish_engine.py`、`gochara.py`、`yoga_engine.py` 和 `nakshatra.py`。独立 golden 是过去实际执行这些原版 Python/Swiss 的 `web/src-tauri/test-data/india-prashna-oracle.json`；本轮**没有重新执行原版 oracle 生成脚本**。原版服务中有效 Parashari 问事样例有 **131 组**（包括不同事项、宫制/纬经度和无本命月亮/无本命盘），逐字段比对这些冻结真值。

### 已实现的真实 Rust 服务

- `india_prashna_rules::parashari_horary_block` 独立使用冻结的 `prashnaTime`，从原始用户页面宫制、岁差与地点计算**问时 D1 页面盘**；不借 KP 249 问数求上升。
- 复用已经真实原版校验的 `india_basics::compute_india_basic_method("panchanga")`、`"arudha"`；原版语义输出含上升星座/中文名/黄经、月宿完整 27/28 宿名明细、Tithi/Paksha、12 宫 Arudha。
- 复用 `india_yogas::compute_india_yogas`，过滤 `present=true` 的最多 12 个有效 Yoga（只返回 key/name，而不把未触发项装成命中）。
- 复用 `india_virtual_points::compute_india_virtual_points` 的特殊 Lagna，完整输出 chandraLagna、paakaLagna、karakamsa、swamsa、induLagna、varnadaLagna、grahaLagnas、原版 available 等字段，原本无计算值仍为 null。
- `natal` 作为独立 D1 输入；按原版仅当出生盘月亮与问时月亮均存在时，用两者真正的月宿 `index` 经 `india_transit::tara_bala` 求 Tara Bala，及根据本命月亮和问时月亮的星座间隔及原版 Moon 有利宫集合求 Chandra Bala。缺本命月亮/缺本命盘时，这两个结果严格为 `null`，不猜测、不用问时月亮替代。
- RPC `india/prashna/parashari-page` 默认根据用户当前出生日期、时刻、地理位置原生重算本命 D1（或接受显式提供的真实 natal D1）。`withNatalMoon=false` 明确关闭这一关联；`natal:null` 代表源明确无本命。返回 `completePrashnaAvailable:false`，表示三流派统一 Prashna 服务还没整合。
- 星阙原版 Python 接受不合地理物理范围的纬度 91°。为原版输出兼容，遇此输入先用安全纬度求与地点无关的 JD/地心行星，再使用源请求纬度的 Swiss 真值重算 Asc/昼夜。更新问时盘 `geo.lat` 让计算特殊 Lagna 的**最近日出和 Hora**沿用原始纬度；不能沿用安全纬度导致 varnadaLagna 错位。
- 移动端 VedicStudio 实装 `VedicParashariHoraryPanel`，可输入冻结问时、切换出生月亮参照；用真实 RPC 展示问时上升、月宿和 Tithi、12 宫 Arudha、特殊 Lagna、Tara/Chandra Bala 和命中 Yoga，缺 Rust 或关键字段拒绝显示。

## 验收

- 独立 `original_131_parashari_question_page_source_golden` 对验全部 131 组完整原版响应 **9 个顶层字段**及全部深层对象（原版 JSON 对照辅助容差仅用于浮点数，1e-8；其余包括文案、null 和数组顺序严格比较）。覆盖非物理纬度、差异原版时区、缺本命和缺月亮。
- `parashari_requires_frozen_question_and_does_not_fake_natal_moon` 验证问时变化会改变上升、关闭本命关联不会虚构 Tara/Chandra，同时 Arudha 保持只依赖问时。
- `parashari_rpc_computes_actual_natal_moon_from_birth_fields` 不传 fixture natal，单用真实用户生日、时刻与地点由原生 Swiss 计算出生盘，再通过 RPC 与星阙原版完整 Parashari 输出比对；关闭本命关联后严格返回 null。
- 前端 `web/tests/vedic-parashari-horary-native.test.tsx` 5 项，覆盖 RPC 参数透传、12 宫和特殊 Lagna 展示、关闭本命联动、缺月亮 null 文案、响应不完整和无 Rust 时拒绝展示。

执行命令：

- `cargo test --manifest-path web/src-tauri/Cargo.toml original_131_parashari_question_page_source_golden --lib`
- `cargo test --manifest-path web/src-tauri/Cargo.toml parashari_rpc_computes_actual_natal_moon_from_birth_fields --lib`
- `cargo test --manifest-path web/src-tauri/Cargo.toml --lib`
- `pnpm --dir web typecheck`
- `pnpm --dir web exec vitest run tests/vedic-parashari-horary-native.test.tsx tests/vedic-tajika-horary-native.test.tsx tests/vedic-kp-horary-native.test.tsx tests/vedic-studio.test.tsx`
- `pnpm --dir web build`

**下一阶段**：统一 `india_prashna::compute_india_prashna` 接 KP、Parashari、Tajika 三流派同一请求（支持原版 prashnaSchools 选择与完整问事 envelope），并按 406 个原版源样例交叉验证学校选择、空字段和参数优先级。三流派子模块均通过独立真值不等于统一服务已经完成，其他印度、西洋、紫微、七政四余、数算全部技法仍需进一步对齐。

本轮 Git 仅纳入 Parashari Rust/RPC、移动端组件与测试以及本文档；保留其他会话未提交的 Android 星历大文件、gradlew 行尾、神数正传脚本及 golden 原貌。
