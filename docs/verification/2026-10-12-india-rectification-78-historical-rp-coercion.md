# 玄语印度占星：历史历法与 RP 参数类型完整校时扫描对齐

日期：2026-10-12。工作基线：`master/origin/master` 提交 `aff7281`。承接先前 59 组星阙 Windows 原版完整出生时间校正扫描输出的独立验收。

## 证据来源与真实新增场景

权威源码是 Windows 星阙 `astropy/websrv/webindiasrv.py::_zone_hours_of / rectify_core` 和原版 `flatlib.ephem.swe`、Swiss Ephemeris。保留可重跑的 `scripts/generate-rust-india-rectification-full-source-oracle.py`，脚本读取原版源文件 AST、运行真实 Python 函数和原版 Swiss 的日出、宫位、行星与评分算法；不用 Rust 模拟数据、测试桩或 Rust 输出构造 golden。

生成 `web/src-tauri/test-data/india-rectification-full-source-oracle.json`：**78 组**完整服务响应，比上一阶段新增 **19 组**；此前所有 **59 组原版 JSON 值保持不变**。原版 `webindiasrv.py` SHA-256：`94dc8857445089b7f044178d3d9414fc63b9b773edd79233a00f24992361a0f6`，沿用独立 Python 真值。

新增 10 组历史日期场景：公元 1000/1/1、1400/3/1、1500/1/1、1582/10/4、1582/10/10、1582/10/15、1600/2/29、1700/3/1、1752/9/14、2000/2/29。原版可计算这些日期；完整验收包括源 JD 导出的民用／日出主星、真实 Swiss 上升／月亮、KP 宫星主／子主、评分、排序、连续区间和字段文案。不能简单依据 Rust 公历 weekday 替代源瑞士星历 JD 日曜日。

新增 9 组 RP 参数语法：`rectifyRpSource` 为布尔 `true`、数值 `123`、列表 `["candidate"]`、空列表 `[]`、带空格 `"candidate "`；`rectifyCustomRp` 为 `123`、`["Mars","Moon"]`、`true`、`0`。真实原版 Python 先按 `str(value or default)` 归一，之后拆分自定义 RP；原生 Rust 之前只支持 JSON 字符串，结果错误地回退 `anchor`、误算权重。

## 本轮真正 Rust 修复

`web/src-tauri/src/india_rectification_scan.rs` 增加专用 `python_repr` 和 `python_source_string`，在不改变既有字符串行为的前提下支持 Python 风格布尔 `True`、数字原文、简单列表表示，以及 falsy 默认值；`rectifyRpSource` 和 `rectifyCustomRp` 均复用源优先级，再调用已独立验收的真实 KP/RP 和事件打分 Rust 链。此修复在正式原生扫描 RPC `india/rectification/scan` 生效，不是仅改动单元测试或页面示例。

新增 `scanner_source_historical_and_typed_rp_public_rpc_contract`：以源 golden 对历史日期与有类型 RP 输入再次调用真实公共 RPC 并逐字段比较；重点防止数值、布尔和列表被错误回退为 anchor，防止空自定义 RP 误报，及防止公元 1582 年不同日期丢失月宿／日曜日证据。更新全服务对照测试的正确样例计数为 78，并保留先前极端纬度和 240 分钟长窗口回归。

## 验收方法

- `python -B scripts/generate-rust-india-rectification-full-source-oracle.py`：实际执行原版 Python／Swiss，生成 78 组。
- `cargo test --manifest-path web/src-tauri/Cargo.toml india_rectification_scan::tests --lib`：真实原版输出全字段和动态 RPC。
- `cargo test --manifest-path web/src-tauri/Cargo.toml --lib`：Rust 全库回归，包括所有其他技法。
- `pnpm --dir web typecheck` 与 `pnpm --dir web exec vitest run tests/vedic-rectification-scan-native.test.tsx tests/vedic-rectification-rules-native.test.tsx tests/vedic-studio.test.tsx`。
- `pnpm --dir web build`：Vite 正式生产构建。

原版 `elapsedMs` 属实际运行时间，依之前已验收方式从对照两侧的确定性合同剔除；其他字段、数组顺序、null、字符串按原版精确比较，经度等浮点数保持 1e-8 的既有绝对公差。

## 边界与后续

已用原版执行验证普通/极端纬度的多个扫描场景，但 **Porphyry fallback 不能声称已被真实触发**：原版 `flatlib.ephem.swe.sweHousesLon` 内部已经有 Swiss Porphyry 兜底，在实测纬度 `90`、`91` 甚至 `1000` 时源服务仍给出 `cuspMode=placidus`，不能人为改造真值并谎称真实场景触发。

本轮原有移动端校时操作 UI 已有 RP 单选和自定义字符串输入，**不需要人为新增无意义控件**；改动针对客户端／服务端可传入的实际非字符串负载和真实历史日期计算。继续保留其他会话未提交的 Android 星历资源、gradlew 行尾、神数正传导入脚本/oracle；本轮 Git 只挑选 Rust、原版独立生成器、测试真值、本文档。

78 组真实原版数据的逐字段通过不等于全项目所有技法、流派、岁差及历史日期已经全面移植完毕。
