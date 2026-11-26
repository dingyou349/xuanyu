# 玄语西占古典黄经七项技法：一批次真实星阙对齐验收

日期：2026-10-12。基线：`master/origin/master` `7c79f02`。遵循用户要求，**至少六项技法集中编写，全部实现后仅一次完整 Rust --lib 全库回归**。本批完成的是星阙同一原始古典表模块中的 **七种算法上独立的传统黄经／度数判定技法**，不是整个西占体系“七大流派”全面实现。

## 原版实际源码与独立真值

权威是 Windows 星阙 `astropy/astrostudy/classical_tables.py`，SHA-256：

`e776a315e4035fa9b3d4a86ec1ddbd5573a94565f3f54201449873b81cc68d0a`

本轮 `scripts/generate-rust-western-classical-degrees-oracle.py` 使用 Python `importlib` **直接导入并运行原版七种函数**，总计 586 组独立真实黄经／星座度数输入，每组调用七种方法，**4,102 条实际源码运行输出**；内容冻结到 `web/src-tauri/test-data/western-classical-degree-source-oracle.json`。

原版静态基础表没有人工重抄，而是由脚本从真正原版 Python 属性导出为 `web/src-tauri/resources/western-classical-degree-tables.json`：28 月站名、中文、性质、用途；12 座的阴阳度闭区间、明暗空烟 run-length、陷度、慢病度、增福度。它属于**算法输入常量资产**，与只供测试使用的 **golden 输出资产**严格分离。运行中的 Rust 不读取 golden，也不运行 Python。

| 技法 | 原版函数 | 独立算法口径 |
|---|---|---|
| 阿拉伯二十八月站 | `mansion_of` | 从白羊零度等分 360°／28，输出名称、性质、择日用途和四位小数起点 |
| 阴阳度 Masculine Degrees | `degree_gender` | 各星座独立的 1 基阳性度闭区间；其余为阴性度 |
| 单度主星 Monomoiria | `monomoiria_ruler` | 迦勒底七星顺序，原版 `int(float(lon)) % 7` |
| 九分座 Ninth Part | `ninth_part_sign` | 3°20′ 连续九分座映射；与另一个印度 D9 输出入口不能混淆 |
| Darijan 十度分主 | `darijan_ruler` | 本座／第五座／第九座三组座主，座内 10° 一界 |
| 明暗空烟度 | `degree_quality` | 12 座不等长区间分类，`B/D/E/S`，原版座内度数裁剪 |
| 陷度／慢病度／增福度 | `special_degree` | 每座各自的整数度标记，可能复合标记，也可能源返回 `None`（Rust null） |

样例覆盖所有 12 座、每座 30 个整数度与小数度、0/10/20/30° 界值、28 月站全部交界前后、负黄经／360° 绕回和不规范的座内度数。返回值按原始 Python 完整 JSON 比较，只有数字采用绝对容差 1e-8；中文文字、名称、字段个数、缺值、稀疏标记和顺序严格对照，不用 Rust 结果生成原版真值。

## 真正落地的原生 Rust

新增 `web/src-tauri/src/western_classical_degrees.rs`，七个独立方法 `mansion` / `gender` / `monomoiria` / `ninthPart` / `darijan` / `quality` / `special`，并实现一次性聚合 `compute_all`（聚合仅是调用七种完整函数，并不算第八技法）。

正式 RPC 为 `western/classical/compute`，单方法由 `method` 指定，`method=all` 时按七字段返回。原版有效数据来源是请求传入的实际排盘 `lon/sign/signlon`，缺失输入拒绝默认填入任意星体位置，未定义方法返回错误。由于西占其余所有传统技法尚未覆盖，服务显式标记 `completeWesternClassicalAvailable:false`。

Rust 专项：
- `seven_authentic_classical_techniques_4102_original_python_cases`：4,102 个独立 Python 源真值逐字段对照；防止方法、边界和空值偏差。
- `public_rpc_accepts_all_seven_real_source_methods`：依次用真实原版样例调用七种正式 Rust RPC。
- `invalid_method_or_missing_chart_values_fails_without_fake_fallback`：未知技法、缺入参禁止伪造结果。

## 现有移动端真实交互

`AstroResultStudio` 新增与已有技法并列的「七种古典度数」入口，挂载 `WesternClassicalDegreesPanel`。读取现有排盘实际 `chart.objects` 的星体 ID 和黄经，动态计算星座与座内度数，可选择不同本命星体，统一展示七套各自的结果；更换星体立即清除旧结果。未知、无标记的特殊度数明确显示「原版无对应标注」，而非填入猜测。无真实本命黄经、Rust 未连接、原生返回缺字段时失败关闭。

新增 `web/tests/western-classical-degrees-native.test.tsx` 的 5 项 UI 测试，加 `tests/results.test.tsx` 3 项原有结果页测试；核验七行展示、12 座绕回、切换、缺盘禁用、无 Rust 错误、null 原样留空及 RPC 参数。前端 batch **8/8 通过**，TypeScript 检查通过。

## 统一验收流程与范围限制

先运行星阙 Python 生成独立真值，再仅运行 `scripts/verify-technique-batch.ps1 -Stage fast/batch`（没有额外全库）。在七项实现和 UI 完成后，才运行 **一次** `-Stage final`，包括一次 `cargo test --lib` 全库、一次本批相关 Vitest、一次带 `tsc --noEmit` 的 `pnpm --dir web build`。提交只暂存 Rust 算法/RPC、原版真值生成器与其冻结输出、输入常量资产、UI/测试及本文档，不得改动并发会话的 Android 星历、gradlew、神数正传脚本和 Oracle。

**限制：**七项都是古典黄经性质判定，不等于七个互不相关的占星学派。原版 `classical_tables.py` 的规则口径有明确的传承版本差异，Rust 对齐的是**星阙 Windows 当前实际原版**，并非声明这些古典表为跨学派唯一正确版本。后续还需对齐主限释放、七政四余推变以及其他尚未原生接入的全功能页面。
