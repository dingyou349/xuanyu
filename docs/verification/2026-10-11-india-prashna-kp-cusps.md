# 印度占星 Prashna／KP 问数 Placidus 宫始 Rust 对齐（2026-10-11）

## 本轮交付

在最新 `master`（基线 `b2da919`）上，新增**完整问事服务之前的独立几何阶段**：

- `india_prashna_rules::kp_horary_cusps`：必须提供冻结的 `prashnaTime` 和 1–249 问数；调用原生 IndiaChartKernel 推算问时儒略日、Swiss 星历宫始，并按原版 `solve_asc_jd` 对问数所在 KP 子段的中心黄经反解上升。
- 实现 `asc_driven_placidus` 与 `time_placidus`，极区回退至问时 Placidus／原版 Swiss Porphyry 路径；返回十二宫始、上升差值、回退说明及源口径元信息。
- `universal_backend_rpc("india/prashna/kp-cusps")`：真实调用 Rust 算法，`completePrashnaAvailable:false`，避免把宫始几何子层冒充完整问事盘。
- `VedicStudio` 右侧分析区增加移动端可用的 KP 问数宫始计算面板；支持手工冻结当地问事时刻、设置问数、切换分宫方式、逐宫显示真实宫始，错误和不完整结果拒绝展示。

## 独立 golden 真值与异常边界

- 原版独立计算来源：Windows 星阙 `astropy/websrv/webindiasrv.py::_prashna_kp_block` 及 `india/prashna.py` 的 `solve_asc_jd`，Swiss 2.10.03。历史独立执行结果与源哈希保存在 `web/src-tauri/test-data/india-prashna-oracle.json`，不是在生产中调用 Python 或读取 oracle。
- 本轮从原版 **406 组完整 Prashna 源用例**中选取 **48 组**几何层源输出，逐字段对照 `available`、`number`、`kpFrame`、`cuspMode`、`cuspAscMismatchDeg`、`ownHousesBasis`、`notes`，十二宫经度精度容限 0.00002 度（原版输出自身保留六位小数）。不将浮点容差误报为逐字节完全一致。
- 特别发现原版参数优先级：`_prashna_kp_block` 设置 `siderealMode='krishnamurti'`，但不会移除既有 `indiaAyanamsa`，而 `IndiaChartKernel` 对 `indiaAyanamsa` 有更高优先级。Rust 严格保留**真实运行结果**，不会依据注释硬改岁差制；输出源 `kpFrame` 的宣称值与计算优先级需区分。
- 原版允许 `lat=91` 等非物理边界值的 Swiss 输出，原生本命 kernel 拒绝这类输入。为验证原版一致性，此处只使用安全纬度计算**与地点无关的问时 JD**，实际 Swiss 分宫仍使用源请求纬度，避免将示例数值替换为结果。

## 本轮检查与未完成工作

- Rust 专项：`cargo test original_frozen_kp_question_placidus_cusps_source_golden --lib`；本轮增加新的真实 RPC 和问时变化回归。
- 前端：`pnpm --dir web exec vitest run tests/vedic-kp-horary-native.test.tsx tests/native-india-routing.test.ts`；`pnpm --dir web typecheck`；必要的 Rust 全库与构建检查。
- **本次不是完整印度占星 Prashna 对齐。** 尚缺完整九曜问时盘、KP CSL／Significator／RP／裁决／应期组合、Parashari／Tajika 问事，以及其他多技法参数、移动端完整打包。不可将现有 `kp_horary_cusps` 升格为 `prashna` 全盘成功。
- 保留其他会话已有的神数正传导出脚本、oracle、Android 星历二进制和 `gradlew` 行尾改动，不混入本轮提交。
