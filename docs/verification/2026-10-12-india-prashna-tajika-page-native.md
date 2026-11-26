# 玄语印度占星 Tajika 问事页原生服务对齐验收

日期：2026-10-12。开发基线：本轮检出的最新 `master/origin/master` 为 `b59d074`，已读取此前 KP 问事对齐中文验收记录。

## 范围与原版实际源码

本轮从「KP 问数全字段对齐」推进到 **非 KP 的 Tajika（Tājika）问事服务**。原版唯一真值来源是 Windows 星阙 `astropy/websrv/webindiasrv.py::_prashna_page_kernel` 和 `::_prashna_tajika_block`，原版计算库 `astropy/astrostudy/india/tajaka.py`。复用此前确由原版 Python/Swiss 实际运行冻结的独立 `web/src-tauri/test-data/india-prashna-oracle.json`，不是由 Rust 或前端模拟产生；本轮没有重新生成原版 oracle。

原版 `_prashna_page_kernel` 以用户冻结的 `prashnaTime` 新建**页面宫制及岁差参数**的问时本命盘，不是 KP 子模块的问数反解上升。Rust 现在独立计算此真实问时分盘与七曜（无罗计），按上升星座主和问事主题对应宫主计算 `lagnaLord`、`karyaLord`、`primaryHouse`、`ithasala`（含 orb/applying/faster/slower/advDiff）、`selfLordNote`、`saham`（类别映射 vivaha/artha/putra/karma/roga/paradesa/karyasiddhi）及原版说明字段。

主要落点：`web/src-tauri/src/india_prashna_rules.rs::tajika_horary_block`，复用已经由原版独立验收的 `india_tajaka_pure::compute_india_tajaka_pure("ithasala_detail"/"all_sahams")`；`web/src-tauri/src/lib.rs` 原生 RPC `india/prashna/tajika-page`，响应 `completePrashnaAvailable:false`，防止把已实现的 Tajika 子层误报成所有问事流派已完成。移动端 `VedicTajikaHoraryPanel` 直接从 Rust 获取问时主星、相位、类别 Saham 及其位置；未连接 Rust／不完整响应均拒绝显示。

### 重要原版兼容边界

- 星阙 Python `IndiaChartKernel` 接受非物理纬度（如 91°）；通用 Rust Input 正确拒绝。为保留**原版运行行为**，此 Tajika 专用边界先用安全纬度提取与纬度无关的儒略日和地心行星，再在瑞士星历真实请求纬度重算 Asc/MC，借助原本 `india_kernel::diurnal` 逻辑重算昼夜归属；并在 91° 原版 case 校验 Saham 经纬度口径。
- 对「同一曜既是上升主又是事项主」，原版返回 `ithasala:null` 并给出 `selfLordNote`，不能虚构相位结果。
- **原版真实缺陷兼容**：`detect_higher_yogas` 的返回值为 dict，Tajika 问事块却将其迭代条目当 dict 调用 `.get`，抛异常被该块捕获，导致已经冻结的原版 130 例 `higherYogas:null`。Rust 保留当前真实输出 `null` 并显式说明，不从自定义预测填造一个数组。未来如星阙原版源码修复，应重新生成独立 golden 再调整。
- `prashnaTime`、事项类别和主判宫在 Rust RPC 实际生效。无效日期直接报错；不以用户生日、固定问数 127 或展示 fixture 偷换输入。

## 测试与验收

原版 `india-prashna-oracle.json` 包含 **130 组有效 Tajika 服务响应**；本轮 `original_130_tajika_prashna_page_blocks_source_golden` 使用所有这些真实独立原版响应，逐字段比较完整 JSON 对象形状：`available/frame/lagnaLord/karyaLord/primaryHouse/note/ithasala/selfLordNote/higherYogas/saham`，仅对浮点数采用绝对误差 `1e-8` 的源码对照容差，其余严格相等。额外 `tajika_question_time_and_matter_are_dynamic_not_natal_or_kp` 检验原生 RPC、更新事项主星与 Saham，以及问时变化和非法日期；前端专项测试检查字段展示、真实参数透传、原生不可用和不完整响应拒绝展示。

适用验证命令：

- `cargo test --manifest-path web/src-tauri/Cargo.toml original_130_tajika_prashna_page_blocks_source_golden --lib`
- `cargo test --manifest-path web/src-tauri/Cargo.toml tajika_question_time_and_matter_are_dynamic_not_natal_or_kp --lib`
- `cargo test --manifest-path web/src-tauri/Cargo.toml --lib`
- `pnpm --dir web typecheck`
- `pnpm --dir web exec vitest run tests/vedic-tajika-horary-native.test.tsx tests/vedic-kp-horary-native.test.tsx tests/native-india-routing.test.ts tests/vedic-studio.test.tsx`
- `pnpm --dir web build`

## 未完成范围

**本阶段完成的是 Tajika 问事子服务，并非完整印度占星 Prashna 整体**。`parashari` 问事块（含 Panchanga、Arudha、特殊 Lagna、与本命 Tara/Chandra Bala 的复合验收）和统一 Prashna 服务多流派输出仍待独立移植及源对验。其他西洋占星、紫微、数算、七政四余参数依用户要求后续继续逐项核验。此次仅提交上述算法、RPC、界面、测试及中文版验收；Android 星历大资源、gradlew 行尾、其他会话神数正传脚本及独立 oracle 保留不动。
