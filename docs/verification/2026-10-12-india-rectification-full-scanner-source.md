# 玄语印度占星出生时间校正完整扫描 Rust 移植 · 星阙真实源码验收

日期：2026-10-12。Git 基线：本轮开始为 master / origin/master 的 bed3826。上阶段七类独立校时纯判据及原版 Python 实际运行 1,011 组真值已经验收；本轮移植原版 astropy/websrv/webindiasrv.py::rectify_core 的**候选扫描完整业务链**，而不是仅连接旧判据。

## 原版可复现测试与真实来源

权威参考：Windows 源码
`Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astropy/websrv/webindiasrv.py::rectify_core`。哈希保存在
`web/src-tauri/test-data/india-rectification-full-source-oracle.json` 的 `sourceSha256` 内。
生成器 `scripts/generate-rust-india-rectification-full-source-oracle.py` 在本轮已**实际执行原版权威 rectify_core 函数**（从未经修改的原版 Python AST 提取两个真实函数并执行，故无需启动 CherryPy Web 服务），同时加载原版 flatlib/Python astrostudy 模块与真实 Swiss Ephemeris 2.10.03，以及与 Rust 同源的星历数据。

原版 Python 环境原先缺失 swisseph/jsonpickle/cherrypy，已隔离安装到 Windows TEMP 的 `horosa_rectification_oracle_deps`，**未改仓库或打包运行依赖**；重新生成时必须预先提供这些 oracle-only 依赖。生成器只写测试数据，不改原始 Windows 项目，也不读取 Rust 的任何计算结果。

生成得到 **18 组**完整原版服务真实运行输出；每组原版返回完整 `available/anchorTime/windowMinutes/stepSeconds/candidates/rpSource/anchorRp/vara/resolution/criteriaActive/runs/top/samples/disclaimer`。唯一主动剔除字段为 `elapsedMs`：它是 wall-clock 毫秒耗时，每次运行本来不同；生产 Rust 仍如原版提供该字段。除此以外的所有完整嵌套 JSON 数组、对象键、布尔、汉字、数值和排序全量比较，不挑少数成功字段。浮点允许绝对误差 1e-8，其他严格相等。禁止将 Rust 输出回填源真值。

18 例包括 Mumbai 3/5/7 个候选、20/30/60 秒步长、Top-K 1–5、RP anchor/candidate/custom/未知（回退）、上海与纽约不同经纬及时区、单婚姻、复合职业/子女/疾病、custom 宫组、未知事件及无效日期、RP 与事件组合、北纬 78° 高纬冬夏至、南半球高纬极区。原版 `sourceSha256` 与精确 `data` 和 `expected` 均可供追溯。

## 新增真正 Rust 实现

- `web/src-tauri/src/india_rectification_scan.rs::rectify_scan` 是原生 Rust 实际 Swiss 引擎扫描，不使用 Python、JS、服务请求或 oracle 查询充当计算。只初始化一次基本出生盘及岁差/宫制，再根据出生 JD 每候选调用真实 Swiss Placidus 上升及地心月亮；复用 Swiss 原生极区 Porphyry 后备而不使用线性插值或虚构经度。
- 每候选继续计算 Lagna KP 座主/星主/子主、源候选 RP 集合（candidate 自动剔除自指，anchor 锚定原时，custom 由用户给定）、从真实 Swiss 日出和太阳位置推导 Pranapada、Moon/Lagna Gandanta 边界警告，完成已真实原版验收的七类证据评分。
- `india_rectification_event.rs` 真正移植源服务内部三层 Vimshottari 大运／分运／细运，包含 365.25 日年、原版 Python timedelta 微秒舍入、每阶段比例分割和跨 120 年循环，按候选 Whole Sign 盘行星所占/所主宫与事件主题宫组计算事件得分。对源允许的最多 12 项历史事件，保持未知事项/非法事件日期语义及原版相同键的缓存复用；事件确实进入排序总分而不是装饰性标签。
- 原版 0–240 分钟扫描窗口、1–600 秒步长、候选排序 Top-K 1–10、跨 360° 步长充分性评估、连续 KP 子主 runs 以及空事件和非法事件处理均已连接。输入非法数值、非法整数字符串不偷偷转成默认值；来源于真正 Swiss 的极区无日出行为继续按原版返回。
- `lib.rs` 新增独立 `india/rectification/scan` 原生 RPC，返回 `ResultCode:0`、真实扫描 `Result`、`completeRectificationAvailable:true`；上阶段仅试算的 `india/rectification/rule` 仍返回该标志 false，不混淆两种服务。
- 移动端 `VedicRectificationScanPanel` 已挂载 `VedicStudio`：可调扫描窗口、秒步长、Top-K、三种 RP 来源、用户自定义星主集合、最多 12 条历史事件及自定义宫位；显示样本数、跨段风险、建议步长、分数、Top-K 候选、连续子主区间与可展开完整样本，不自动采用出生时间。输入不足、浏览器无 Rust、回包缺候选证据均拒绝假输出。

## 目前通过的独立验收

- `python -B scripts/generate-rust-india-rectification-full-source-oracle.py`：真实原版 Windows Python＋Swiss 18 组执行。
- `cargo test --manifest-path web/src-tauri/Cargo.toml original_windows_python_full_rectify_service_oracle --lib`：Rust 所有 18 组原版服务全字段逐层对验通过。
- `cargo test --manifest-path web/src-tauri/Cargo.toml full_native_rpc_preserves_event_rankings_and_honest_results --lib`：真实 Rust RPC 对原版输出、动态事件和 RP/窗口参数进行验收。
- `cargo test --manifest-path web/src-tauri/Cargo.toml --lib`：覆盖既有跨技法回归。
- `pnpm --dir web typecheck`、`pnpm --dir web exec vitest run tests/vedic-rectification-scan-native.test.tsx tests/vedic-rectification-rules-native.test.tsx tests/vedic-studio.test.tsx`、`pnpm --dir web build`。

## 边界与下一阶段

已验证的是 **18 组真实原版完整扫描业务链对照**，不代表任意输入对原版零差异；仍需持续扩充无星历、极区 Swiss 异常状态、日期越界与兼容性、夏令时、事件日月临界日、跨年扫描和更大窗口，以及 Android 真机星历路径/性能。星阙整套其他印度占星技法、数算九项、西占、紫微、七政四余和 Windows 界面参数仍应继续逐技法验收。

此次提交仅包括当前 Rust 扫描及事件文件、RPC/共用 Gandanta 可见性、移动端新面板、UI 专项、真实 Python oracle 生成器与 JSON 及本文档。未提交的大型 Android 星历资产、gradlew 行尾、其他会话神数正传脚本和 oracle 一律保留不动。
