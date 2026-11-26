# 玄语印度占星出生时间校正判据 Rust 原生移植验收

日期：2026-10-12。本轮基线：最新 master / origin/master 为 a9c60c5。原版权威实现为星阙 Windows 项目中 astropy/astrostudy/india/rectification.py，及 astropy/websrv/webindiasrv.py::rectify_core。

## 范围

此次移植的是完整出生时间校正服务中的 **7 类纯函数判据**，不是完整扫描服务。所有算法已在 web/src-tauri/src/india_rectification_rules.rs 中用真正的 Rust 独立实现，未在运行时回调 Python/JS，也未查找原版 oracle 数据。

- ishta_kaal：日出前后分钟换算 Ghati/Pala，支持负数和整数向零截断。
- pranapada_verdict：PP 分别距上升和月亮的整宫关系；权威没有列出的第 3 宫保留 neutral 和原版中文说明，不冒充吉宫或疑宫；缺少本命点给出 unknown。
- rp_hit_score：RP 依据座主/星主/子主按 1/2/3 加权；anchor、custom 和 candidate 三种来源。候选时刻模式必须先从 RP 比较集合排除候选三主本身，包括保留原比较序列顺序及重复的排除条目。
- event_score：婚姻、财富、子女、事业、疾病、出行、custom 的原版宫组及文本；Maha、Antar、Pratyantar 命中分别加权 3/2/1，未知事件或空宫组返回明确 unavailable。
- resolution_diagnostics：跨 360° 的上升连续采样差值，校验最窄 KP Sub 0°40′ 是否可能被跨越，并给出原版 suggestedStepSeconds。
- merge_runs：连续相同子主的采样归并，保留原始序列下标和 count。
- combine_scores：将 PP、RP 和有效事件证据按原版默认或指定权重计算；属于候选排序指标，不是自动判定出生时间真假的结论。

## 真正原版独立 golden

本轮新建并实际运行 scripts/generate-rust-india-rectification-rules-oracle.py。生成器通过 importlib 从 **Windows 星阙原版 Python 真实源文件**加载上述 7 个函数，并针对边界、极值、缺项和多种组合直接执行，产生 web/src-tauri/test-data/india-rectification-rules-source-oracle.json，共 **1,011 组**独立输出。

- 源文件 SHA-256：00deb3555b3f16a4c832862cf4420c27c9e86317e3744f755e8205799061ea79。
- 每条测试包含 method、params、源函数实际运行所得 expected；没有以 Rust 结果生成、更新或补全 golden。
- 测试比较全部 JSON 字段、中文文案、null、数组顺序、布尔与数值。非数值严格相等，数值源真值绝对容差 1e-8。生产 Rust 不读取此测试数据。
- Rust 专项：source_windows_python_rectification_1011_cases_full_json 对所有 1,011 组原版执行结果完整对验。
- 动态 RPC：india/rectification/rule 接收真实 method/params，返回计算字段及 completeRectificationAvailable:false，明确没有完成完整 rectification 服务；跨 360° 和真实变化的步长必须更新建议秒数。
- 移动端 VedicRectificationRulesPanel 供用户手工输入实测参数，提供四种独立判据试算；未连接 Rust、输入不齐或响应结构不全均拒绝展示假成功；不把此面板叫作候选出生时间扫描器。

## 已知范围之外

原版 webindiasrv.py::rectify_core 仍包含完整 Swiss Placidus/Porphyry 候选时刻扫描、真实月球与上升时空插值、Pranapada 日出几何、事件大运回推缓存、极区降级与评分、时间窗口 Top-K、耗时输出、前端完整事件输入。这些本轮**尚未完成移植或获得该完整接口的独立 golden**。不能声称完成完整原版 Rectification、所有印度技法、数算九项、西占、七政四余和紫微所有 UI。

## 本轮验收命令

- python -B scripts/generate-rust-india-rectification-rules-oracle.py
- cargo test --manifest-path web/src-tauri/Cargo.toml source_windows_python_rectification_1011_cases_full_json --lib
- cargo test --manifest-path web/src-tauri/Cargo.toml real_rpc_guard_and_dynamic_inputs --lib
- cargo test --manifest-path web/src-tauri/Cargo.toml --lib
- pnpm --dir web typecheck
- pnpm --dir web exec vitest run tests/vedic-rectification-rules-native.test.tsx tests/vedic-studio.test.tsx
- pnpm --dir web build

本阶段仅提交以上模块、原版导入脚本和 source oracle、必要 UI 与测试、中文验收说明；保留原工作区 Android 星历二进制资源、gradlew 行尾变化与其他会话的神数正传源码导入／oracle 文件。
